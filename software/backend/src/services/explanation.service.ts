import axios from "axios";
import { v4 as uuidv4 } from "uuid";
import Explanation from "../models/explanation.model"; // Updated to use new multi-method schema
import { AppError } from "../utils/appError";
import {
  ExplanationFilter,
  ExplanationStatus,
  GetStatusExplanation,
} from "../types/index";
import { buildXaiPayload } from "../services/xai-payload-builder.service";
import { storageService } from "../services/storage.service";
import { getCompanyToken } from "./ceadarAuth.service";
import { invalidateCompanyToken } from "./ceadarAuth.service";
class ExplanationService {
  /**
   * Get all explanations with filtering, pagination, and search
   * Returns only latest versions by default
   * ✅ UNCHANGED - Works with new schema
   */
  async getAllExplanations(filters: ExplanationFilter) {
    const {
      page = 1,
      limit = 10,
      search = "",
      user_id,
      status,
      modality,
      sort_by = "createdAt",
      sort_order = "desc",
    } = filters;

    const pageNumber = parseInt(page as any) || 1;
    const limitNumber = parseInt(limit as any) || 10;
    const skip = (pageNumber - 1) * limitNumber;
    const sortDirection = sort_order === "asc" ? 1 : -1;

    const query: any = {};

    if (user_id) query.user_id = user_id;
    if (status) query["execution.status"] = status;
    if (modality) query["xai_config.modality"] = modality;

    console.log("we can discuss on call", user_id);

    if (search) {
      query.$or = [
        { explanation_id: { $regex: search, $options: "i" } },
        { "context.purpose": { $regex: search, $options: "i" } },
        { "xai_config.method": { $regex: search, $options: "i" } },
        { "xai_config.methods": { $in: [new RegExp(search, "i")] } }, //  NEW: Search in methods array
        { "xai_config.modality": { $regex: search, $options: "i" } },
        { "execution.status": { $regex: search, $options: "i" } },
      ];
    }

    const [explanations, total] = await Promise.all([
      Explanation.find(query)
        .sort({ [sort_by]: sortDirection })
        .skip(skip)
        .limit(limitNumber)
        .lean(),
      Explanation.countDocuments(query),
    ]);

    return {
      success: true,
      data: explanations,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        pages: Math.ceil(total / limitNumber),
      },
    };
  }

  /**
   * Get single explanation by ID
   * ✅ UNCHANGED - Works with new schema
   */
  async getExplanationById(explanationId: string, version = null) {
    const query = {
      explanation_id: explanationId,
      // Note: New schema doesn't have is_deleted, but we keep compatibility
    };

    if (version) {
      (query as any).version = version;
    }

    let explanation;
    if (version) {
      explanation = await Explanation.findOne(query).lean();
    } else {
      // Get latest version - for new schema, there's only one version per explanation_id
      explanation = await Explanation.findOne({
        explanation_id: explanationId,
      }).lean();
    }

    if (!explanation) {
      throw new AppError("Explanation not found", 404);
    }

    return {
      success: true,
      data: explanation,
    };
  }

  /** NEW: Create explanation with multi-method support. REPLACES your existing createExplanation*/
  async createExplanation(data: any, token: string, userId: string) {
    console.log("🚀 Creating multi-method explanation with data:", data);

    // 1. Generate IDs and Paths
    const explanation_id = await Explanation.generateExplanationId();
    const xai_job_id = `job-${uuidv4()}`;
    const output_dir = explanation_id;

    console.log("🔑 Generated explanation_id:", explanation_id);

    // 2. Generate signed URLs for Python Service (Flask) - SAME AS YOUR CODE
    const MINIO_INTERNAL = process.env.MINIO_ENDPOINT || "http://minio:9000";
    const MINIO_BUCKET = process.env.MINIO_BUCKET || "uploads";
    const dataset_url = `${MINIO_INTERNAL}/${MINIO_BUCKET}/${data.dataset_file_key}`;
    const model_url = data.model_file_key
      ? `${MINIO_INTERNAL}/${MINIO_BUCKET}/${data.model_file_key}`
      : null;
    const ontology_url = data.ontology_file_key
      ? `${MINIO_INTERNAL}/${MINIO_BUCKET}/${data.ontology_file_key}`
      : null;

    console.log("✅ ontology_url:", ontology_url);
    console.log("✅ dataset_url:", dataset_url);
    console.log("✅ model_url:", model_url);

    // 3.  NEW: Handle multi-method selection
    // Support both old format (single method) and new format (method array)
    const selectedMethods = Array.isArray(data.mxai_method)
      ? data.mxai_method
      : [data.mxai_method];

    if (!selectedMethods || selectedMethods.length === 0) {
      throw new AppError("At least one XAI method must be selected", 400);
    }

    console.log("🎯 Selected methods:", selectedMethods);

    // 4. Validate method-modality compatibility
    this.validateMethodCompatibility(selectedMethods, data.modality);

    // 5.  NEW: Save to DB with multi-method schema
    const explanation = await Explanation.create({
      explanation_id,
      user_id: userId,

      context: {
        purpose: data.mxai_purpose,
        task_type: data.task_type,
        predict_type: data.predict_type,
      },

      resources: {
        dataset: {
          key: data.dataset_file_key,
          url: data.dataset_file_url,
        },
        model: {
          key: data.model_file_key,
          url: data.model_file_url,
        },
        cyclopsModelRef: data.cyclopsModelRef,
        ontology: data.ontology_file_key
          ? {
              key: data.ontology_file_key,
              url: ontology_url,
            }
          : undefined,

        output_dir,
        // Initialize empty results structure
        results: {},
      },

      xai_config: {
        //  NEW: Multi-method support
        methods: selectedMethods,
        method: selectedMethods[0], // Backward compatibility
        modality: data.modality,
        parameters: new Map(
          Object.entries({
            // Store original data for method-specific payload building
            original_config: data.config || {},
            focus: data.focus || { type: "latest" },
            explainer: data.explainer || "partition",
            top_k: data.top_k || 5,
            predict_type: data.predict_type,
            task_type: data.task_type,
            ontology_url: ontology_url,
            confidence: data.confidence || 0.7,
          }),
        ),
      },

      execution: {
        status: "pending", // Start as pending
        processing_mode: "sequential", // Sequential processing
        // method_executions will be initialized by pre-save middleware
      },

      metadata: new Map(
        Object.entries({
          xai_job_id,
          original_request: data,
        }),
      ),
    });

    console.log(
      "✅ Explanation created with methods:",
      explanation.xai_config.methods,
    );

    // 6.  NEW: Process methods sequentially in background
    setImmediate(async () => {
      try {
        await this.processExplanationMethods(
          explanation_id,
          selectedMethods,
          data,
          token,
        );
      } catch (error: any) {
        console.error("❌ Multi-method processing failed:", error);

        // Update overall status to failed
        await Explanation.findOneAndUpdate(
          { explanation_id },
          {
            $set: {
              "execution.status": "failed",
              "execution.error_message": `Multi-method processing error: ${error.message}`,
              "execution.completed_at": new Date(),
            },
          },
        );
      }
    });

    return explanation;
  }

  /** NEW: Process multiple XAI methods sequentially*/
  async processExplanationMethods(
    explanation_id: string,
    selectedMethods: string[],
    originalData: any,
    token: string,
  ): Promise<void> {
    console.log(
      `Starting multi-method processing for ${explanation_id}:`,
      selectedMethods,
    );

    // Get the saved explanation to access URLs and other data
    const explanation = await Explanation.findOne({ explanation_id });
    if (!explanation) {
      throw new Error(`Explanation ${explanation_id} not found`);
    }

    const MINIO_INTERNAL = process.env.MINIO_ENDPOINT || "http://minio:8000";
    const MINIO_BUCKET = process.env.MINIO_BUCKET || "uploads";

    // Premium modalities run on xai-services-advance, a separate server with no
    // access to this Docker network's internal MinIO hostname — must use the
    // publicly reachable address instead.
    const isPremiumModalityForUrls = ["Image", "TimeSeries", "Text"].includes(
      originalData.modality,
    );
    const MINIO_BASE = isPremiumModalityForUrls
      ? process.env.MINIO_PUBLIC_ENDPOINT || MINIO_INTERNAL
      : MINIO_INTERNAL;

    const dataset_url = `${MINIO_BASE}/${MINIO_BUCKET}/${originalData.dataset_file_key}`;
    const model_url = originalData.model_file_key
      ? `${MINIO_BASE}/${MINIO_BUCKET}/${originalData.model_file_key}`
      : null;
    const ontology_url = originalData.ontology_file_key
      ? `${MINIO_BASE}/${MINIO_BUCKET}/${originalData.ontology_file_key}`
      : null;

    // Process methods in priority order: SHAP first, then others
    const orderedMethods = this.orderMethodsByPriority(selectedMethods);
    const isPremiumModality = ["Image", "TimeSeries", "Text"].includes(
      originalData.modality,
    );
    for (const method of orderedMethods) {
      console.log(`📊 Processing method: ${method} for ${explanation_id}`);

      try {
        // Update method status to processing
        await Explanation.updateMethodStatus(
          explanation_id,
          method,
          "processing",
          {
            started_at: new Date(),
          },
        );

        const frontendConfig = originalData.config || {};
        const isTimeSeries = originalData.modality === "TimeSeries";
        const isTabular = originalData.modality === "Tabular";
        const isText = originalData.modality === "Text";

        //  REUSE: Your existing buildXaiPayload function!

        //  Build base payload (model + core fields)
        const basePayload = buildXaiPayload({
          ...originalData,
          explanation_id: `${explanation_id}_${method}`,
          output_dir: `${explanation_id}/${method}`,
          dataset_url,
          model_url,
          ontology_url,
          confidence: originalData.confidence,
          xai_method: method,
        });

        const methodPayload = {
          ...basePayload,

          // Pass focus for both TimeSeries and Tabular
          ...((isTimeSeries || isTabular) &&
            originalData.focus && {
              focus: originalData.focus,
            }),

          // Default focus for tabular if not provided — explain latest row
          ...(isTabular &&
            !originalData.focus && {
              focus: { type: "latest" },
            }),
          // Merge configs — skip for Text (config is fully built in buildXaiPayload)
          ...(!isText && {
            config: {
              ...basePayload.config,
              ...frontendConfig,
            },
          }),

          // ✅ Merge configs (THIS FIXES YOUR BUG)
          config: {
            ...basePayload.config, // model config (date_column, etc.)
            ...frontendConfig, // explain/output from UI
          },
        };

        // Premium modalities (Image/TimeSeries/Text) go through CeADAR's company
        // token instead of the user's own Cyclops token — this is the token that
        // must be used BOTH in the payload body and the actual Authorization
        // header below. Keep these in sync; using different tokens in each place
        // is what caused the bug where Flask always saw the user's token.

        const outboundToken = isPremiumModality
          ? `Bearer ${await getCompanyToken()}`
          : token;

        methodPayload.token = outboundToken;
        methodPayload.parent_explanation_id = explanation_id;

        if (isPremiumModality) {
          methodPayload.on_behalf_of = explanation.user_id;
        }

        //const targetXaiServiceUrl = originalData.xai_service_url || process.env.XAI_SERVICE_URL;
        const targetXaiServiceUrl = isPremiumModality
          ? process.env.XAI_SERVICE_URL_PREMIUM
          : process.env.XAI_SERVICE_URL;

        if (!targetXaiServiceUrl) {
          throw new Error(
            isPremiumModality
              ? "XAI_SERVICE_URL_PREMIUM is not configured on this deployment"
              : "XAI_SERVICE_URL is not configured on this deployment",
          );
        }
        console.log("Routing to XAI service:", targetXaiServiceUrl);

        console.log(
          `🔧 ${method.toUpperCase()} payload:`,
          JSON.stringify(methodPayload, null, 2),
        );

        // Call Flask XAI service for this specific method

        console.log("targetXaiServiceUrl", targetXaiServiceUrl);

        const response = await axios.post(
          `${targetXaiServiceUrl}/api/xai/explain`,
          methodPayload,
          {
            timeout: 300000, // 5 minute timeout
            // `outboundToken` already includes the "Bearer " prefix — do NOT
            // wrap it again, that produces "Bearer Bearer ..."
            headers: outboundToken ? { Authorization: outboundToken } : {},
          },
        );

        console.log(
          `✅ ${method.toUpperCase()} request sent successfully:`,
          response.status,
        );
      } catch (error: any) {
        console.error(
          `❌ ${method.toUpperCase()} processing failed:`,
          error.message,
        );

        // A 401 from the premium service means CeADAR rejected our cached
        // token — likely revoked/rotated. Clear it now so the next attempt
        // fetches a fresh one instead of reusing the dead one until expiresAt.
        if (isPremiumModality && error.response?.status === 401) {
          invalidateCompanyToken();
        }

        // ── Extract the actual error message from Flask response body ─────────
        let errorMessage = error.message;

        if (error.response?.data) {
          const flaskData = error.response.data;
          // Flask returns { error: '...', traceback: '...' } on 500
          // or { error_type: '...', error: '...' } on 400
          errorMessage =
            flaskData.error ||
            flaskData.message ||
            flaskData.detail ||
            error.message;
        }
        // ─────────────────────────────────────────────────────────────────────

        // Update this method as failed but continue with others

        await Explanation.updateMethodStatus(explanation_id, method, "failed", {
          error_message: errorMessage, // ← now has the real Flask error
          completed_at: new Date(),
        });

        // Don't throw - continue with next method (partial results strategy)
      }

      // Small delay between methods to avoid overwhelming the Flask service
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    console.log(`🏁 Multi-method processing completed for ${explanation_id}`);
  }

  /**NEW: Order methods by processing priority (SHAP first)*/
  private orderMethodsByPriority(methods: string[]): string[] {
    const priorityOrder = ["shap", "lime", "gradcam"];

    return methods.sort((a, b) => {
      const aIndex = priorityOrder.indexOf(a);
      const bIndex = priorityOrder.indexOf(b);

      // If method not in priority list, put it at the end
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;

      return aIndex - bIndex;
    });
  }

  /**NEW: Validate method-modality compatibility*/
  private validateMethodCompatibility(
    methods: string[],
    modality: string,
  ): void {
    const compatibilityMatrix = {
      Image: ["shap", "lime", "gradcam"],
      Tabular: ["shap", "lime"],
      Timeseries: ["shap"],
      TimeSeries: ["shap"],
      Text: ["shap_classify"],
    };

    const allowed = compatibilityMatrix[modality] || [];
    for (const method of methods) {
      if (!allowed.includes(method)) {
        throw new AppError(
          `Method '${method}' is not compatible with modality '${modality}'. ` +
            `Allowed: ${allowed.join(", ")}`,
          400,
        );
      }
    }

    const supportedMethods =
      compatibilityMatrix[modality as keyof typeof compatibilityMatrix] || [];

    for (const method of methods) {
      if (!supportedMethods.includes(method)) {
        throw new AppError(
          `Method ${method.toUpperCase()} is not compatible with ${modality} data`,
          400,
        );
      }
    }

    // Special validation: GradCAM only works with Image
    if (methods.includes("gradcam") && modality !== "Image") {
      throw new AppError("GradCAM is only available for Image modality", 400);
    }

    console.log("✅ Method compatibility validated:", { methods, modality });
  }

  /**
   * Update explanation
   * ✅ MOSTLY UNCHANGED - Minor adjustments for new schema
   */
  async updateExplanation(
    explanationId: string,
    updateData: {
      explanation_id: any;
      creation_date: any;
      is_deleted: any;
      version: any;
    },
  ) {
    // Prevent updating certain fields
    delete updateData.explanation_id;
    delete updateData.creation_date;
    delete updateData.is_deleted;
    delete updateData.version;

    const explanation: any = await Explanation.findOne({
      explanation_id: explanationId,
    });

    if (!explanation) {
      throw new AppError("Explanation not found", 404);
    }

    // Update fields
    Object.assign(explanation, updateData);
    explanation.updatedAt = new Date(); // New schema uses updatedAt instead of timestamp

    await explanation.save();

    return {
      success: true,
      message: "Explanation updated successfully",
      data: explanation.toJSON(),
    };
  }

  /**
   * Update explanation status
   * ✅ MOSTLY UNCHANGED - Works with new schema
   */
  async updateStatus(
    explanationId: string,
    status: ExplanationStatus,
    errorMessage: string | null = null,
  ) {
    const validStatuses = [
      "pending",
      "processing",
      "explained",
      "failed",
      "partial",
    ];
    const normalizedStatus = status.toLowerCase();

    if (!validStatuses.includes(normalizedStatus)) {
      throw new AppError("Invalid status", 400);
    }

    const explanation = await Explanation.findOneAndUpdate(
      { explanation_id: explanationId },
      {
        "execution.status": normalizedStatus,
        "execution.error_message": errorMessage || null,
      },
      { new: true },
    );

    if (!explanation) {
      throw new AppError("Explanation not found", 404);
    }

    return {
      success: true,
      message: `Explanation status updated to ${status}`,
      data: explanation.toJSON(),
    };
  }

  /**
   * Cancel explanation
   * ✅ UPDATED for new schema
   */
  async cancelExplanation(explanationId: string) {
    const explanation: any = await Explanation.findOne({
      explanation_id: explanationId,
    });

    if (!explanation) {
      throw new AppError("Explanation not found", 404);
    }

    if (!["pending", "processing"].includes(explanation.execution.status)) {
      throw new AppError(
        "Can only cancel pending or processing explanations",
        400,
      );
    }

    // Cancel all pending/processing methods
    for (const method of explanation.xai_config.methods) {
      const methodStatus = explanation.getMethodStatus(method);
      if (
        methodStatus &&
        ["pending", "processing"].includes(methodStatus.status)
      ) {
        await Explanation.updateMethodStatus(explanationId, method, "failed", {
          error_message: "Cancelled by user",
          completed_at: new Date(),
        });
      }
    }

    return {
      success: true,
      message: "Explanation canceled successfully",
      data: explanation.toJSON(),
    };
  }

  /**
   * Delete explanation (soft delete)
   * ✅ UPDATED for new schema (uses actual delete instead of soft delete)
   */
  async deleteExplanation(explanationId: string) {
    const explanation = await Explanation.findOneAndDelete({
      explanation_id: explanationId,
    });

    if (!explanation) {
      throw new AppError("Explanation not found", 404);
    }

    try {
      const deletedCount = await storageService.deleteFolder(
        `${explanationId}`,
      );
      console.log(
        `🗑️ Deleted ${deletedCount} objects under explanations/${explanationId}/`,
      );
    } catch (storageErr: any) {
      console.error(
        `⚠️ Failed to delete storage for ${explanationId}:`,
        storageErr.message,
      );
    }

    // Edge case: deleted before completion — inputs still in staging, not moved
    if (!explanation.resources?.inputs_moved) {
      const modelKey = explanation.resources?.model?.key;
      const datasetKey = explanation.resources?.dataset?.key;

      try {
        if (modelKey) await storageService.deleteFile(modelKey);
        if (datasetKey) await storageService.deleteFile(datasetKey);
        console.log(`🗑️ Deleted un-moved staging inputs for ${explanationId}`);
      } catch (staginErr: any) {
        console.error(
          `⚠️ Failed to delete staging inputs for ${explanationId}:`,
          staginErr.message,
        );
      }
    }

    return {
      success: true,
      message: "Explanation deleted successfully",
    };
  }

  /**
   * Get explanation statistics
   * ✅ UPDATED for new schema field paths
   */
  async getExplanationStats(userId = null) {
    const matchQuery: any = {};
    if (userId) matchQuery.user_id = userId;

    const stats = await Explanation.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          by_status: {
            $push: "$execution.status", // Updated field path
          },
          by_modality: {
            $push: "$xai_config.modality", // Updated field path
          },
          avg_confidence: { $avg: "$execution.overall_confidence_score" }, // Updated field path
        },
      },
      {
        $project: {
          _id: 0,
          total: 1,
          avg_confidence: { $round: ["$avg_confidence", 2] },
          status_distribution: {
            $arrayToObject: {
              $map: {
                input: { $setUnion: "$by_status" },
                as: "status",
                in: {
                  k: "$$status",
                  v: {
                    $size: {
                      $filter: {
                        input: "$by_status",
                        cond: { $eq: ["$$this", "$$status"] },
                      },
                    },
                  },
                },
              },
            },
          },
          modality_distribution: {
            $arrayToObject: {
              $map: {
                input: { $setUnion: "$by_modality" },
                as: "modality",
                in: {
                  k: "$$modality",
                  v: {
                    $size: {
                      $filter: {
                        input: "$by_modality",
                        cond: { $eq: ["$$this", "$$modality"] },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ]);

    return {
      success: true,
      data: stats[0] || {
        total: 0,
        avg_confidence: 0,
        status_distribution: {},
        modality_distribution: {},
      },
    };
  }

  async getExplanationJobStatus(data) {
    try {
      console.log("Received callback from Flask:", data);

      const {
        explanation_id,
        parent_explanation_id,
        method,
        status,
        error_message,
        result,
      } = data;

      console.log("NODEJS_CALLBACK data from python services", data);

      const explanationToUpdate = parent_explanation_id || explanation_id;
      console.log(`Looking for explanation: ${explanationToUpdate}`);
      console.log(`Updating method: ${method || "single-method"}`);

      const explanation = await Explanation.findOne({
        explanation_id: explanationToUpdate,
      });

      if (!explanation) {
        console.error(`❌ Explanation not found: ${explanationToUpdate}`);
        return {
          success: false,
          message: `Explanation ${explanationToUpdate} not found`,
        };
      }

      // Always use the method-based path when method is present.
      // method is always extracted from explanation_id (e.g. "XAI-057_shap" → "shap")
      // so this is always true for any request coming from Flask.
      const isMultiMethod = !!method;

      console.log(
        `🎯 Method-based update: ${method}, isMultiMethod: ${isMultiMethod}`,
      );

      if (isMultiMethod) {
        // Store results using method-specific path (works for 1 or more methods)
        const normalizedStatus = this.mapFlaskStatusToSchema(status);

        if (result && result.length > 0) {
          await this.storeMethodResults(explanationToUpdate, method, result);
        }

        const updatedExplanation = await Explanation.updateMethodStatus(
          explanationToUpdate,
          method,
          normalizedStatus,
          {
            completed_at: new Date(),
            processing_time_ms:
              Date.now() -
              new Date(
                explanation.execution.started_at || explanation.createdAt,
              ).getTime(),
            error_message: error_message || null,
            result_files: result || [],
          },
        );

        console.log(
          `✅ Updated method ${method} to status: ${normalizedStatus}`,
        );

        const overallStatus = updatedExplanation.execution.status;
        const allMethodsDone = ["explained", "failed", "partial"].includes(
          overallStatus,
        );

        console.log("-----allMethodsDone-----", allMethodsDone);

        if (allMethodsDone) {
          // Move model/dataset from staging into explanations/{id}/input/
          await this.moveInputFilesToExplanationFolder(updatedExplanation);
        }
      } else {
        // Legacy fallback — only hits if explanation_id has no underscore
        // Should not happen in normal usage
        console.log(`📊 Legacy single-method fallback (no method parsed)`);
        const normalizedStatus = this.mapFlaskStatusToSchema(status);

        if (result && result.length > 0) {
          explanation.resources.result = result;
        }

        explanation.execution.status = normalizedStatus;
        explanation.execution.completed_at = new Date();
        explanation.updatedAt = new Date();

        if (error_message) {
          explanation.execution.error_message = error_message;
        }

        await explanation.save();
        console.log(`✅ Legacy update to status: ${normalizedStatus}`);
      }

      return {
        success: true,
        message: `Status updated successfully for ${explanationToUpdate}`,
        method: method || "single",
        status: this.mapFlaskStatusToSchema(status),
      };
    } catch (error: any) {
      console.error("❌ Error updating explanation status:", error);
      return {
        success: false,
        message: `Failed to update status: ${error.message}`,
      };
    }
  }

  /**
   * Map Flask status values to our MongoDB schema values
   */
  mapFlaskStatusToSchema(flaskStatus) {
    const statusMap = {
      success: "explained",
      completed: "explained",
      failed: "failed",
      error: "failed",
      processing: "processing",
      pending: "pending",
    };

    return statusMap[flaskStatus?.toLowerCase()] || flaskStatus;
  }

  /**
   * Store method-specific results in the new schema format
   * FIXED VERSION - Handles Mongoose Map updates properly
   */
  async storeMethodResults(explanationId, method, resultFiles) {
    try {
      console.log(
        `🔧 DEBUG: Storing results for ${method}:`,
        resultFiles.length,
        "files",
      );

      const explanation = await Explanation.findOne({
        explanation_id: explanationId,
      });

      if (!explanation) {
        throw new Error(`Explanation ${explanationId} not found`);
      }

      //  FIX: Initialize as Map if it doesn't exist
      if (!explanation.resources.results) {
        explanation.resources.results = new Map();
      }

      // Debug current results using Map methods
      const currentResults = {};
      for (const [key, value] of explanation.resources.results.entries()) {
        currentResults[key] = value;
      }
      console.log(`🔧 DEBUG: Current results:`, currentResults);

      // Store results for this specific method
      explanation.resources.results.set(method, resultFiles);

      //  FIX: Mark the Map field as modified
      explanation.markModified("resources.results");

      // Debug after setting
      const afterResults = {};
      for (const [key, value] of explanation.resources.results.entries()) {
        afterResults[key] = value;
      }
      console.log(`🔧 DEBUG: After setting results:`, afterResults);

      // For backward compatibility, if this is the first/only method, also set legacy fields
      if (
        !explanation.resources.result ||
        explanation.resources.result.length === 0
      ) {
        explanation.resources.result = resultFiles;
      }

      await explanation.save();

      console.log(
        `💾 Successfully stored ${resultFiles.length} result files for method: ${method}`,
      );
    } catch (error) {
      console.error(`❌ Error storing method results for ${method}:`, error);
      throw error;
    }
  }

  /** NEW: Process method-specific results from Flask callback
   */
  private processMethodResults(
    result: any,
    method: string,
  ): Array<{
    file_name: string;
    file_path: string;
    url: string;
    extension: string;
    file_type: "visualization" | "data" | "metadata" | "raw";
  }> {
    if (!Array.isArray(result)) {
      console.warn(
        `⚠️ Expected result array for ${method}, got:`,
        typeof result,
      );
      return [];
    }

    return result.map((file: any) => {
      // Determine file type based on extension and method
      const extension =
        file.extension || file.file_name?.split(".").pop()?.toLowerCase();
      let file_type: "visualization" | "data" | "metadata" | "raw" = "data";

      if (["png", "jpg", "jpeg"].includes(extension)) {
        file_type = "visualization";
      } else if (extension === "json") {
        file_type = "metadata";
      } else if (extension === "npy") {
        file_type = "raw";
      }

      return {
        file_name: file.file_name || `${method}_output.${extension}`,
        file_path: file.file_path || "",
        url: file.url || "",
        extension: extension || "",
        file_type,
      };
    });
  }

  /**
   *  NEW: Get method execution status for a specific explanation and method
   */
  async getMethodExecutionStatus(
    explanation_id: string,
    method?: string,
  ): Promise<any> {
    try {
      const explanation = await Explanation.findOne({ explanation_id });
      if (!explanation) {
        return { success: false, message: "Explanation not found" };
      }

      if (method) {
        // Return specific method status
        const methodStatus = explanation.getMethodStatus(method);
        return {
          success: true,
          data: {
            explanation_id,
            method,
            status: methodStatus?.status || "pending",
            execution: methodStatus,
            overall_status: explanation.execution.status,
          },
        };
      } else {
        // Return all method statuses
        const completedMethods = explanation.getCompletedMethods();
        const allMethodStatuses: any = {};

        explanation.xai_config.methods.forEach((m) => {
          allMethodStatuses[m] = explanation.getMethodStatus(m);
        });

        return {
          success: true,
          data: {
            explanation_id,
            overall_status: explanation.execution.status,
            completed_methods: completedMethods,
            method_executions: allMethodStatuses,
            is_complete: explanation.isFullyComplete(),
          },
        };
      }
    } catch (error: any) {
      console.error("❌ Failed to get method execution status:", error);
      return {
        success: false,
        message: `Failed to get status: ${error.message}`,
      };
    }
  }

  /**
   * ✅ UNCHANGED - Simulate async processing (for demo purposes)
   */
  _simulateProcessing(explanationId: any) {
    setTimeout(async () => {
      try {
        const explanation = await Explanation.findOne({
          explanation_id: explanationId,
        });
        if (explanation && explanation.execution.status === "processing") {
          // Simulate random success/failure
          const success = Math.random() > 0.2; // 80% success rate
          if (success) {
            await this.updateStatus(explanationId, "explained", "");
          } else {
            await this.updateStatus(
              explanationId,
              "failed",
              "Simulated processing error",
            );
          }
        }
      } catch (error) {
        console.error("Error in simulated processing:", error);
      }
    }, 5000); // Simulate 5 seconds processing time
  }

  async moveInputFilesToExplanationFolder(explanation) {
    if (explanation.resources?.inputs_moved) {
      console.log(
        `Inputs already moved for ${explanation.explanation_id}, skipping`,
      );
      return;
    }

    const modelKey = explanation.resources?.model?.key;
    const datasetKey = explanation.resources?.dataset?.key;

    if (!modelKey || !datasetKey) {
      console.warn(
        `Missing input keys for ${explanation.explanation_id}, skipping file move`,
      );
      return;
    }

    const newModelKey = `${explanation.explanation_id}/input/${modelKey.split("/").pop()}`;
    const newDatasetKey = `${explanation.explanation_id}/input/${datasetKey.split("/").pop()}`;

    try {
      await storageService.moveFile(modelKey, newModelKey);
      await storageService.moveFile(datasetKey, newDatasetKey);

      await Explanation.updateOne(
        { explanation_id: explanation.explanation_id },
        {
          $set: {
            "resources.model.key": newModelKey,
            "resources.model.url": `${process.env.MINIO_ENDPOINT}/${process.env.MINIO_BUCKET}/${newModelKey}`,
            "resources.dataset.key": newDatasetKey,
            "resources.dataset.url": `${process.env.MINIO_ENDPOINT}/${process.env.MINIO_BUCKET}/${newDatasetKey}`,
            "resources.inputs_moved": true,
          },
        },
      );

      console.log(
        `✅ Moved input files to explanation folder for ${explanation.explanation_id}`,
      );
    } catch (moveErr: any) {
      console.error(
        `⚠️ Failed to move input files for ${explanation.explanation_id}:`,
        moveErr.message,
      );
    }
  }
}

export default new ExplanationService();
