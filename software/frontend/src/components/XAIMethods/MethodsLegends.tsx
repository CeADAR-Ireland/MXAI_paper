import React from "react";
import { Box, Typography, Stack, SxProps, Theme } from "@mui/material";
import { styled } from "@mui/material/styles";

// ─── Types ────────────────────────────────────────────────────────────────────

export type XAIMethod = "shap" | "lime" | "gradcam";
export type XAIModality = "tabular" | "image" | "text" | "timeseries";
export type XAITaskType = "classification" | "regression";

export interface ExplanationLegendProps {
  method: XAIMethod;
  modality: XAIModality;
  taskType?: XAITaskType | string; // defaults to classification
  showDescription?: boolean; // hide if the parent already renders the method description
  sx?: SxProps<Theme>;
  showScale?: boolean;
}

interface LegendItem {
  color: string;
  label: string;
  text: string;
}

interface LegendContent {
  description: string;
  items: LegendItem[];
  scale?: { from: string; to: string; gradient: string }; // optional continuous scale (Grad-CAM)
}

// ─── Colours ──────────────────────────────────────────────────────────────────

export const LEGEND_COLORS = {
  positive: "#3b5bdb",
  negative: "#d63b2f",
  overall: "#43a047",
  high: "#e03131",
  low: "#1c7ed6",
};

// ─── Content resolver ─────────────────────────────────────────────────────────
// Returns null for unsupported combinations (e.g. Grad-CAM on tabular/text).

const getLegendContent = (
  method: XAIMethod,
  modality: XAIModality,
  isRegression: boolean,
): LegendContent | null => {
  const target = isRegression
    ? "predicted value"
    : "predicted class probability";
  const outcome = isRegression ? "predicted value" : "predicted class";
  const output = isRegression ? "regression" : "classification";

  const unit: Record<XAIModality, { singular: string; plural: string }> = {
    tabular: { singular: "feature", plural: "features" },
    image: { singular: "region", plural: "image regions" },
    text: { singular: "word", plural: "words" },
    timeseries: {
      singular: "feature at each time step",
      plural: "time-step features",
    },
  };
  const u = unit[modality];

  const subject: Record<XAIModality, string> = {
    tabular: "instance",
    image: "image",
    text: "text",
    timeseries: "time window",
  };

  // SHAP ─────────────────────────────────────────
  if (method === "shap") {
    return {
      description: `SHAP explains the prediction by showing how each ${u.singular} contributes to the final ${outcome}.`,
      items: [
        {
          color: LEGEND_COLORS.positive,
          label: "Positive contribution",
          text: `pushes the ${target} higher.`,
        },
        {
          color: LEGEND_COLORS.negative,
          label: "Negative contribution",
          text: `pushes the ${target} lower.`,
        },
        {
          color: LEGEND_COLORS.overall,
          label: "Overall contribution",
          text: `helps explain the final ${output} output.`,
        },
      ],
    };
  }

  // LIME ─────────────────────────────────────────
  if (method === "lime") {
    const localUnit = modality === "tabular" ? "feature conditions" : u.plural;
    return {
      description: `LIME explains the prediction by fitting a simple local model around this ${subject[modality]} and weighting the ${localUnit} that drive the ${outcome}.`,
      items: [
        {
          color: LEGEND_COLORS.positive,
          label: "Supporting",
          text: `${localUnit} that increase the ${target}.`,
        },
        {
          color: LEGEND_COLORS.negative,
          label: "Opposing",
          text: `${localUnit} that decrease the ${target}.`,
        },
        {
          color: LEGEND_COLORS.overall,
          label: "Overall contribution",
          text: `local approximation of the final ${output} output.`,
        },
      ],
    };
  }

  // Grad-CAM (image only) ────────────────────────
  if (method === "gradcam") {
    if (modality !== "image") return null;
    return {
      description: `Grad-CAM highlights the image regions the model focused on when making the ${outcome}.`,
      items: [
        {
          color: LEGEND_COLORS.high,
          label: "High attention",
          text: "regions that strongly influenced the prediction.",
        },
        {
          color: LEGEND_COLORS.low,
          label: "Low attention",
          text: "regions with little influence on the prediction.",
        },
        {
          color: LEGEND_COLORS.overall,
          label: "Overlay",
          text: "heatmap blended on the original image to show where the model looked.",
        },
      ],
      scale: {
        from: "Low",
        to: "High",
        gradient:
          "linear-gradient(90deg, #1c3fd6 0%, #1c7ed6 20%, #22c3c3 40%, #f5e642 60%, #f59f00 80%, #e03131 100%)",
      },
    };
  }

  return null;
};

// ─── Styled ───────────────────────────────────────────────────────────────────

const LegendBox = styled(Box)(() => ({
  padding: "1rem 1.25rem",
  borderRadius: "12px",
  backgroundColor: "#f8fafc",
  border: "1px solid #e2e8f0",
}));

const Dot = styled(Box)<{ dotColor: string }>(({ dotColor }) => ({
  width: 10,
  height: 10,
  borderRadius: "50%",
  backgroundColor: dotColor,
  flexShrink: 0,
}));

// ─── Component ────────────────────────────────────────────────────────────────

const ExplanationLegend: React.FC<ExplanationLegendProps> = ({
  method,
  modality,
  taskType = "classification",
  showDescription = true,
  showScale = true,
  sx,
}) => {
  const content = getLegendContent(method, modality, taskType === "regression");
  if (!content) return null;

  return (
    <Box sx={sx}>
      {showDescription && (
        <Typography variant="body1" sx={{ color: "#475569", mb: 2 }}>
          {content.description}
        </Typography>
      )}

      <LegendBox>
        <Stack spacing={1.25}>
          {content.items.map((item) => (
            <Box
              key={item.label}
              sx={{ display: "flex", alignItems: "center", gap: 1.25 }}
            >
              <Dot dotColor={item.color} />
              <Typography variant="body2" sx={{ color: "#334155" }}>
                {item.label} - {item.text}
              </Typography>
            </Box>
          ))}
        </Stack>

        {showScale && content.scale && (
          <Box sx={{ mt: 2, maxWidth: 320 }}>
            <Box
              sx={{
                height: 8,
                borderRadius: 4,
                background: content.scale.gradient,
              }}
            />
            <Box
              sx={{ display: "flex", justifyContent: "space-between", mt: 0.5 }}
            >
              <Typography variant="caption" color="text.secondary">
                {content.scale.from}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {content.scale.to}
              </Typography>
            </Box>
          </Box>
        )}
      </LegendBox>
    </Box>
  );
};

export default ExplanationLegend;
