// Shared Types
export type Modality =
  "Tabular" | "Image" | "Timeseries" | "Text" | "Video" | "Audio";
export type ExplanationStatus =
  | "Processing"
  | "Explained"
  | "Canceled"
  | "Failed"
  | "processing"
  | "explained"
  | "canceled"
  | "failed"
  | "partial"
  | "pending";

// Intent Types
export interface Intent {
  intent_id: string;
  dataset_id: string;
  model_id: string;
  mxai_purpose: string;
  intent_desc: string;
  mxai_method: string;
  creation_date: string;
  user_id: string;
  modality: Modality;
  is_deleted: boolean;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface IntentCreateData {
  dataset_id: string;
  model_id: string;
  mxai_purpose: string;
  intent_desc: string;
  mxai_method: string;
  user_id: string;
  modality?: Modality;
  metadata?: Record<string, any>;
}

// Explanation Types — matches nested MongoDB schema
export interface Explanation {
  _id: string;
  explanation_id: string;
  user_id: string;

  context: {
    purpose: string;
    task_type: "classification" | "regression";
    predict_type: "multiclass" | "binary";
  };

  resources: {
    dataset: { key: string; url: string };
    model: { key: string; url: string };
    output_dir: string;
  };

  xai_config: {
    methods: string[];
    method: string;
    modality: Modality;
    parameters: Record<string, any>;
  };

  execution: {
    method_executions: any;
    status: ExplanationStatus;
    confidence_score: number | null;
    processing_time_ms: number | null;
    error_message: string | null;
  };

  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ExplanationCreateData {
  mxai_purpose: string;
  task_type: "classification" | "regression";
  predict_type: "multiclass" | "binary";
  modality: Modality;
  mxai_method: string;
  explainer?: string;
  model_type?: string;
  dataset_file_key: string;
  model_file_key: string;
  dataset_file_url: string;
  model_file_url: string;
  config: Record<string, any>;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  pagination?: PaginationState;
}

// Pagination Types
export interface PaginationState {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

// Filter Types
export interface IntentFilters {
  search?: string;
  user_id?: string;
  dataset_id?: string;
  model_id?: string;
  modality?: Modality;
  sort_by?: string;
  sort_order?: "asc" | "desc";
}

export interface ExplanationFilters {
  search?: string;
  user_id?: string;
  status?: ExplanationStatus;
  modality?: Modality;
  latest_only?: boolean;
  sort_by?: string;
  sort_order?: "asc" | "desc";
}

// Redux State Types

export interface ExplanationsState {
  explanations: Explanation[];
  selectedExplanation: Explanation | null;
  stats: any;
  pagination: PaginationState;
  filters: ExplanationFilters;
  loading: boolean;
  error: any;
  actionLoading: boolean;
  actionError: any;
}

// Redux Store Type
export interface RootState {
  explanations: ExplanationsState;
}

// Component Props Types
export interface ExplanationsManagementProps {
  userId?: string;
}

export interface SidebarProps {
  activeSection: string;
  setActiveSection: (section: string) => void;
}

export interface HeaderProps {}

// Snackbar Types
export interface SnackbarState {
  open: boolean;
  message: string;
  severity: "success" | "error" | "warning" | "info";
}
