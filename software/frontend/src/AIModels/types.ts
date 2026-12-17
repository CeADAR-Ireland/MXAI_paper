/**
 * TypeScript Interfaces for Metadata Detection API
 * ================================================
 *
 * Type definitions for the Flask metadata detection API responses
 * Use these interfaces for better type safety in your React components
 */

export interface ModelMetadataDetectionRequest {
  model_file: File;
}

export interface ModelMetadataDetectionResponse {
  success: boolean;
  confidence: number;
  detected_info: DetectedModelInfo;
  issues: string[];
  recommendations: string[];
  error?: string;
}

export interface DetectedModelInfo {
  framework: ModelFramework;
  preprocessing: PreprocessingMethod;
  class_labels: ClassLabels;
  input_size: string;
  model_type: ModelType;
}

// Enums for better type safety
export type ModelFramework =
  "tensorflow" | "pytorch" | "scikit-learn" | "onnx" | "unknown";

export type PreprocessingMethod = "imagenet" | "auto" | "unknown";

export type ClassLabels = "imagenet" | "unknown" | string; // for custom label descriptions

export type ModelType =
  | "keras"
  | "saved_model"
  | "pytorch"
  | "pickle"
  | "onnx"
  | "zip_archive"
  | "unknown";

export type ConfidenceLevel = "high" | "medium" | "low";

// For the React component state
export interface MetadataDetectionState {
  confidence: number;
  status: "pending" | "detecting" | "completed";
  detectedInfo: {
    preprocessing: string;
    classLabels: string;
    inputSize: string;
    framework: string;
  };
  issues: string[];
}

// For the interpreted results
export interface MetadataInterpretation {
  confidenceLevel: ConfidenceLevel;
  confidencePercentage: number;
  isImageNetModel: boolean;
  isTensorFlowModel: boolean;
  isPyTorchModel: boolean;
  hasKnownPreprocessing: boolean;
  hasKnownLabels: boolean;
  frameworkDescription: string;
  preprocessingDescription: string;
  labelDescription: string;
  hasIssues: boolean;
  needsManualConfig: boolean;
  issues: string[];
  recommendations: string[];
}

// For the API configuration
export interface MetadataDetectionConfig {
  apiEndpoint: string;
  timeout?: number;
  retryAttempts?: number;
  supportedExtensions: string[];
}

// Default configuration
export const DEFAULT_METADATA_CONFIG: MetadataDetectionConfig = {
  apiEndpoint: "/api/v1/detect-model-metadata",
  timeout: 30000, // 30 seconds
  retryAttempts: 1,
  supportedExtensions: [
    ".pkl",
    ".h5",
    ".pth",
    ".pt",
    ".zip",
    ".onnx",
    ".keras",
    ".pb",
  ],
};

// Utility type guards
export const isValidFramework = (
  framework: string,
): framework is ModelFramework => {
  return ["tensorflow", "pytorch", "scikit-learn", "onnx", "unknown"].includes(
    framework,
  );
};

export const isHighConfidence = (confidence: number): boolean =>
  confidence >= 0.8;
export const isMediumConfidence = (confidence: number): boolean =>
  confidence >= 0.5 && confidence < 0.8;
export const isLowConfidence = (confidence: number): boolean =>
  confidence < 0.5;

// Error types
export class MetadataDetectionError extends Error {
  constructor(
    message: string,
    public code?: string,
    public status?: number,
  ) {
    super(message);
    this.name = "MetadataDetectionError";
  }
}

export class InvalidFileTypeError extends MetadataDetectionError {
  constructor(filename: string, supportedTypes: string[]) {
    super(
      `Invalid file type for ${filename}. Supported types: ${supportedTypes.join(", ")}`,
      "INVALID_FILE_TYPE",
    );
  }
}

export class APITimeoutError extends MetadataDetectionError {
  constructor(timeout: number) {
    super(
      `Metadata detection request timed out after ${timeout}ms`,
      "API_TIMEOUT",
    );
  }
}
