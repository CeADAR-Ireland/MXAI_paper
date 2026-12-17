/**
 * Custom React Hook for Model Metadata Detection
 * =============================================
 *
 * Provides easy integration with the Flask metadata detection API
 * Handles loading states, errors, and response processing
 *
 * Usage:
 * const { detectMetadata, loading, error, result } = useMetadataDetection();
 * await detectMetadata(file);
 */

import { useState, useCallback } from "react";

interface MetadataDetectionResult {
  success: boolean;
  confidence: number;
  detected_info: {
    framework: string;
    preprocessing: string;
    class_labels: string;
    input_size: string;
    model_type: string;
  };
  issues: string[];
  recommendations: string[];
  error?: string;
}

interface UseMetadataDetectionReturn {
  detectMetadata: (file: File) => Promise<MetadataDetectionResult | null>;
  loading: boolean;
  error: string | null;
  result: MetadataDetectionResult | null;
  clearResult: () => void;
}

export const useMetadataDetection = (): UseMetadataDetectionReturn => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MetadataDetectionResult | null>(null);

  const detectMetadata = useCallback(
    async (file: File): Promise<MetadataDetectionResult | null> => {
      if (!file) {
        setError("No file provided");
        return null;
      }

      // Validate file type (optional)
      const validExtensions = [
        ".pkl",
        ".h5",
        ".pth",
        ".pt",
        ".zip",
        ".onnx",
        ".keras",
        ".pb",
      ];
      const fileExtension = file.name
        .toLowerCase()
        .substring(file.name.lastIndexOf("."));
      if (!validExtensions.includes(fileExtension)) {
        setError(
          `Unsupported file type: ${fileExtension}. Supported: ${validExtensions.join(", ")}`,
        );
        return null;
      }

      setLoading(true);
      setError(null);
      setResult(null);

      try {
        // Create FormData
        const formData = new FormData();
        formData.append("model_file", file);

        // Make API call
        const response = await fetch("/api/v1/detect-model-metadata", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`API Error (${response.status}): ${errorText}`);
        }

        const data: MetadataDetectionResult = await response.json();

        if (data.success) {
          setResult(data);
          setError(null);
          return data;
        } else {
          throw new Error(data.error || "Metadata detection failed");
        }
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error occurred";
        setError(errorMessage);
        console.error("Metadata detection failed:", err);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  return {
    detectMetadata,
    loading,
    error,
    result,
    clearResult,
  };
};

/**
 * Helper function to interpret metadata detection results
 */
export const interpretMetadataResult = (result: MetadataDetectionResult) => {
  const { confidence, detected_info, issues, recommendations } = result;

  return {
    // Confidence assessment
    confidenceLevel:
      confidence >= 0.8 ? "high" : confidence >= 0.5 ? "medium" : "low",
    confidencePercentage: Math.round(confidence * 100),

    // Quick checks
    isImageNetModel:
      detected_info.class_labels === "imagenet" ||
      detected_info.preprocessing === "imagenet",
    isTensorFlowModel: detected_info.framework === "tensorflow",
    isPyTorchModel: detected_info.framework === "pytorch",
    hasKnownPreprocessing:
      detected_info.preprocessing !== "auto" &&
      detected_info.preprocessing !== "unknown",
    hasKnownLabels: detected_info.class_labels !== "unknown",

    // User-friendly descriptions
    frameworkDescription: getFrameworkDescription(detected_info.framework),
    preprocessingDescription: getPreprocessingDescription(
      detected_info.preprocessing,
    ),
    labelDescription: getLabelDescription(detected_info.class_labels),

    // Issues and recommendations
    hasIssues: issues.length > 0,
    needsManualConfig: confidence < 0.7,
    issues,
    recommendations,
  };
};

// Helper functions for user-friendly descriptions
const getFrameworkDescription = (framework: string): string => {
  switch (framework) {
    case "tensorflow":
      return "TensorFlow/Keras model";
    case "pytorch":
      return "PyTorch model";
    case "scikit-learn":
      return "Scikit-learn model";
    case "onnx":
      return "ONNX model";
    default:
      return "Unknown framework";
  }
};

const getPreprocessingDescription = (preprocessing: string): string => {
  switch (preprocessing) {
    case "imagenet":
      return "ImageNet standard preprocessing";
    case "auto":
      return "Auto-detect preprocessing";
    case "unknown":
      return "Unknown preprocessing";
    default:
      return `Custom preprocessing: ${preprocessing}`;
  }
};

const getLabelDescription = (labels: string): string => {
  switch (labels) {
    case "imagenet":
      return "ImageNet 1000 classes";
    case "unknown":
      return "Unknown class labels";
    default:
      return `Custom labels: ${labels}`;
  }
};

/**
 * Example usage component
 */
/*
import React from 'react';
import { useMetadataDetection, interpretMetadataResult } from './useMetadataDetection';

const MetadataDetectionExample: React.FC = () => {
  const { detectMetadata, loading, error, result } = useMetadataDetection();

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      await detectMetadata(file);
    }
  };

  const interpretation = result ? interpretMetadataResult(result) : null;

  return (
    <div>
      <input type="file" onChange={handleFileUpload} />
      
      {loading && <p>Analyzing model...</p>}
      
      {error && <p style={{color: 'red'}}>Error: {error}</p>}
      
      {interpretation && (
        <div>
          <h3>Metadata Detection Results</h3>
          <p>Confidence: {interpretation.confidenceLevel} ({interpretation.confidencePercentage}%)</p>
          <p>Framework: {interpretation.frameworkDescription}</p>
          <p>Preprocessing: {interpretation.preprocessingDescription}</p>
          <p>Labels: {interpretation.labelDescription}</p>
          
          {interpretation.hasIssues && (
            <div>
              <h4>Issues:</h4>
              <ul>
                {interpretation.issues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
          
          {interpretation.recommendations.length > 0 && (
            <div>
              <h4>Recommendations:</h4>
              <ul>
                {interpretation.recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MetadataDetectionExample;
*/
