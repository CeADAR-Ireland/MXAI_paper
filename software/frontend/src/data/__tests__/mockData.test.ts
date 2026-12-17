import { describe, it, expect } from "vitest";
import { mockExplanations } from "../../data/mockExplanations";

describe("Mock Data - Explanations", () => {
  it("should have valid explanation data structure", () => {
    expect(Array.isArray(mockExplanations)).toBe(true);
    expect(mockExplanations.length).toBeGreaterThan(0);
  });

  it("each explanation should have required fields", () => {
    mockExplanations.forEach((explanation) => {
      expect(explanation).toHaveProperty("explnation_id");
      expect(explanation).toHaveProperty("dataset_id");
      expect(explanation).toHaveProperty("model_id");
      expect(explanation).toHaveProperty("mxai_purpose");
      expect(explanation).toHaveProperty("explnation_desc");
      expect(explanation).toHaveProperty("mxai_method");
      expect(explanation).toHaveProperty("creation_date");
      expect(explanation).toHaveProperty("timestamp");
      expect(explanation).toHaveProperty("modality");
      expect(explanation).toHaveProperty("user_id");
      expect(explanation).toHaveProperty("confidence_score");
      expect(explanation).toHaveProperty("status");
      expect(explanation).toHaveProperty("version");
    });
  });

  it("explanation IDs should follow XAI-XXX or MXAI-XXX format", () => {
    mockExplanations.forEach((explanation) => {
      expect(explanation.explnation_id).toMatch(/^(XAI|MXAI)-\d{3}$/);
    });
  });

  it("should have unique explanation IDs", () => {
    const ids = mockExplanations.map((exp) => exp.explnation_id);
    const uniqueIds = new Set(ids);
    expect(ids.length).toBe(uniqueIds.size);
  });

  it("status should be one of valid values", () => {
    const validStatuses = ["Processing", "Explained", "Canceled", "Failed"];
    mockExplanations.forEach((explanation) => {
      expect(validStatuses).toContain(explanation.status);
    });
  });

  it("confidence score should be between 0 and 1", () => {
    mockExplanations.forEach((explanation) => {
      expect(explanation.confidence_score).toBeGreaterThanOrEqual(0);
      expect(explanation.confidence_score).toBeLessThanOrEqual(1);
    });
  });

  it("should have at least one explanation for each status", () => {
    const statuses = mockExplanations.map((exp) => exp.status);
    expect(statuses).toContain("Processing");
    expect(statuses).toContain("Explained");
    expect(statuses).toContain("Canceled");
    expect(statuses).toContain("Failed");
  });

  it("all timestamp fields should be valid date strings", () => {
    mockExplanations.forEach((explanation) => {
      expect(new Date(explanation.timestamp).toString()).not.toBe(
        "Invalid Date",
      );
      expect(new Date(explanation.creation_date).toString()).not.toBe(
        "Invalid Date",
      );
    });
  });

  it("version should be in valid format", () => {
    mockExplanations.forEach((explanation) => {
      expect(explanation.version).toMatch(/^\d+\.\d+$/);
    });
  });
});
