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

export interface IntentFilters {
  page?: number;
  limit?: number;
  search?: string;
  user_id?: string;
  dataset_id?: string;
  model_id?: string;
  modality?: Modality;
  sort_by?: string;
  sort_order?: "asc" | "desc";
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

export interface ApiResponse<T = any> {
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
