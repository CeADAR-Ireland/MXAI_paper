import type { ElementType } from "react";

// ── Primitive unions ──────────────────────────────────────────────────────

export type XAIMethod = "SHAP" | "LIME" | "GradCAM";

export type DatasetFormat = "CSV" | "Parquet" | "JSON" | "XLSX";

export type ModalityId = "all" | "image" | "timeseries" | "tabular" | "text";

// ── Modality filter item (used in the filter bar) ─────────────────────────

export interface SampleModality {
  id: ModalityId;
  label: string;
  icon: ElementType;
  /** Accent text colour shown on the modality pip badge. Absent for "all". */
  color?: string;
  /** Background colour of the modality pip badge. Absent for "all". */
  bg?: string;
}

// ── Sample model (.pkl bundle entry) ─────────────────────────────────────

export interface SampleModel {
  /** Display name shown on the card header. */
  name: string;
  /** Modality this model belongs to. */
  modality: Exclude<ModalityId, "all">;
  /** Architecture name, e.g. "ResNet-50", "LightGBM". */
  arch: string;
  /** Task description, e.g. "Binary Classification", "Regression". */
  task: string;
  /** XAI methods the bundle supports. */
  xaiMethods: XAIMethod[];
  /** Original data source label, e.g. "HuggingFace", "UCI ML Repository". */
  source: string;
  /** Human-readable file size of the .pkl bundle, e.g. "98 MB". */
  bundleSize: string;
  /** Short description shown in the card body. */
  description: string;
  /** Taxonomy tags rendered as pills, e.g. ["Medical Imaging", "Binary", "CNN"]. */
  tags: string[];
  /**
   * URL used for the ".pkl bundle" download button.
   * Should resolve to a direct file download (S3 presigned URL, MinIO URL, etc.).
   */
  modelDownloadUrl: string;
  datasetDownloadUrl: string;
  /**
   * When true, a "Dataset" button is shown on the card.
   * The companion dataset is resolved via the datasets list using a matching name.
   */
  hasDataset?: boolean;
}

// ── Companion dataset entry ───────────────────────────────────────────────

export interface SampleDataset {
  /** Display name shown in the dataset row. */
  name: string;
  /** File format of the downloadable dataset. */
  format: DatasetFormat;
  /** Human-readable row count, e.g. "1,000". */
  rows: string;
  /** Short description of the dataset contents and intended use. */
  description: string;
  /** Original data provider name, e.g. "UCI ML Repository". */
  source: string;
  /**
   * URL used for the "Download" button on the dataset row.
   * Should resolve to a direct file download.
   */
  downloadUrl: string;
}

// ── Design token map (re-exported so callers can type it) ─────────────────

export interface DesignTokens {
  bg: string;
  panel: string;
  text: string;
  muted: string;
  line: string;
  shadow: string;
}
