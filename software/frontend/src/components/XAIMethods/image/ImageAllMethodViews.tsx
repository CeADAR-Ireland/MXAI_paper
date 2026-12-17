import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Paper,
  IconButton,
  Chip,
  Stack,
  CircularProgress,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { styled } from "@mui/material/styles";
import { toast } from "react-toastify";
import ExplanationLegend from "../MethodsLegends";

// ─── Types ────────────────────────────────────────────────────────────────────

type ImageXAIMethod = "shap" | "lime" | "gradcam";

interface AllMethodsViewsProps {
  explanation?: any;
  method: ImageXAIMethod;
  section?: "visual" | "technical";
}

// ─── Method config ────────────────────────────────────────────────────────────

const METHOD_CONFIG: Record<
  ImageXAIMethod,
  { resultKey: string; imageNames: string[]; visualLabel: string }
> = {
  shap: {
    resultKey: "shap",
    imageNames: ["shap_explanation"],
    visualLabel: "SHAP Visualisation",
  },
  lime: {
    resultKey: "lime",
    imageNames: ["lime_explanation", "lime_overlay"],
    visualLabel: "LIME Visualisation",
  },
  gradcam: {
    resultKey: "gradcam",
    imageNames: ["gradcam_explanation"],
    visualLabel: "Grad-CAM Heatmap Visualisation",
  },
};

// ─── Legend config ────────────────────────────────────────────────────────────

type LegendItem =
  | { type: "scale"; gradient: string; left: string; right: string }
  | { type: "swatches"; items: { color: string; label: string }[] };

const LEGEND_CONFIG: Record<ImageXAIMethod, LegendItem> = {
  gradcam: {
    type: "scale",
    gradient: "linear-gradient(90deg, #1e3a8a, #15803d, #d97706, #dc2626)",
    left: "Low activation",
    right: "High activation",
  },
  lime: {
    type: "swatches",
    items: [
      {
        color: "rgba(34,197,94,0.55)",
        label: "Positive — supports prediction",
      },
      { color: "rgba(107,114,128,0.2)", label: "Neutral — minimal influence" },
    ],
  },
  shap: {
    type: "scale",
    gradient:
      "linear-gradient(90deg, #1e40af, #93c5fd, #f0f4f8, #fca5a5, #dc2626)",
    left: "← Opposes class",
    right: "Supports class →",
  },
};

// ─── Styled ───────────────────────────────────────────────────────────────────

const Section = styled(Box)(() => ({
  padding: "1.5rem 1.75rem",
  backgroundColor: "#ffffff",
}));

const SectionDivider = styled(Box)(() => ({
  height: "1px",
  backgroundColor: "#f1f5f9",
}));

const Label = styled(Typography)(() => ({
  fontSize: "0.7rem",
  fontWeight: 700,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: "#94a3b8",
  marginBottom: "0.75rem",
}));

const JSONDisplay = styled(Paper)(() => ({
  backgroundColor: "#0d1117",
  border: "1px solid #21262d",
  padding: "1rem",
  borderRadius: "8px",
  fontFamily: "'Fira Code', 'SF Mono', Monaco, monospace",
  fontSize: "0.76rem",
  lineHeight: 1.7,
  overflow: "auto",
  maxHeight: "480px",
  color: "#e6edf3",
}));

const EmptyState = styled(Box)(() => ({
  height: 280,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#f8fafc",
  borderRadius: "8px",
  border: "1px dashed #e2e8f0",
}));

const LegendWrap = styled(Box)(() => ({
  marginTop: "14px",
  padding: "10px 14px",
  backgroundColor: "#f8fafc",
  borderRadius: "8px",
  border: "1px solid #f1f5f9",
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

const findByName = (result: any[], names: string[]): string | null => {
  for (const name of names) {
    const match = result.find((f: any) => f.url?.includes(name))?.url;
    if (match) return match;
  }
  return null;
};

const findByExtension = (result: any[], ext: string): string | null =>
  result.find((f: any) => f.extension === ext)?.url ?? null;

// ─── Component ────────────────────────────────────────────────────────────────

const AllMethodsViews: React.FC<AllMethodsViewsProps> = ({
  explanation,
  method,
  section,
}) => {
  const [genericJson, setGenericJson] = useState<any>(null);
  const [jsonLoading, setJsonLoading] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const config = METHOD_CONFIG[method];
  const result: any[] =
    explanation?.resources?.results?.[config.resultKey] ?? [];

  const imageUrl = cleanUrl(
    findByName(result, config.imageNames) ??
      findByExtension(result, "png") ??
      "",
  );
  const genericUrl = cleanUrl(findByName(result, ["generic.json"]) ?? "");

  useEffect(() => {
    if (!genericUrl) return;
    setJsonLoading(true);
    setJsonError(null);
    fetch(genericUrl, { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => setGenericJson(data))
      .catch((e) => setJsonError(e.message))
      .finally(() => setJsonLoading(false));
  }, [genericUrl]);

  const classificationType: string = genericJson?.classification_type ?? "—";
  const modelName: string = genericJson?.model_name ?? "—";

  const handleCopyJson = () => {
    navigator.clipboard
      .writeText(JSON.stringify(genericJson, null, 2))
      .then(() => toast.success("JSON copied to clipboard!"))
      .catch(() => toast.error("Failed to copy"));
  };

  if (!explanation) {
    return (
      <Box p={4}>
        <Typography color="error">No explanation data available.</Typography>
      </Box>
    );
  }

  // ─── Legend ───────────────────────────────────────────────────────────────

  const renderLegend = () => {
    const legend = LEGEND_CONFIG[method];
    const legendLabel =
      method === "shap"
        ? "SHAP scale"
        : method === "gradcam"
          ? "Activation scale"
          : "Segment influence";

    if (legend.type === "scale") {
      return (
        <LegendWrap>
          <Label sx={{ mb: "8px" }}>{legendLabel}</Label>
          <Box
            sx={{
              height: "10px",
              borderRadius: "5px",
              background: legend.gradient,
              mb: "6px",
            }}
          />
          <Box sx={{ display: "flex", justifyContent: "space-between" }}>
            <Typography
              sx={{ fontSize: "11px", color: "#64748b", fontWeight: 500 }}
            >
              {legend.left}
            </Typography>
            <Typography
              sx={{ fontSize: "11px", color: "#64748b", fontWeight: 500 }}
            >
              {legend.right}
            </Typography>
          </Box>
        </LegendWrap>
      );
    }

    return (
      <LegendWrap>
        <Label sx={{ mb: "8px" }}>{legendLabel}</Label>
        <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
          {legend.items.map((item) => (
            <Box
              key={item.label}
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
            >
              <Box
                sx={{
                  width: 24,
                  height: 13,
                  borderRadius: "3px",
                  background: item.color,
                  border: "1px solid rgba(0,0,0,0.07)",
                  flexShrink: 0,
                }}
              />
              <Typography sx={{ fontSize: "11px", color: "#64748b" }}>
                {item.label}
              </Typography>
            </Box>
          ))}
        </Box>
      </LegendWrap>
    );
  };

  // ─── Visual ───────────────────────────────────────────────────────────────

  const renderVisual = () => (
    <>
      <Section>
        <ExplanationLegend method={method} modality="image" showScale={false} />
      </Section>
      <SectionDivider />
      <Section>
        <Label>{config.visualLabel}</Label>
        {imageUrl && !imgError ? (
          <Box
            sx={{
              borderRadius: "8px",
              overflow: "hidden",
              border: "1px solid #f1f5f9",
              backgroundColor: "#fafafa",
              textAlign: "center",
            }}
          >
            <img
              src={imageUrl}
              alt={config.visualLabel}
              onError={() => setImgError(true)}
              style={{
                maxWidth: "100%",
                height: "auto",
                display: "block",
                margin: "0 auto",
              }}
            />
          </Box>
        ) : (
          <EmptyState>
            <Typography variant="body2" color="text.secondary">
              {imgError ? "Failed to load image" : "No visualisation available"}
            </Typography>
          </EmptyState>
        )}
        {renderLegend()}
      </Section>
    </>
  );

  // ─── Technical ────────────────────────────────────────────────────────────

  const renderTechnical = () => (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        backgroundColor: "#ffffff",
      }}
    >
      {/* Generic JSON */}
      <Section>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            mb: 1,
          }}
        >
          <Label sx={{ mb: 0 }}>Generic explanation JSON</Label>
          {genericJson && (
            <IconButton
              size="small"
              onClick={handleCopyJson}
              sx={{ color: "#94a3b8", "&:hover": { color: "#475569" } }}
            >
              <ContentCopyIcon sx={{ fontSize: 15 }} />
            </IconButton>
          )}
        </Box>

        {genericJson && (
          <Stack direction="row" spacing={0.75} sx={{ mb: 1.25 }}>
            <Chip
              label={classificationType}
              size="small"
              sx={{
                bgcolor: "#f0fdf4",
                color: "#16a34a",
                fontSize: "0.68rem",
                height: 19,
                borderRadius: "4px",
                fontWeight: 600,
              }}
            />
            <Chip
              label={modelName}
              size="small"
              sx={{
                bgcolor: "#f8fafc",
                color: "#475569",
                fontSize: "0.68rem",
                height: 19,
                borderRadius: "4px",
              }}
            />
          </Stack>
        )}

        {jsonLoading ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              py: 3,
              color: "#94a3b8",
            }}
          >
            <CircularProgress size={16} />
            <Typography variant="body2">Fetching generic.json…</Typography>
          </Box>
        ) : jsonError ? (
          <Box
            sx={{
              p: 1.5,
              borderRadius: "8px",
              bgcolor: "#fef2f2",
              border: "1px solid #fecaca",
            }}
          >
            <Typography
              variant="body2"
              color="error"
              sx={{ fontSize: "0.78rem" }}
            >
              Failed to load: {jsonError}
            </Typography>
          </Box>
        ) : genericJson ? (
          <JSONDisplay elevation={0}>
            <Box
              component="pre"
              sx={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {JSON.stringify(
                {
                  ...genericJson,
                  explanation: genericJson.explanation?.map((e: any) => ({
                    ...e,
                    image: e.image ? "[base64 omitted]" : null,
                  })),
                },
                null,
                2,
              )}
            </Box>
          </JSONDisplay>
        ) : (
          <EmptyState sx={{ height: 160 }}>
            <Typography variant="body2" color="text.secondary">
              No generic.json found
            </Typography>
          </EmptyState>
        )}
      </Section>
    </Box>
  );

  // ─── Render ───────────────────────────────────────────────────────────────

  if (section === "visual") return <>{renderVisual()}</>;
  if (section === "technical") return <>{renderTechnical()}</>;

  return (
    <>
      {renderVisual()}
      <SectionDivider />
      {renderTechnical()}
    </>
  );
};

export default AllMethodsViews;
