import mongoose, { Schema, Model, Document } from "mongoose";
import { Counter } from "./counter.model";

/**
 * Interface for individual method execution tracking
 */
interface IMethodExecution {
  status: "pending" | "processing" | "explained" | "failed";
  job_id?: string;
  started_at?: Date;
  completed_at?: Date;
  processing_time_ms?: number;
  confidence_score?: number;
  error_message?: string;
  result_files?: Array<{
    file_name: string;
    file_path: string;
    url: string;
    extension: string;
    file_type: "visualization" | "data" | "metadata" | "raw";
  }>;
}

/**
 *  CONSISTENT: Interface using plain objects throughout
 */
export interface IExplanation extends Document {
  explanation_id: string;
  user_id: string;
  context: {
    purpose: string;
    task_type: "classification" | "regression";
    predict_type: "multiclass" | "binary" | "multilabel";
  };
  resources: {
    dataset: { key: string; url: string };
    model: { key: string; url: string };
    output_dir: string;
    cyclopsModelRef: string;
    inputs_moved: Boolean;
    // Legacy support for old format
    result?: Array<{
      file_name: string;
      file_path: string;
      url: string;
      extension: string;
    }>;

    // New multi-method organized results (keep as Map since it's working)
    results?: Map<
      string,
      Array<{
        file_name: string;
        file_path: string;
        url: string;
        extension: string;
        file_type: "visualization" | "data" | "metadata" | "raw";
      }>
    >;
  };
  xai_config: {
    // Legacy single method support
    method?: string;

    // New multi-method support
    methods: string[];

    modality: "Tabular" | "Image" | "Timeseries";

    // Method-specific parameters (keep as Map)
    parameters: Map<string, any>;
  };
  execution: {
    // Overall status derived from method statuses
    status: "pending" | "processing" | "partial" | "explained" | "failed";

    //  FIXED: Use plain object consistently
    method_executions: { [method: string]: IMethodExecution };

    // Overall metrics
    total_processing_time_ms?: number;
    overall_confidence_score?: number;

    // Legacy fields for backward compatibility
    confidence_score?: number;
    processing_time_ms?: number;
    error_message?: string;

    // Processing strategy
    processing_mode: "sequential" | "parallel";
    started_at?: Date;
    completed_at?: Date;
  };
  metadata: Map<string, any>;
  createdAt: Date;
  updatedAt: Date;

  // Instance methods
  getMethodStatus(method: string): IMethodExecution | null;
  getCompletedMethods(): string[];
  isFullyComplete(): boolean;
}

/**
 *  FIXED: Model interface using plain object
 */
export interface ExplanationModel extends Model<IExplanation> {
  generateExplanationId(prefix?: string): Promise<string>;
  calculateOverallStatus(methodExecutions: {
    [method: string]: IMethodExecution;
  }): string;
  updateMethodStatus(
    explanationId: string,
    method: string,
    status: IMethodExecution["status"],
    updateData?: Partial<IMethodExecution>,
  ): Promise<IExplanation>;
}

const explanationSchema = new Schema<IExplanation, ExplanationModel>(
  {
    // 1. UNIQUE IDENTIFIERS
    explanation_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    user_id: {
      type: String,
      required: true,
      index: true,
    },

    // 2. TASK CONTEXT
    context: {
      purpose: { type: String, required: true },
      task_type: {
        type: String,
        required: true,
        enum: ["classification", "regression"],
      },
      predict_type: {
        type: String,
        required: true,
        enum: ["multiclass", "binary", "multilabel"],
      },
    },

    // 3. RESOURCE LINKS (MinIO)
    resources: {
      dataset: {
        key: { type: String, required: true },
        url: { type: String, required: true },
      },
      model: {
        key: { type: String, required: true },
        url: { type: String, required: true },
      },
      cyclopsModelRef: { type: String, required: false },
      inputs_moved: { type: Boolean, default: false },

      ontology: {
        key: { type: String, required: false },
        url: { type: String, required: false },
      },
      output_dir: { type: String, required: false },

      // Legacy result format (backward compatibility)
      result: [
        {
          file_name: { type: String },
          file_path: { type: String },
          url: { type: String },
          extension: { type: String },
        },
      ],

      // New method-organized results (keep Map since it's working)
      results: {
        type: Map,
        of: [
          {
            file_name: { type: String, required: true },
            file_path: { type: String, required: true },
            url: { type: String, required: true },
            extension: { type: String, required: true },
            file_type: {
              type: String,
              enum: ["visualization", "data", "metadata", "raw"],
              default: "data",
            },
          },
        ],
        default: {},
      },
    },

    // 4. XAI CONFIGURATION
    xai_config: {
      // // Legacy single method (backward compatibility)
      // method: { type: String },

      // New multi-method support
      methods: {
        type: [String],
        required: true,
        validate: {
          validator: function (methods: string[]) {
            return methods && methods.length > 0;
          },
          message: "At least one XAI method must be specified",
        },
      },

      modality: {
        type: String,
        enum: ["Tabular", "Image", "TimeSeries", "Text"],
        required: true,
      },

      parameters: {
        type: Map,
        of: Schema.Types.Mixed,
        default: {},
      },
    },

    // 5. EXECUTION & STATUS TRACKING
    execution: {
      // Overall status
      status: {
        type: String,
        enum: ["pending", "processing", "partial", "explained", "failed"],
        default: "pending",
        index: true,
      },

      //  FIXED: Plain object for method executions
      method_executions: {
        type: Schema.Types.Mixed,
        default: {},
      },

      // Overall metrics
      total_processing_time_ms: { type: Number },
      overall_confidence_score: { type: Number },

      // Legacy fields (backward compatibility)
      confidence_score: { type: Number },
      processing_time_ms: { type: Number },
      error_message: { type: String },

      // Processing configuration
      processing_mode: {
        type: String,
        enum: ["sequential", "parallel"],
        default: "sequential",
      },

      started_at: { type: Date },
      completed_at: { type: Date },
    },

    metadata: {
      type: Map,
      of: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

/**
 *  FIXED: Pre-save using plain object
 */
explanationSchema.pre("save", function (this: IExplanation) {
  // Initialize method executions for new documents
  if (this.isNew && this.xai_config.methods) {
    const methodExecutions: { [method: string]: IMethodExecution } = {};

    this.xai_config.methods.forEach((method) => {
      methodExecutions[method] = {
        status: "pending",
        result_files: [],
      };
    });

    this.execution.method_executions = methodExecutions;
  }

  // Backward compatibility: sync single method with methods array
  if (this.xai_config.method && !this.xai_config.methods.length) {
    this.xai_config.methods = [this.xai_config.method];
  }
});

/**
 * Static: Generate sequential explanation ID
 */

explanationSchema.statics.generateExplanationId = async function (
  prefix = "XAI",
): Promise<string> {
  let counter = await Counter.findById("explanation_id");

  if (!counter) {
    // First ever call — seed from the current max in explanations, not 0
    const result = await this.aggregate([
      { $match: { explanation_id: { $regex: `^${prefix}-\\d+$` } } },
      {
        $addFields: {
          idNum: {
            $toInt: { $arrayElemAt: [{ $split: ["$explanation_id", "-"] }, 1] },
          },
        },
      },
      { $sort: { idNum: -1 } },
      { $limit: 1 },
      { $project: { idNum: 1 } },
    ]);
    const maxNum = result[0]?.idNum || 0;

    // Atomic — if two requests race here, only ONE actually inserts;
    // the other's $setOnInsert is ignored since the doc already exists.
    await Counter.findOneAndUpdate(
      { _id: "explanation_id" },
      { $setOnInsert: { seq: maxNum } },
      { upsert: true },
    );
  }

  const updated = await Counter.findByIdAndUpdate(
    "explanation_id",
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  );

  return `${prefix}-${updated!.seq.toString().padStart(3, "0")}`;
};

/**
 *  FIXED: Calculate status using plain object
 */
explanationSchema.statics.calculateOverallStatus = function (methodExecutions: {
  [method: string]: IMethodExecution;
}): string {
  const statuses = Object.values(methodExecutions).map((exec) => exec.status);

  if (statuses.length === 0) return "pending";
  if (statuses.every((s) => s === "explained")) return "explained";
  if (statuses.every((s) => s === "failed")) return "failed";
  if (statuses.some((s) => s === "pending")) return "processing"; // ← still has unstarted work, not done yet
  if (statuses.some((s) => s === "processing")) return "processing";
  if (
    statuses.some((s) => s === "explained") &&
    statuses.some((s) => ["failed", "pending"].includes(s))
  ) {
    return "partial";
  }

  return "processing";
};

/**
 *  FIXED: updateMethodStatus using plain object and direct updates
 */
explanationSchema.statics.updateMethodStatus = async function (
  this: ExplanationModel,
  explanationId: string,
  method: string,
  status: IMethodExecution["status"],
  updateData: Partial<IMethodExecution> = {},
): Promise<IExplanation> {
  console.log(
    `🔧 DEBUG updateMethodStatus: ${explanationId}, method: ${method}, status: ${status}`,
  );

  try {
    // Get the current document
    const explanation = await this.findOne({ explanation_id: explanationId });
    if (!explanation) {
      throw new Error(`Explanation ${explanationId} not found`);
    }

    // Initialize method_executions if needed
    if (!explanation.execution.method_executions) {
      explanation.execution.method_executions = {};
    }

    const currentExecution = explanation.execution.method_executions[
      method
    ] || {
      status: "pending",
      result_files: [],
    };

    // Create updated execution with timestamps
    const updatedExecution: IMethodExecution = {
      ...currentExecution,
      status,
      ...updateData,
    };

    if (status === "processing" && !updatedExecution.started_at) {
      updatedExecution.started_at = new Date();
    }
    if (
      ["explained", "failed"].includes(status) &&
      !updatedExecution.completed_at
    ) {
      updatedExecution.completed_at = new Date();
    }

    console.log(
      `🔧 DEBUG: Before update - ${method}:`,
      explanation.execution.method_executions[method],
    );

    // Direct MongoDB update
    const updateResult = await this.updateOne(
      { explanation_id: explanationId },
      {
        $set: {
          [`execution.method_executions.${method}`]: updatedExecution,
          updatedAt: new Date(),
        },
      },
    );

    console.log(`🔧 DEBUG: MongoDB update result:`, updateResult);

    if (updateResult.modifiedCount === 0) {
      throw new Error(`Failed to update method execution for ${method}`);
    }

    // Get updated document for status calculation
    const updatedExplanation = await this.findOne({
      explanation_id: explanationId,
    });
    if (!updatedExplanation) {
      throw new Error("Updated explanation not found");
    }

    console.log(
      `🔧 DEBUG: After update - ${method}:`,
      updatedExplanation.execution.method_executions[method],
    );

    // Recalculate overall status
    const overallStatus = this.calculateOverallStatus(
      updatedExplanation.execution.method_executions,
    );

    if (overallStatus !== updatedExplanation.execution.status) {
      await this.updateOne(
        { explanation_id: explanationId },
        {
          $set: {
            "execution.status": overallStatus,
            updatedAt: new Date(),
          },
        },
      );
      console.log(`🔧 DEBUG: Updated overall status to: ${overallStatus}`);

      //updatedExplanation.execution.status = overallStatus;
      updatedExplanation.execution.status = overallStatus as
        "pending" | "processing" | "explained" | "failed" | "partial";
    }

    console.log(`✅ Successfully updated ${method} status to ${status}`);
    return updatedExplanation;
  } catch (error) {
    console.error(`❌ Error in updateMethodStatus:`, error);
    throw error;
  }
};

/**
 *  FIXED: Instance methods using plain object
 */
explanationSchema.methods.getMethodStatus = function (
  this: IExplanation,
  method: string,
): IMethodExecution | null {
  return this.execution.method_executions[method] || null;
};

explanationSchema.methods.getCompletedMethods = function (
  this: IExplanation,
): string[] {
  const completedMethods: string[] = [];
  for (const [method, exec] of Object.entries(
    this.execution.method_executions,
  )) {
    if (exec.status === "explained") {
      completedMethods.push(method);
    }
  }
  return completedMethods;
};

explanationSchema.methods.isFullyComplete = function (
  this: IExplanation,
): boolean {
  return this.execution.status === "explained";
};

// Create indexes for efficient querying
explanationSchema.index({ user_id: 1, "execution.status": 1 });
explanationSchema.index({ "xai_config.methods": 1 });
explanationSchema.index({ createdAt: -1 });

// Export the Model
const Explanation = mongoose.model<IExplanation, ExplanationModel>(
  "Explanation",
  explanationSchema,
);

export default Explanation;
