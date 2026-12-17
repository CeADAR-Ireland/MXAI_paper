import React, { useState, useEffect } from "react";
import { Box, Typography, Chip, Stack, CircularProgress } from "@mui/material";
import { styled } from "@mui/material/styles";

interface XAIOverviewProps {
  explanation?: any;
  onMethodClick?: (method: string) => void;
}

const Card = styled(Box)(() => ({
  backgroundColor: "#ffffff",
  border: "1px solid #e8edf3",
  borderRadius: "16px",
  overflow: "hidden",
}));

const CardBody = styled(Box)(() => ({
  padding: "1.5rem 1.75rem",
}));

const cleanUrl = (url: string): string => {
  if (!url) return url;
  if (url.includes("/v0/upload/file/")) return url;
  const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4001/api";
  const patterns = ["/mxai-data/", "/xai-data/", "/uploads/"];
  for (const pattern of patterns) {
    if (url.includes(pattern)) {
      const filePath = url.split(pattern)[1]?.split("?")[0];
      if (filePath) return `${apiBase}/v0/upload/file/${filePath}`;
    }
  }
  return url;
};

const friendlyFileName = (key: string): string =>
  key?.split("/").pop()?.split("-").slice(1).join("-") ?? key ?? "—";

const METHOD_DESCRIPTIONS: Record<string, Record<string, string>> = {
  Image: {
    gradcam: "Shows where the model focused most when making the prediction.",
    lime: "Shows the image segments that most influenced the prediction.",
    shap: "Shows which pixels or regions support or oppose the selected prediction.",
  },
  Tabular: {
    shap: "Shows which factors had the strongest impact on the prediction and whether they pushed the result higher or lower.",
    lime: "Highlights the conditions that most influenced the prediction for this specific record.",
  },
  TimeSeries: {
    shap: "Shows which time steps and features contributed most to the model's prediction.",
  },
  Text: {
    shap_concept:
      "Identifies which concepts in the text most influenced the generated output.",
    shap_classify:
      "Shows which tokens or phrases pushed the classification toward the predicted label.",
  },
};

const getConfidenceLabel = (c: number) => {
  if (c >= 0.7)
    return { label: "High confidence", color: "#92400e", bg: "#fff7ed" };
  if (c >= 0.4)
    return { label: "Medium confidence", color: "#92400e", bg: "#fff7ed" };
  return { label: "Low confidence", color: "#991b1b", bg: "#fef2f2" };
};

const getReliabilityNote = (predictions: any[], taskType: string): string => {
  if (taskType === "regression") {
    return "This prediction reflects the model's estimate based on the available data. The explanations help identify which factors most strongly influenced the outcome.";
  }
  if (!predictions || predictions.length < 2) return "";
  const top = predictions[0];
  const second = predictions[1];
  if (top.confidence >= 0.6) {
    return `Treat this as a relatively confident result. The next highest prediction is "${second.class}" at ${(second.confidence * 100).toFixed(2)}%, which is substantially lower than the top prediction.`;
  }
  if (top.confidence >= 0.35) {
    return `The model is moderately confident. There is a ${((top.confidence - second.confidence) * 100).toFixed(1)}% gap over the second class "${second.class}". Review the explanations to validate.`;
  }
  return `The model shows low confidence (${(top.confidence * 100).toFixed(2)}%) in this prediction. Multiple classes are close — treat this result with caution.`;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const OriginalImage: React.FC<{ url: string }> = ({ url }) => {
  const [err, setErr] = useState(false);
  if (!url || err) {
    return (
      <Box
        sx={{
          width: 148,
          height: 148,
          borderRadius: "12px",
          bgcolor: "#f1f5f9",
          border: "1px solid #e2e8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Typography variant="caption" color="text.secondary">
          No image
        </Typography>
      </Box>
    );
  }
  return (
    <Box
      sx={{
        position: "relative",
        width: 148,
        height: 148,
        borderRadius: "12px",
        overflow: "hidden",
        flexShrink: 0,
        border: "1px solid #e2e8f0",
      }}
    >
      <img
        src={url}
        alt="Original"
        onError={() => setErr(true)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
      <Box
        sx={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          p: "5px 8px",
          background: "rgba(0,0,0,0.55)",
          backdropFilter: "blur(4px)",
        }}
      >
        <Typography
          sx={{
            fontSize: "10px",
            fontWeight: 600,
            color: "white",
            letterSpacing: "0.04em",
          }}
        >
          Original image
        </Typography>
      </Box>
    </Box>
  );
};

const ConfidenceBar: React.FC<{
  label: string;
  value: number;
  isTop: boolean;
}> = ({ label, value, isTop }) => (
  <Box
    sx={{
      display: "grid",
      gridTemplateColumns: "120px 1fr 52px",
      gap: "10px",
      alignItems: "center",
      mb: 1,
    }}
  >
    <Typography
      sx={{
        fontSize: "13px",
        fontWeight: isTop ? 600 : 400,
        color: isTop ? "#0f172a" : "#64748b",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </Typography>
    <Box
      sx={{
        height: 6,
        bgcolor: "#f1f5f9",
        borderRadius: "999px",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          height: "100%",
          width: `${Math.min(value * 100, 100)}%`,
          bgcolor: isTop ? "#2563eb" : "#bfdbfe",
          borderRadius: "999px",
          transition: "width 0.6s ease",
        }}
      />
    </Box>
    <Typography
      sx={{
        fontSize: "12px",
        fontFamily: "monospace",
        fontWeight: isTop ? 700 : 400,
        color: isTop ? "#2563eb" : "#94a3b8",
        textAlign: "right",
      }}
    >
      {(value * 100).toFixed(2)}%
    </Typography>
  </Box>
);

const MethodCard: React.FC<{
  label: string;
  description: string;
  onClick?: () => void;
}> = ({ label, description, onClick }) => (
  <Box
    onClick={onClick}
    sx={{
      flex: 1,
      p: "1rem 1.25rem",
      borderRadius: "12px",
      border: "1px solid #e8edf3",
      bgcolor: "#fafbfc",
      cursor: onClick ? "pointer" : "default",
      transition: "all 0.15s",
      "&:hover": onClick ? { borderColor: "#93c5fd", bgcolor: "#eff6ff" } : {},
    }}
  >
    <Typography
      sx={{ fontSize: "13px", fontWeight: 700, color: "#0f172a", mb: "6px" }}
    >
      {label}
    </Typography>
    <Typography sx={{ fontSize: "12px", color: "#64748b", lineHeight: 1.55 }}>
      {description}
    </Typography>
  </Box>
);

const InstanceRow: React.FC<{ label: string; value: string | number }> = ({
  label,
  value,
}) => (
  <Box
    sx={{
      p: "0.875rem 1rem",
      borderRadius: "8px",
      bgcolor: "#f8fafc",
      border: "1px solid #f1f5f9",
      mb: "8px",
    }}
  >
    <Typography
      sx={{
        fontSize: "11px",
        color: "#94a3b8",
        fontWeight: 600,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        mb: "3px",
      }}
    >
      {label}
    </Typography>
    <Typography
      sx={{
        fontSize: "16px",
        fontWeight: 700,
        color: "#0f172a",
        wordBreak: "break-word",
        fontFamily: typeof value === "number" ? "monospace" : "inherit",
      }}
    >
      {value}
    </Typography>
  </Box>
);

const FeatureTable: React.FC<{ instance: Record<string, any> }> = ({
  instance,
}) => {
  const entries = Object.entries(instance);
  if (!entries.length) return null;
  return (
    <Box
      sx={{
        border: "1px solid #e8edf3",
        borderRadius: "10px",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          px: "1rem",
          py: "0.6rem",
          bgcolor: "#f8fafc",
          borderBottom: "1px solid #e8edf3",
        }}
      >
        <Typography
          sx={{
            fontSize: "11px",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#94a3b8",
          }}
        >
          Feature
        </Typography>
        <Typography
          sx={{
            fontSize: "11px",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#94a3b8",
          }}
        >
          Value
        </Typography>
      </Box>
      {entries.map(([key, val], i) => (
        <Box
          key={key}
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr auto",
            px: "1rem",
            py: "0.6rem",
            borderBottom: i < entries.length - 1 ? "1px solid #f1f5f9" : "none",
            "&:hover": { bgcolor: "#f8fafc" },
          }}
        >
          <Typography sx={{ fontSize: "13px", color: "#475569" }}>
            {key}
          </Typography>
          <Typography
            sx={{
              fontSize: "13px",
              fontFamily: "monospace",
              fontWeight: 600,
              color: "#0f172a",
            }}
          >
            {val !== null && val !== undefined ? String(val) : "—"}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

// ─── usePredictions ───────────────────────────────────────────────────────────

const usePredictions = (explanation: any, modality: string) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [available, setAvailable] = useState(false);

  const methods: string[] = explanation?.xai_config?.methods ?? [];

  useEffect(() => {
    if (!explanation || modality === "TimeSeries") return;

    // ── Text modality: generic.json lives in flat resources.result ────
    if (modality === "Text") {
      const flatResult: any[] = explanation?.resources?.result ?? [];
      const genericFile = flatResult.find(
        (f: any) =>
          f.file_name === "generic.json" || f.url?.includes("generic.json"),
      );
      if (genericFile?.url) {
        setAvailable(true);
        setLoading(true);
        fetch(cleanUrl(genericFile.url), { credentials: "include" })
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
          .then((d) => setData(d))
          .catch(() => setData(null))
          .finally(() => setLoading(false));
      }
      return;
    }

    // ── Other modalities: look through method result files ────────────
    const results = explanation?.resources?.results ?? {};
    const executions = explanation?.execution?.method_executions ?? {};

    for (const method of methods) {
      const methodResults: any[] =
        executions[method]?.result_files ??
        (results instanceof Map ? results.get(method) : results[method]) ??
        [];

      const genericFile = methodResults.find(
        (f: any) =>
          f.file_name === "generic.json" || f.url?.includes("generic.json"),
      );

      if (genericFile?.url) {
        setAvailable(true);
        setLoading(true);
        fetch(cleanUrl(genericFile.url), { credentials: "include" })
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
          .then((d) => setData(d))
          .catch(() => setData(null))
          .finally(() => setLoading(false));
        return;
      }
    }

    setAvailable(false);
  }, [explanation?.explanation_id]);

  return { data, loading, available };
};

// ─── Main Component ───────────────────────────────────────────────────────────

const XAIOverview: React.FC<XAIOverviewProps> = ({
  explanation,
  onMethodClick,
}) => {
  const modality = explanation?.xai_config?.modality ?? "Image";
  const taskType =
    explanation?.xai_config?.parameters?.task_type ??
    explanation?.context?.task_type ??
    "classification";
  const isRegression = taskType === "regression";
  const methods: string[] = explanation?.xai_config?.methods ?? [];

  const {
    data: genericJson,
    loading,
    available,
  } = usePredictions(explanation, modality);

  const predictions: any[] = genericJson?.predictions ?? [];
  const prediction = genericJson?.prediction ?? {};
  const instance = genericJson?.instance ?? {};
  const methodDescriptions = METHOD_DESCRIPTIONS[modality] ?? {};

  // Image original
  const originalImageUrl =
    modality === "Image"
      ? cleanUrl(explanation?.resources?.dataset?.url ?? "")
      : "";

  // Top prediction
  const topPrediction = predictions[0];
  const topClass =
    topPrediction?.class ??
    prediction?.predicted_label ??
    prediction?.predicted_value ??
    "—";
  const topConf = topPrediction?.confidence ?? null;
  const confMeta = topConf !== null ? getConfidenceLabel(topConf) : null;
  const reliabilityNote = available
    ? getReliabilityNote(predictions, taskType)
    : "";

  // Text-specific data
  const conceptScores: Record<string, number> =
    genericJson?.concept_scores ?? {};
  const sortedConcepts = Object.entries(conceptScores).sort(
    ([, a], [, b]) => b - a,
  );
  const inputPrompt: string =
    genericJson?.input_prompt ?? genericJson?.input_text ?? "";
  const generatedText: string = genericJson?.generated_text ?? "";
  const predictedLabel: string = genericJson?.predicted_label ?? "";
  const predictedProb: number = genericJson?.predicted_probability ?? 0;
  const textPredictions: any[] = genericJson?.predictions ?? [];

  if (!explanation)
    return (
      <Box p={4}>
        <Typography color="error">No explanation data available.</Typography>
      </Box>
    );

  const ReliabilityNote = reliabilityNote ? (
    <Box
      sx={{
        p: "10px 14px",
        bgcolor: "#fff7ed",
        borderLeft: "3px solid #f97316",
        borderRadius: "0 8px 8px 0",
      }}
    >
      <Typography sx={{ fontSize: "12px", color: "#92400e", lineHeight: 1.6 }}>
        <strong>Reliability note:</strong> {reliabilityNote}
      </Typography>
    </Box>
  ) : null;

  const MethodCards =
    methods.length > 0 ? (
      <Card>
        <CardBody>
          <Typography
            sx={{
              fontSize: "18px",
              fontWeight: 700,
              color: "#0f172a",
              mb: "4px",
            }}
          >
            How to read the explanations
          </Typography>
          <Typography
            sx={{ fontSize: "13px", color: "#64748b", mb: "1.25rem" }}
          >
            Each XAI method answers a slightly different question.
          </Typography>
          <Box sx={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {methods.map((method) => {
              const desc = methodDescriptions[method];
              if (!desc) return null;
              const labelMap: Record<string, string> = {
                shap: "SHAP",
                lime: "LIME",
                gradcam: "Grad-CAM",
                shap_concept: "SHAP Concept",
                shap_classify: "SHAP Classify",
              };
              return (
                <MethodCard
                  key={method}
                  label={labelMap[method] ?? method.toUpperCase()}
                  description={desc}
                  onClick={
                    onMethodClick ? () => onMethodClick(method) : undefined
                  }
                />
              );
            })}
          </Box>
        </CardBody>
      </Card>
    ) : null;

  return (
    <Box
      sx={{
        p: "24px 28px",
        display: "grid",
        gridTemplateColumns: "1fr 300px",
        gap: "20px",
        alignItems: "start",
        bgcolor: "#f7f9fc",
        minHeight: "100%",
      }}
    >
      {/* ══ LEFT COLUMN ══ */}
      <Stack spacing="16px">
        <Card>
          <CardBody>
            <Box
              sx={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                mb: "1.25rem",
              }}
            >
              <Box>
                <Typography
                  sx={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "#0f172a",
                    mb: "3px",
                  }}
                >
                  Quick answer
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "#64748b" }}>
                  Understand how the model arrived at this prediction.
                </Typography>
              </Box>
              {confMeta && (
                <Chip
                  label={confMeta.label.toUpperCase()}
                  size="small"
                  sx={{
                    bgcolor: confMeta.bg,
                    color: confMeta.color,
                    fontWeight: 700,
                    fontSize: "11px",
                    height: 26,
                    borderRadius: "8px",
                    border: `1px solid ${confMeta.color}33`,
                    flexShrink: 0,
                    ml: 2,
                  }}
                />
              )}
              {isRegression && !confMeta && modality !== "Text" && (
                <Chip
                  label={
                    modality === "TimeSeries"
                      ? "TIME SERIES REGRESSION"
                      : "REGRESSION RESULT"
                  }
                  size="small"
                  sx={{
                    bgcolor: "#fff7ed",
                    color: "#92400e",
                    fontWeight: 700,
                    fontSize: "11px",
                    height: 26,
                    borderRadius: "8px",
                    flexShrink: 0,
                    ml: 2,
                  }}
                />
              )}
            </Box>

            {loading && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  color: "#94a3b8",
                  py: 2,
                }}
              >
                <CircularProgress size={16} />
                <Typography variant="body2">
                  Loading prediction data…
                </Typography>
              </Box>
            )}

            {/* ── Image ── */}
            {!loading &&
              modality === "Image" &&
              (available && topPrediction ? (
                <Box
                  sx={{
                    display: "flex",
                    gap: "1.25rem",
                    alignItems: "flex-start",
                  }}
                >
                  {originalImageUrl && <OriginalImage url={originalImageUrl} />}
                  <Box sx={{ flex: 1 }}>
                    <Chip
                      label="TOP PREDICTION"
                      size="small"
                      sx={{
                        bgcolor: "#eff6ff",
                        color: "#1d4ed8",
                        fontWeight: 700,
                        fontSize: "10px",
                        height: 22,
                        borderRadius: "6px",
                        mb: "10px",
                      }}
                    />
                    <Typography
                      sx={{
                        fontSize: "40px",
                        fontWeight: 800,
                        color: "#0f172a",
                        lineHeight: 1.1,
                        letterSpacing: "-0.02em",
                        mb: "10px",
                        textTransform: "capitalize",
                      }}
                    >
                      {topClass}
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        mb: "12px",
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: "22px",
                          fontWeight: 700,
                          color: "#2563eb",
                          fontFamily: "monospace",
                        }}
                      >
                        {topConf !== null
                          ? `${(topConf * 100).toFixed(2)}%`
                          : "—"}
                      </Typography>
                      <Typography sx={{ fontSize: "13px", color: "#64748b" }}>
                        The model's top choice with a clear margin over the
                        next-ranked classes.
                      </Typography>
                    </Box>
                    {ReliabilityNote}
                  </Box>
                </Box>
              ) : (
                !loading && (
                  <Box
                    sx={{
                      display: "flex",
                      gap: "1.25rem",
                      alignItems: "flex-start",
                    }}
                  >
                    {originalImageUrl && (
                      <OriginalImage url={originalImageUrl} />
                    )}
                    <Box sx={{ flex: 1 }}>
                      <Typography
                        sx={{
                          fontSize: "14px",
                          color: "#475569",
                          lineHeight: 1.7,
                        }}
                      >
                        Prediction data is not yet available. Open a method tab
                        to explore the explanation outputs.
                      </Typography>
                    </Box>
                  </Box>
                )
              ))}

            {/* ── Tabular ── */}
            {!loading &&
              modality === "Tabular" &&
              (available ? (
                <Box>
                  <Chip
                    label={isRegression ? "PREDICTED VALUE" : "TOP PREDICTION"}
                    size="small"
                    sx={{
                      bgcolor: "#eff6ff",
                      color: "#1d4ed8",
                      fontWeight: 700,
                      fontSize: "10px",
                      height: 22,
                      borderRadius: "6px",
                      mb: "10px",
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: "48px",
                      fontWeight: 800,
                      color: "#0f172a",
                      lineHeight: 1.05,
                      letterSpacing: "-0.02em",
                      mb: "12px",
                      fontFamily: isRegression ? "monospace" : "inherit",
                      textTransform: "capitalize",
                    }}
                  >
                    {isRegression
                      ? (prediction?.predicted_value ?? "—")
                      : (prediction?.predicted_label ?? topClass)}
                  </Typography>
                  {ReliabilityNote}
                </Box>
              ) : (
                <Typography
                  sx={{ fontSize: "14px", color: "#475569", lineHeight: 1.7 }}
                >
                  Prediction data is not yet available. Open a method tab to
                  explore the explanation outputs.
                </Typography>
              ))}

            {/* ── TimeSeries ── */}
            {!loading && modality === "TimeSeries" && (
              <Box>
                <Chip
                  label="TIME SERIES REGRESSION"
                  size="small"
                  sx={{
                    bgcolor: "#f0fdf4",
                    color: "#166634",
                    fontWeight: 700,
                    fontSize: "10px",
                    height: 22,
                    borderRadius: "6px",
                    mb: "10px",
                  }}
                />
                <Typography
                  sx={{ fontSize: "14px", color: "#475569", lineHeight: 1.7 }}
                >
                  This is a time series regression explanation. SHAP values show
                  which time steps and features contributed most to each
                  predicted value. Open the SHAP tab to explore the waterfall,
                  summary, and importance charts.
                </Typography>
              </Box>
            )}

            {/* ── Text ── */}
            {!loading && modality === "Text" && (
              <Box>
                {available && predictedLabel && (
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      mb: "12px",
                    }}
                  >
                    <Chip
                      label="PREDICTED"
                      size="small"
                      sx={{
                        bgcolor: "#eff6ff",
                        color: "#1d4ed8",
                        fontWeight: 700,
                        fontSize: "10px",
                        height: 22,
                        borderRadius: "6px",
                      }}
                    />
                    <Typography
                      sx={{
                        fontSize: "22px",
                        fontWeight: 700,
                        color: "#0f172a",
                      }}
                    >
                      {predictedLabel}
                    </Typography>
                    {predictedProb > 0 && (
                      <Typography
                        sx={{
                          fontSize: "18px",
                          fontWeight: 600,
                          color: "#2563eb",
                          fontFamily: "monospace",
                        }}
                      >
                        {(predictedProb * 100).toFixed(1)}%
                      </Typography>
                    )}
                  </Box>
                )}

                {/* Input prompt */}
                {available && inputPrompt && (
                  <Box
                    sx={{
                      p: "10px 14px",
                      bgcolor: "#fafafa",
                      borderRadius: "8px",
                      border: "1px solid #f1f5f9",
                      mb: "10px",
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: "11px",
                        color: "#94a3b8",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                        mb: "4px",
                      }}
                    >
                      Input prompt
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: "13px",
                        color: "#334155",
                        lineHeight: 1.7,
                        fontStyle: "italic",
                      }}
                    >
                      {inputPrompt.length > 300
                        ? inputPrompt.slice(0, 300) + "…"
                        : inputPrompt}
                    </Typography>
                  </Box>
                )}

                {/* Generated text */}
                {available && generatedText && (
                  <Box
                    sx={{
                      p: "10px 14px",
                      bgcolor: "#f0fdf4",
                      borderRadius: "8px",
                      border: "1px solid #bbf7d0",
                      mb: "10px",
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: "11px",
                        color: "#16a34a",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                        mb: "4px",
                      }}
                    >
                      Generated text
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: "13px",
                        color: "#166534",
                        lineHeight: 1.7,
                      }}
                    >
                      {generatedText.length > 200
                        ? generatedText.slice(0, 200) + "…"
                        : generatedText}
                    </Typography>
                  </Box>
                )}

                {!available && !loading && (
                  <Typography
                    sx={{ fontSize: "14px", color: "#475569", lineHeight: 1.7 }}
                  >
                    Expand a method tab below to see the full explanation.
                  </Typography>
                )}
              </Box>
            )}
          </CardBody>
        </Card>

        {MethodCards}

        {/* Feature values — tabular only */}
        {modality === "Tabular" &&
          available &&
          Object.keys(instance).length > 0 && (
            <Card>
              <CardBody sx={{ pb: 0 }}>
                <Typography
                  sx={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "#0f172a",
                    mb: "4px",
                  }}
                >
                  Feature values
                </Typography>
                <Typography
                  sx={{ fontSize: "13px", color: "#64748b", mb: "1.25rem" }}
                >
                  The information provided to the model for this prediction.
                </Typography>
              </CardBody>
              <Box sx={{ px: "1.75rem", pb: "1.5rem" }}>
                <FeatureTable instance={instance} />
              </Box>
            </Card>
          )}
      </Stack>

      {/* ══ RIGHT COLUMN ══ */}
      <Stack spacing="16px">
        {/* Image — confidence scores */}
        {modality === "Image" && available && predictions.length > 0 && (
          <Card>
            <CardBody>
              <Typography
                sx={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#0f172a",
                  mb: "4px",
                }}
              >
                Confidence scores
              </Typography>
              <Typography
                sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
              >
                Ranked from most likely to least likely.
              </Typography>
              {predictions.map((pred: any, i: number) => (
                <ConfidenceBar
                  key={i}
                  label={pred.class}
                  value={pred.confidence}
                  isTop={i === 0}
                />
              ))}
            </CardBody>
          </Card>
        )}

        {/* Tabular — instance info */}
        {modality === "Tabular" && available && (
          <Card>
            <CardBody>
              <Typography
                sx={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#0f172a",
                  mb: "4px",
                }}
              >
                Instance information
              </Typography>
              <Typography
                sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
              >
                Metadata for the explained row.
              </Typography>
              <InstanceRow
                label="Row explained"
                value={prediction?.explained_row ?? "—"}
              />
              <InstanceRow
                label="Dataset rows"
                value={prediction?.total_rows ?? "—"}
              />
              <InstanceRow
                label="Model"
                value={genericJson?.model?.class ?? "—"}
              />
              <InstanceRow
                label="Task type"
                value={genericJson?.model?.task_type ?? taskType}
              />
            </CardBody>
          </Card>
        )}

        {/* Tabular — class probabilities */}
        {modality === "Tabular" &&
          available &&
          !isRegression &&
          prediction?.probabilities && (
            <Card>
              <CardBody>
                <Typography
                  sx={{
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                    mb: "4px",
                  }}
                >
                  Class probabilities
                </Typography>
                <Typography
                  sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
                >
                  Confidence per class.
                </Typography>
                {Object.entries(prediction.probabilities).map(
                  ([cls, prob]: [string, any], i: number) => (
                    <ConfidenceBar
                      key={i}
                      label={cls}
                      value={prob as number}
                      isTop={i === (prediction.predicted_value ?? 0)}
                    />
                  ),
                )}
              </CardBody>
            </Card>
          )}

        {/* TimeSeries — model info */}
        {modality === "TimeSeries" && (
          <Card>
            <CardBody>
              <Typography
                sx={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#0f172a",
                  mb: "4px",
                }}
              >
                Model info
              </Typography>
              <Typography
                sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
              >
                Details about this explanation.
              </Typography>
              <InstanceRow label="Modality" value="Time Series" />
              <InstanceRow label="Task type" value={taskType} />
              <InstanceRow
                label="Focus"
                value={explanation?.xai_config?.parameters?.focus?.type ?? "—"}
              />
              <InstanceRow
                label="Model"
                value={friendlyFileName(
                  explanation?.resources?.model?.key ?? "",
                )}
              />
              <InstanceRow
                label="Dataset"
                value={friendlyFileName(
                  explanation?.resources?.dataset?.key ?? "",
                )}
              />
            </CardBody>
          </Card>
        )}

        {/* Text — concept scores */}
        {modality === "Text" && available && sortedConcepts.length > 0 && (
          <Card>
            <CardBody>
              <Typography
                sx={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#0f172a",
                  mb: "4px",
                }}
              >
                Concept scores
              </Typography>
              <Typography
                sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
              >
                Ranked by attribution strength.
              </Typography>
              {sortedConcepts.slice(0, 8).map(([concept, score], i) => (
                <ConfidenceBar
                  key={concept}
                  label={concept}
                  value={score}
                  isTop={i === 0}
                />
              ))}
            </CardBody>
          </Card>
        )}

        {/* Text — predictions for classify */}
        {modality === "Text" &&
          available &&
          textPredictions.length > 0 &&
          sortedConcepts.length === 0 && (
            <Card>
              <CardBody>
                <Typography
                  sx={{
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                    mb: "4px",
                  }}
                >
                  Predictions
                </Typography>
                <Typography
                  sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
                >
                  Confidence per label.
                </Typography>
                {textPredictions
                  .slice()
                  .sort((a: any, b: any) => b.probability - a.probability)
                  .map((pred: any, i: number) => (
                    <ConfidenceBar
                      key={pred.label}
                      label={pred.label}
                      value={pred.probability}
                      isTop={i === 0}
                    />
                  ))}
              </CardBody>
            </Card>
          )}

        {/* Text — ontology info */}
        {modality === "Text" && available && genericJson?.ontology && (
          <Card>
            <CardBody>
              <Typography
                sx={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#0f172a",
                  mb: "4px",
                }}
              >
                Ontology
              </Typography>
              <Typography
                sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
              >
                Concepts used for attribution.
              </Typography>
              <InstanceRow
                label="Source"
                value={genericJson.ontology.source ?? "—"}
              />
              <InstanceRow
                label="Concepts"
                value={`${genericJson.ontology.concepts?.length ?? 0} total`}
              />
              {genericJson.ontology.concepts?.length > 0 && (
                <Box
                  sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "5px",
                    mt: "8px",
                  }}
                >
                  {genericJson.ontology.concepts.map((c: string) => (
                    <Chip
                      key={c}
                      label={c}
                      size="small"
                      sx={{
                        height: 20,
                        fontSize: "11px",
                        bgcolor: "#f0fdf4",
                        color: "#166534",
                        borderRadius: "5px",
                      }}
                    />
                  ))}
                </Box>
              )}
            </CardBody>
          </Card>
        )}

        {/* Fallback right column */}
        {(modality === "Image" || modality === "Tabular") &&
          !available &&
          !loading && (
            <Card>
              <CardBody>
                <Typography
                  sx={{
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                    mb: "4px",
                  }}
                >
                  Explanation info
                </Typography>
                <Typography
                  sx={{ fontSize: "12px", color: "#64748b", mb: "1.25rem" }}
                >
                  Details about this analysis.
                </Typography>
                <InstanceRow label="Modality" value={modality} />
                <InstanceRow label="Task type" value={taskType} />
                <InstanceRow
                  label="Methods"
                  value={methods.join(", ") || "—"}
                />
                <InstanceRow
                  label="Status"
                  value={explanation?.execution?.status ?? "—"}
                />
              </CardBody>
            </Card>
          )}
      </Stack>
    </Box>
  );
};

export default XAIOverview;
