export interface BuildPayloadInput {
  config: any;
  explanation_id: any;

  job_id: string;
  output_dir: string;
  predict_type: string;
  modality: string;
  xai_method: string;

  dataset_url: string;
  model_url?: string | null;
  ontology_url?: string; // MinIO URL to .ttl file — Text modality only
  confidence?: number; // Expert AI confidence threshold — Text modality only

  explainer?: string;
  model_type?: string;
  top_k?: number;
  max_evals?: number;
  colormap: string;
  focus?: {
    type: "latest" | "index" | "class_summary";
    value?: number;
  };
}
