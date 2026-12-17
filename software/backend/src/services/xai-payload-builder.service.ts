import { BuildPayloadInput } from "../types/explanationType";

export function buildXaiPayload(input: BuildPayloadInput) {
  // Determine top_k based on prediction type
  // Binary usually needs 1 or 2; Multiclass usually needs 5.
  const isBinary = input.predict_type === "binary";
  const defaultTopK = isBinary ? 2 : 5;

  const basePayload: any = {
    explanation_id: input.explanation_id,
    output_dir: input.output_dir,
    data_type: input.modality.toLowerCase(),
    xai_method: input.xai_method,
    data_path: input.dataset_url,
    ...(input.model_url && { model_path: input.model_url }),
  };

  /**
   * IMAGE MODALITY LOGIC
   */
  if (input.modality === "Image") {
    if (input.xai_method === "shap") {
      basePayload.config = {
        explainer: input.explainer || "partition",
        top_k: input.top_k || defaultTopK,
        save_numpy: true,
        predict_type: input.predict_type,
        // Match the specific keys from your provided JSON
        max_evals: input.max_evals || 500,
        colormap: input.colormap || "RdBu_r",
      };
    }

    if (input.xai_method === "gradcam") {
      const isMultiLabel = input.predict_type === "multilabel";
      basePayload.config = {
        method: "gradcam",
        colormap: "hot",
        save_numpy: false,
        multi_label: isMultiLabel,
        classification_type: input.predict_type, // 'binary' | 'multiclass' | 'multilabel'
        threshold: 0.5,
        top_k: input.top_k || defaultTopK,
      };
    }

    if (input.xai_method === "lime") {
      basePayload.config = {
        num_samples: 1000,
        top_labels: isBinary ? 2 : 5,
        batch_size: 10,
        predict_type: input.predict_type,
      };
    }
  }

  /**
   * TIMESERIES
   */
  if (input.modality === "TimeSeries") {
    const defaultPlots = ["waterfall", "summary", "importance", "time_overlay"];
    const userPlots = input.config?.output?.plots || [];
    const mergedPlots = [...new Set([...userPlots, ...defaultPlots])];

    console.log("---vicky---", input.model_type);
    if (input.model_type === "xgboost") {
      basePayload.config = {
        model_type: "xgboost",

        date_column: "date",

        target_column: "sales",

        freq: "D",

        lag_features: [1, 7, 14],

        rolling_windows: [7, 14, 30],

        shap_sample_size: 100,
        explain: input.config?.explain || {
          scope: "local",
          background_samples: 100,
        },

        output: {
          plots: mergedPlots,
          return_shap_values: input.config?.output?.return_shap_values ?? true,
        },
      };
    }

    if (input.model_type === "prophet") {
      basePayload.config = {
        model_type: "prophet",

        date_column: "date",

        target_column: "sales",

        freq: "M",

        lag_features: [1, 3, 6],

        rolling_windows: [3, 6, 12],
      };
    }

    if (input.model_type === "lstm") {
      basePayload.config = {
        model_type: "lstm",

        date_column: "date",

        target_column: "price",

        freq: "D",

        lstm: {
          lookback: 10,

          lstm_units: 128,

          epochs: 50,
        },
      };
    }
  }

  if (input.modality === "Tabular") {
    // Tabular has no config block — preprocessing is inside the pkl.
    // The focus object controls what to explain:
    //   { type: 'latest' }              → explain last row
    //   { type: 'index', value: 42 }    → explain specific row
    //   { type: 'class_summary' }       → explain all classes grouped by target
    if (input.focus) {
      basePayload.focus = input.focus;
    }
  }

  /**
   * TEXT MODALITY
   */
  if (input.modality === "Text") {
    if (input.xai_method === "shap_classify") {
      basePayload.config = {
        max_evals: input.max_evals || 200,
        top_k: input.top_k || 10,
      };
    }
  }

  return basePayload;
}
