import { Document } from "mongoose";

export type Modality =
  "Tabular" | "Image" | "Time Series" | "Text" | "Video" | "Audio";

export interface IIntent extends Document {
  intent_id: string;
  dataset_id: string;
  model_id: string;
  mxai_purpose: string;
  intent_desc: string;
  mxai_method: string;
  creation_date: Date;
  user_id: string;
  modality: Modality;
  is_deleted: boolean;
  metadata: Map<string, any>;
  createdAt: Date;
  updatedAt: Date;
  softDelete(): Promise<IIntent>;
}

export type ExplanationStatus =
  "processing" | "explained" | "canceled" | "failed";
export interface GetStatusExplanation {
  explanation_id: string;
  status: string;
  error_message: string;
  result: any;
}
export interface IExplanation extends Document {
  explnation_id: string;
  dataset_id: string;
  dataset_file_key: string;
  model_file_key: string;
  dataset_file_url: string;
  model_file_url: string;
  output_dir: string;
  result_file_key: string;
  result_file_url: string;
  xai_job_id: string;
  config: Record<string, any>;
  model_id: string;
  mxai_purpose: string;
  predict_type: string;
  task_type: string;
  explnation_desc: string;
  mxai_method: string;
  creation_date: Date;
  timestamp: Date;
  modality: Modality;
  user_id: string;
  confidence_score: number;
  status: ExplanationStatus;
  version: string;
  is_deleted: boolean;
  error_message: string | null;
  processing_time: number | null;
  result_data: Map<string, any>;
  metadata: Map<string, any>;
  createdAt: Date;
  updatedAt: Date;
  updateStatus(
    status: ExplanationStatus,
    errorMessage?: string | null,
  ): Promise<IExplanation>;
  cancel(): Promise<IExplanation>;
  softDelete(): Promise<IExplanation>;
  incrementVersion(): IExplanation;
}

export interface ExplanationFilter {
  page: number;
  limit: number;
  search: string;
  user_id: string;
  dataset_id: string;
  model_id: string;
  status: string;
  modality: string;
  latest_only: boolean;
  sort_by: string;
  sort_order: string;
  is_deleted?: boolean;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: "asc" | "desc";
}

export interface IntentFilters extends PaginationParams {
  search?: string;
  user_id?: string;
  dataset_id?: string;
  model_id?: string;
  modality?: Modality;
}

export interface ExplanationFilters extends PaginationParams {
  search?: string;
  user_id?: string;
  dataset_id?: string;
  model_id?: string;
  status?: ExplanationStatus;
  modality?: Modality;
  latest_only?: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface IntentCreateData {
  intent_id?: string;
  dataset_id: string;
  model_id: string;
  mxai_purpose: string;
  intent_desc: string;
  mxai_method: string;
  user_id: string;
  modality?: Modality;
  metadata?: Map<string, any>;
}

export interface ExplanationCreateData {
  explnation_id?: string;
  dataset_id: string;
  model_id: string;
  mxai_purpose: string;
  explnation_desc: string;
  mxai_method: string;
  user_id: string;
  modality?: Modality;
  status?: ExplanationStatus;
  confidence_score?: number;
  version?: string;
  metadata?: Map<string, any>;
}
