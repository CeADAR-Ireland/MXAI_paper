import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import explanationApi from "../../api/explanationApi";
import { Explanation } from "../../types/index";

// Types
interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  user_id?: string;
  status?: string;
  modality?: string;
  latest_only?: boolean;
}

interface FetchExplanationsResponse {
  data: Explanation[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

interface ExplanationsState {
  explanations: Explanation[];
  selectedExplanation: Explanation | null;
  stats: any | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  filters: {
    search: string;
    user_id: string;
    status: string;
    modality: string;
    latest_only: boolean;
  };
  loading: boolean;
  error: any;
  actionLoading: boolean;
  actionError: any;
}

// Async thunks with proper typing
export const fetchExplanations = createAsyncThunk<
  FetchExplanationsResponse,
  PaginationParams | undefined,
  { rejectValue: any }
>(
  "explanations/fetchExplanations",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await explanationApi.getAllExplanations(params);
      console.log("response", response);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const fetchExplanationById = createAsyncThunk<
  Explanation,
  { explanationId: string; version?: number | null },
  { rejectValue: any }
>(
  "explanations/fetchExplanationById",
  async ({ explanationId, version }, { rejectWithValue }) => {
    try {
      const response = await explanationApi.getExplanationById(
        explanationId,
        version,
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const createExplanation = createAsyncThunk<
  Explanation,
  {
    dataset_file: File;
    model_file: File | null;
    mxai_purpose: string;
    task_type: string;
    predict_type: string;
    modality: string;
    mxai_method: string | string[]; //  NEW: Accept both single string and array
    config?: any;
    [key: string]: any;
  },
  { rejectValue: any }
>("explanations/createWithUpload", async (payload, { rejectWithValue }) => {
  try {
    // 1. Separate the raw File objects from the rest of the metadata
    const { dataset_file, model_file, ...restOfData } = payload;

    console.log("create explanation payload", payload);

    //  NEW: Handle both single method and multi-method input
    const selectedMethods = Array.isArray(payload.mxai_method)
      ? payload.mxai_method
      : [payload.mxai_method];

    console.log("🎯 Selected methods for processing:", selectedMethods);

    //  NEW: Validate method selection
    if (!selectedMethods || selectedMethods.length === 0) {
      return rejectWithValue("At least one XAI method must be selected");
    }

    //  NEW: Validate method-modality compatibility on frontend
    const validateMethodCompatibility = (
      methods: string[],
      modality: string,
    ): string | null => {
      const compatibilityMatrix: Record<string, string[]> = {
        Image: ["shap", "lime", "gradcam"],
        Tabular: ["shap", "lime"],
        TimeSeries: ["shap"],
        Text: ["shap_classify"],
      };

      const supportedMethods = compatibilityMatrix[modality] || ["shap"];

      for (const method of methods) {
        if (!supportedMethods.includes(method)) {
          return `${method.toUpperCase()} is not compatible with ${modality} data`;
        }
      }

      // Special validation: GradCAM only works with Image
      if (methods.includes("gradcam") && modality !== "Image") {
        return "GradCAM is only available for Image modality";
      }

      return null; // No errors
    };

    const compatibilityError = validateMethodCompatibility(
      selectedMethods,
      payload.modality,
    );
    if (compatibilityError) {
      return rejectWithValue(compatibilityError);
    }

    // Helper to get content type with fallback for ML-specific files - UNCHANGED
    const getContentType = (file: File): string => {
      if (file.type) return file.type;
      const ext = file.name.split(".").pop()?.toLowerCase();
      const mimeTypes: Record<string, string> = {
        zip: "application/zip",
        pt: "application/octet-stream",
        pth: "application/octet-stream",
        h5: "application/octet-stream",
        pkl: "application/octet-stream",
        csv: "text/csv",
        json: "application/json",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        png: "image/png",
      };
      return mimeTypes[ext || ""] || "application/octet-stream";
    };

    // Step 2 — presigned URLs (model optional, ontology conditional)
    const presignedRequests: Promise<any>[] = [
      explanationApi.getPresignedUrl({
        fileName: dataset_file.name,
        contentType: getContentType(dataset_file),
        folder: "datasets",
      }),
    ];

    if (model_file) {
      presignedRequests.push(
        explanationApi.getPresignedUrl({
          fileName: model_file.name,
          contentType: getContentType(model_file),
          folder: "models",
        }),
      );
    }

    const presignedResults = await Promise.all(presignedRequests);
    const datasetPresigned = presignedResults[0];
    const modelPresigned = model_file ? presignedResults[1] : null;

    // Step 3 — uploads
    const uploadRequests: Promise<any>[] = [
      explanationApi.uploadFile(datasetPresigned.uploadUrl, dataset_file),
    ];

    if (model_file && modelPresigned) {
      uploadRequests.push(
        explanationApi.uploadFile(modelPresigned.uploadUrl, model_file),
      );
    }

    await Promise.all(uploadRequests);

    /**
     * 4.  UPDATED: Create explanation record in DB with multi-method support
     */
    const response = await explanationApi.createExplanation({
      ...restOfData, // Includes mxai_purpose, modality, task_type, predict_type, config, etc.

      //  NEW: Send methods array to backend (your backend service expects this now)
      mxai_method: selectedMethods, // Backend processes this as array

      // Add/Overwrite storage info from MinIO results - UNCHANGED
      dataset_file_key: datasetPresigned.key,

      ...(modelPresigned && {
        model_file_key: modelPresigned.key,
        model_file_url: modelPresigned.fileUrl,
      }),

      dataset_file_url: datasetPresigned.fileUrl,

      //  NEW: Add multi-method metadata for better tracking
      selected_methods_count: selectedMethods.length,
      is_multi_method: selectedMethods.length > 1,
      processing_strategy: "sequential", // Could be made configurable later
    });

    console.log("✅ Multi-method explanation created successfully:", {
      explanation_id: response.data.explanation_id,
      methods: selectedMethods,
      count: selectedMethods.length,
    });

    return response.data;
  } catch (error: any) {
    console.error("Error in multi-method createExplanation Thunk:", error);

    //  ENHANCED: Better error messages for multi-method scenarios
    let errorMessage = "An unknown error occurred during upload";

    if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    } else if (error.message) {
      errorMessage = error.message;
    }

    // Add context for multi-method errors
    if (Array.isArray(payload.mxai_method) && payload.mxai_method.length > 1) {
      errorMessage = `Multi-method analysis failed: ${errorMessage}`;
    }

    return rejectWithValue(errorMessage);
  }
});

export const updateExplanation = createAsyncThunk<
  Explanation,
  { explanationId: string; explanationData: any },
  { rejectValue: any }
>(
  "explanations/updateExplanation",
  async ({ explanationId, explanationData }, { rejectWithValue }) => {
    try {
      const response = await explanationApi.updateExplanation(
        explanationId,
        explanationData,
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const updateExplanationStatus = createAsyncThunk<
  Explanation,
  { explanationId: string; status: string; errorMessage?: string | null },
  { rejectValue: any }
>(
  "explanations/updateStatus",
  async ({ explanationId, status, errorMessage }, { rejectWithValue }) => {
    try {
      const response = await explanationApi.updateStatus(
        explanationId,
        status,
        errorMessage ? errorMessage : null,
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const cancelExplanation = createAsyncThunk<
  Explanation,
  string,
  { rejectValue: any }
>(
  "explanations/cancelExplanation",
  async (explanationId, { rejectWithValue }) => {
    try {
      const response = await explanationApi.cancelExplanation(explanationId);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const deleteExplanation = createAsyncThunk<
  string,
  string,
  { rejectValue: any }
>(
  "explanations/deleteExplanation",
  async (explanationId, { rejectWithValue }) => {
    try {
      await explanationApi.deleteExplanation(explanationId);
      return explanationId;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
);

export const fetchExplanationStats = createAsyncThunk<
  any,
  string | null | undefined,
  { rejectValue: any }
>("explanations/fetchExplanationStats", async (userId, { rejectWithValue }) => {
  try {
    const response = await explanationApi.getExplanationStats(userId);
    return response.data;
  } catch (error: any) {
    return rejectWithValue(error.response?.data || error.message);
  }
});

// Initial state
const initialState: ExplanationsState = {
  explanations: [],
  selectedExplanation: null,
  stats: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    pages: 0,
  },
  filters: {
    search: "",
    user_id: "",
    status: "",
    modality: "",
    latest_only: true,
  },
  loading: false,
  error: null,
  actionLoading: false,
  actionError: null,
};

// Slice
const explanationsSlice = createSlice({
  name: "explanations",
  initialState,
  reducers: {
    setFilters: (
      state,
      action: PayloadAction<Partial<ExplanationsState["filters"]>>,
    ) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    setPagination: (
      state,
      action: PayloadAction<Partial<ExplanationsState["pagination"]>>,
    ) => {
      state.pagination = { ...state.pagination, ...action.payload };
    },
    clearSelectedExplanation: (state) => {
      state.selectedExplanation = null;
    },
    clearError: (state) => {
      state.error = null;
      state.actionError = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch explanations
    builder
      .addCase(fetchExplanations.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchExplanations.fulfilled, (state, action) => {
        state.loading = false;
        state.explanations = action.payload.data;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchExplanations.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Fetch explanation by ID
    builder
      .addCase(fetchExplanationById.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(fetchExplanationById.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.selectedExplanation = action.payload;
      })
      .addCase(fetchExplanationById.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Create explanation
    builder
      .addCase(createExplanation.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(createExplanation.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.explanations.unshift(action.payload);
        state.pagination.total += 1;
      })
      .addCase(createExplanation.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Update explanation
    builder
      .addCase(updateExplanation.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(updateExplanation.fulfilled, (state, action) => {
        state.actionLoading = false;
        const index = state.explanations.findIndex(
          (exp) => exp.explanation_id === action.payload.explanation_id,
        );
        if (index !== -1) {
          state.explanations[index] = action.payload;
        }
        if (
          state.selectedExplanation?.explanation_id ===
          action.payload.explanation_id
        ) {
          state.selectedExplanation = action.payload;
        }
      })
      .addCase(updateExplanation.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Update status
    builder
      .addCase(updateExplanationStatus.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(updateExplanationStatus.fulfilled, (state, action) => {
        state.actionLoading = false;
        const index = state.explanations.findIndex(
          (exp) => exp.explanation_id === action.payload.explanation_id,
        );
        if (index !== -1) {
          state.explanations[index] = action.payload;
        }
      })
      .addCase(updateExplanationStatus.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Cancel explanation
    builder
      .addCase(cancelExplanation.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(cancelExplanation.fulfilled, (state, action) => {
        state.actionLoading = false;
        const index = state.explanations.findIndex(
          (exp) => exp.explanation_id === action.payload.explanation_id,
        );
        if (index !== -1) {
          state.explanations[index] = action.payload;
        }
      })
      .addCase(cancelExplanation.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Delete explanation
    builder
      .addCase(deleteExplanation.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(deleteExplanation.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.explanations = state.explanations.filter(
          (exp) => exp.explanation_id !== action.payload,
        );
        state.pagination.total -= 1;
      })
      .addCase(deleteExplanation.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });

    // Fetch stats
    builder
      .addCase(fetchExplanationStats.pending, (state) => {
        state.actionLoading = true;
        state.actionError = null;
      })
      .addCase(fetchExplanationStats.fulfilled, (state, action) => {
        state.actionLoading = false;
        state.stats = action.payload;
      })
      .addCase(fetchExplanationStats.rejected, (state, action) => {
        state.actionLoading = false;
        state.actionError = action.payload;
      });
  },
});

export const {
  setFilters,
  setPagination,
  clearSelectedExplanation,
  clearError,
} = explanationsSlice.actions;

export default explanationsSlice.reducer;
