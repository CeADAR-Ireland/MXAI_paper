import axios from "axios";
import axiosInstance from "./axiosInstance";

const explanationApi = {
  async getPresignedUrl(payload: {
    fileName: string;
    contentType: string;
    folder?: string;
  }) {
    const response = await axiosInstance.post(`v0/upload/presigned`, payload);

    return response.data.data; // { uploadUrl, key, fileUrl }
  },

  async uploadFile(uploadUrl: string, file: File) {
    await axios.put(uploadUrl, file, {
      headers: {
        "Content-Type": file.type,
      },
    });
  },

  /**
   * Get all explanations with filters
   */
  getAllExplanations: async (params = {}) => {
    const response = await axiosInstance.get("/v0/explanation", { params });
    console.log("responsedd", response);
    return response.data;
  },

  /**
   * Get single explanation by ID
   */
  getExplanationById: async (
    explanationId: string,
    version?: number | null,
  ) => {
    const params = version ? { version } : {};
    const response = await axiosInstance.get(
      `/v0/explanation/${explanationId}`,
      { params },
    );
    return response.data;
  },

  /**
   * Create new explanation
   */
  createExplanation: async (explanationData: any) => {
    console.log("explanationData payload", explanationData);
    const response = await axiosInstance.post(
      "/v0/explanation",
      explanationData,
    );
    return response.data;
  },

  /**
   * Update explanation
   */
  updateExplanation: async (explanationId: string, explanationData: any) => {
    const response = await axiosInstance.put(
      `/v0/explanation/${explanationId}`,
      explanationData,
    );
    return response.data;
  },

  /**
   * Update explanation status
   */
  updateStatus: async (
    explanationId: string,
    status: string,
    errorMessage?: string | null,
  ) => {
    const response = await axiosInstance.patch(
      `/v0/explanation/${explanationId}/status`,
      {
        status,
        error_message: errorMessage,
      },
    );
    return response.data;
  },

  /**
   * Cancel explanation processing
   */
  cancelExplanation: async (explanationId: string) => {
    const response = await axiosInstance.patch(
      `/v0/explanation/${explanationId}/cancel`,
    );
    return response.data;
  },

  /**
   * Delete explanation
   */
  deleteExplanation: async (explanationId: string) => {
    const response = await axiosInstance.delete(
      `/v0/explanation/${explanationId}`,
    );
    return response.data;
  },

  /**
   * Get explanation statistics
   */
  getExplanationStats: async (userId?: string | null) => {
    const params = userId ? { user_id: userId } : {};
    const response = await axiosInstance.get("/v0/explanation/stats", {
      params,
    });
    return response.data;
  },
};

export default explanationApi;
