// src/api/axiosInstance.ts
import axios, {
  AxiosInstance,
  InternalAxiosRequestConfig,
  AxiosError,
} from "axios";
import { getToken } from "../config/keycloak";

// Create axios instance
const axiosInstance: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3001",
  timeout: 300000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor - Add token to all requests
axiosInstance.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken();

    if (token) {
      console.log("baseURL", import.meta.env.VITE_API_URL);
      config.headers.Authorization = `Bearer ${token}`;
      console.log("🔐 Token added to request:", config.url);
    } else {
      console.log("⚠️ No token available for request:", config.url);
    }

    return config;
  },
  (error: AxiosError) => {
    console.error("❌ Request error:", error);
    return Promise.reject(error);
  },
);

// Response interceptor - Handle auth errors
axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      console.error("❌ 401 received — NOT redirecting, token may be stale");
      // DO NOT call login() here — just reject
    }
    if (error.response?.status === 403) {
      console.error("❌ Forbidden");
    }
    return Promise.reject(error);
  },
);

export default axiosInstance;
