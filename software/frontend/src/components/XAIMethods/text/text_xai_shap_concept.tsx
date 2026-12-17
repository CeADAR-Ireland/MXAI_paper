import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Paper,
  Chip,
  Stack,
  CircularProgress,
  IconButton,
  Tabs,
  Tab,
  LinearProgress,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import { styled } from "@mui/material/styles";
import { toast } from "react-toastify";

// ─── Styled ───────────────────────────────────────────────────────────────────

const Section = styled(Box)(() => ({
  padding: "2rem 2.5rem",
  borderBottom: "1px solid #f1f5f9",
  backgroundColor: "#ffffff",
  "&:last-child": { borderBottom: "none" },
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
  border: "1px solid #30363d",
  padding: "1.25rem",
  borderRadius: "10px",
  fontFamily: "'Fira Code', 'SF Mono', Monaco, monospace",
  fontSize: "0.78rem",
  lineHeight: 1.6,
  overflow: "auto",
  maxHeight: "420px",
  color: "#e6edf3",
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

const cleanUrl = (url: string): string => {
  if (!url) return url;
  if (url.includes("/v0/upload/file/")) return url;
  const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4001/api";
  const patterns = ["/xai-data/", "/uploads/"];
  for (const pattern of patterns) {
    if (url.includes(pattern)) {
      const filePath = url.split(pattern)[1]?.split("?")[0];
      if (filePath) return `${apiBase}/v0/upload/file/${filePath}`;
    }
  }
  return url;
};

const conceptFromHtmlFile = (fn: string) =>
  fn.match(/shap_text_plot_(.+)\.html$/)?.[1] ?? fn;
const conceptFromBarFile = (fn: string) =>
  fn.match(/shap_text_bar_(.+)\.png$/)?.[1] ?? fn;

// ─── Props ────────────────────────────────────────────────────────────────────

interface ShapTextConceptExplanationProps {
  explanation?: any;
  section?: "visual" | "technical";
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const ShapHtmlPlot: React.FC<{ url: string; concept: string }> = ({
  url,
  concept,
}) => {
  const [loading, setLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  return (
    <Box sx={{ position: "relative" }}>
      {loading && (
        <Box
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            display: "flex",
            alignItems: "center",
            gap: 1,
            p: 1.5,
            bgcolor: "#f8fafc",
            borderRadius: "8px 8px 0 0",
            zIndex: 1,
          }}
        >
          <CircularProgress size={12} />
          <Typography variant="caption" color="text.secondary">
            Loading {concept} plot…
          </Typography>
        </Box>
      )}
      <Box
        sx={{
          position: "relative",
          border: "1px solid #e2e8f0",
          borderRadius: "10px",
          overflow: "hidden",
        }}
      >
        <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 2 }}>
          <IconButton
            size="small"
            onClick={() => setFullscreen(true)}
            sx={{ bgcolor: "rgba(255,255,255,0.9)" }}
          >
            <FullscreenIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Box>
        <iframe
          src={url}
          onLoad={() => setLoading(false)}
          style={{
            width: "100%",
            height: "220px",
            border: "none",
            display: "block",
            backgroundColor: "#fff",
          }}
          title={`SHAP plot — ${concept}`}
          sandbox="allow-scripts allow-same-origin"
        />
      </Box>
      {fullscreen && (
        <Box
          onClick={() => setFullscreen(false)}
          sx={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            bgcolor: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "zoom-out",
          }}
        >
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              width: "90vw",
              height: "85vh",
              bgcolor: "#fff",
              borderRadius: "12px",
              overflow: "hidden",
            }}
          >
            <iframe
              src={url}
              style={{ width: "100%", height: "100%", border: "none" }}
              title={`SHAP fullscreen — ${concept}`}
              sandbox="allow-scripts allow-same-origin"
            />
          </Box>
        </Box>
      )}
    </Box>
  );
};

const ConceptScoreBar: React.FC<{
  concept: string;
  score: number;
  maxScore: number;
  rank: number;
}> = ({ concept, score, maxScore, rank }) => {
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  const isTop = rank === 0;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: isTop ? 700 : 500,
            fontSize: "0.8rem",
            color: "#0f172a",
          }}
        >
          {concept}
          {isTop && (
            <Chip
              label="TOP"
              size="small"
              sx={{
                ml: 1,
                height: 16,
                fontSize: "0.6rem",
                bgcolor: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: 800,
                borderRadius: "4px",
              }}
            />
          )}
        </Typography>
        <Typography
          variant="caption"
          sx={{
            fontFamily: "monospace",
            color: isTop ? "#1d4ed8" : "#64748b",
            fontWeight: 600,
          }}
        >
          {(score * 100).toFixed(2)}%
        </Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{
          height: 6,
          borderRadius: 3,
          bgcolor: "#f1f5f9",
          "& .MuiLinearProgress-bar": {
            borderRadius: 3,
            bgcolor: isTop ? "#3b82f6" : "#94a3b8",
          },
        }}
      />
    </Box>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const ShapTextConceptExplanation: React.FC<ShapTextConceptExplanationProps> = ({
  explanation,
  section,
}) => {
  const [genericJson, setGenericJson] = useState<any>(null);
  const [jsonLoading, setJsonLoading] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [selectedConcept, setSelectedConcept] = useState<string>("");

  const result: any[] = explanation?.resources?.result ?? [];

  const genericUrl = cleanUrl(
    result.find((f: any) => f.file_name === "generic.json")?.url ?? "",
  );
  const heatmapUrl = cleanUrl(
    result.find((f: any) => f.file_name === "shap_text_heatmap.png")?.url ?? "",
  );

  const htmlPlots = result
    .filter(
      (f: any) =>
        f.file_name?.startsWith("shap_text_plot_") &&
        f.file_name?.endsWith(".html"),
    )
    .map((f: any) => ({
      concept: conceptFromHtmlFile(f.file_name),
      url: cleanUrl(f.url),
    }))
    .sort((a: any, b: any) => a.concept.localeCompare(b.concept));

  const barCharts = result
    .filter(
      (f: any) =>
        f.file_name?.startsWith("shap_text_bar_") &&
        f.file_name?.endsWith(".png"),
    )
    .map((f: any) => ({
      concept: conceptFromBarFile(f.file_name),
      url: cleanUrl(f.url),
    }))
    .sort((a: any, b: any) => a.concept.localeCompare(b.concept));

  const activePlotConcept = selectedConcept || htmlPlots[0]?.concept || "";
  const activePlot = htmlPlots.find(
    (p: any) => p.concept === activePlotConcept,
  );
  const activeBarUrl = cleanUrl(
    barCharts.find((b: any) => b.concept === activePlotConcept)?.url ?? "",
  );

  useEffect(() => {
    if (!genericUrl) return;
    setJsonLoading(true);
    setJsonError(null);
    fetch(genericUrl, { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setGenericJson(d))
      .catch((e) => setJsonError(e.message))
      .finally(() => setJsonLoading(false));
  }, [genericUrl]);

  const conceptScores: Record<string, number> =
    genericJson?.concept_scores ?? {};
  const inputText: string = genericJson?.input_prompt ?? "";
  const generatedText: string = genericJson?.generated_text ?? "";
  const tokens: string[] = genericJson?.tokens ?? [];
  const ontologySource: string = genericJson?.ontology?.source ?? "—";
  const ontologyConcepts: string[] = genericJson?.ontology?.concepts ?? [];
  const topTokensPerConcept: Record<string, { token: string; shap: number }[]> =
    genericJson?.top_tokens_per_concept ?? {};

  const sortedScores = Object.entries(conceptScores).sort(
    ([, a], [, b]) => b - a,
  );
  const maxScore = sortedScores[0]?.[1] ?? 1;

  const handleCopyJson = () => {
    navigator.clipboard
      .writeText(JSON.stringify(genericJson, null, 2))
      .then(() => toast.success("JSON copied!"))
      .catch(() => toast.error("Copy failed"));
  };

  if (!explanation)
    return (
      <Box p={4}>
        <Typography color="error">No explanation data available.</Typography>
      </Box>
    );

  // ─── Visual ───────────────────────────────────────────────────────────────
  const renderVisual = () => (
    <Box>
      {/* Input Prompt */}
      {inputText && (
        <Section>
          <Label>Input Prompt</Label>
          <Box
            sx={{
              p: 2,
              bgcolor: "#fafafa",
              borderRadius: "10px",
              border: "1px solid #e2e8f0",
              fontStyle: "italic",
            }}
          >
            <Typography
              variant="body2"
              sx={{ color: "#334155", lineHeight: 1.8 }}
            >
              {inputText}
            </Typography>
          </Box>
          {tokens.length > 0 && (
            <Box sx={{ mt: 1.5, display: "flex", flexWrap: "wrap", gap: 0.5 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mr: 1, alignSelf: "center" }}
              >
                Prompt tokens ({tokens.length}):
              </Typography>
              {tokens.slice(0, 30).map((t, i) => (
                <Chip
                  key={i}
                  label={t}
                  size="small"
                  sx={{
                    height: 18,
                    fontSize: "0.65rem",
                    bgcolor: "#f1f5f9",
                    color: "#475569",
                    borderRadius: "4px",
                  }}
                />
              ))}
              {tokens.length > 30 && (
                <Typography variant="caption" color="text.secondary">
                  +{tokens.length - 30} more
                </Typography>
              )}
            </Box>
          )}
        </Section>
      )}

      {/* Generated Text */}
      {generatedText && (
        <Section>
          <Label>Generated Text</Label>
          <Box
            sx={{
              p: 2,
              bgcolor: "#f0fdf4",
              borderRadius: "10px",
              border: "1px solid #bbf7d0",
            }}
          >
            <Typography
              variant="body2"
              sx={{ color: "#166534", lineHeight: 1.8 }}
            >
              {generatedText}
            </Typography>
          </Box>
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            mt={0.75}
          >
            Expert AI extracted concepts from this generated text. SHAP explains
            which prompt tokens drove this output.
          </Typography>
        </Section>
      )}

      {/* Concept Scores */}
      <Section>
        <Label>Concept Attribution Scores</Label>
        {jsonLoading ? (
          <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              Loading scores…
            </Typography>
          </Box>
        ) : sortedScores.length > 0 ? (
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            {sortedScores.map(([concept, score], idx) => (
              <ConceptScoreBar
                key={concept}
                concept={concept}
                score={score}
                maxScore={maxScore}
                rank={idx}
              />
            ))}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No concept scores available.
          </Typography>
        )}
      </Section>

      {/* SHAP plots per concept */}
      {htmlPlots.length > 0 && (
        <Section>
          <Label>SHAP Token Attribution — Per Concept</Label>
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            mb={2}
          >
            Red tokens push toward the concept. Blue tokens push away. Hover for
            values.
          </Typography>
          <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}>
            <Tabs
              value={activePlotConcept}
              onChange={(_, v) => setSelectedConcept(v)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                "& .MuiTab-root": {
                  fontSize: "0.75rem",
                  minWidth: 80,
                  textTransform: "none",
                  fontWeight: 600,
                },
                "& .Mui-selected": { color: "#1d4ed8" },
                "& .MuiTabs-indicator": { bgcolor: "#1d4ed8" },
              }}
            >
              {htmlPlots.map(({ concept }: any) => (
                <Tab
                  key={concept}
                  value={concept}
                  label={
                    <Box
                      sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                    >
                      {concept}
                      {sortedScores[0]?.[0] === concept && (
                        <Box
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            bgcolor: "#3b82f6",
                          }}
                        />
                      )}
                    </Box>
                  }
                />
              ))}
            </Tabs>
          </Box>
          {activePlot && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "3fr 1fr",
                gap: 2,
                alignItems: "stretch",
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  mb={1}
                >
                  Token attribution plot — {activePlotConcept}
                </Typography>
                <ShapHtmlPlot
                  url={activePlot.url}
                  concept={activePlot.concept}
                />
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column" }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  mb={1}
                >
                  Top tokens — {activePlotConcept}
                </Typography>
                {activeBarUrl ? (
                  <Box
                    sx={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      overflow: "hidden",
                      bgcolor: "#fafafa",
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <img
                      src={activeBarUrl}
                      crossOrigin="anonymous"
                      alt={`Bar chart — ${activePlotConcept}`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        display: "block",
                      }}
                    />
                  </Box>
                ) : (
                  <Box
                    sx={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      bgcolor: "#f8fafc",
                      borderRadius: "10px",
                      border: "2px dashed #e2e8f0",
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      No bar chart available
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>
          )}
          {topTokensPerConcept[activePlotConcept]?.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1}
              >
                Top tokens for <strong>{activePlotConcept}</strong>
              </Typography>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                {topTokensPerConcept[activePlotConcept].map(
                  ({ token, shap }, i) => (
                    <Box
                      key={i}
                      sx={{
                        px: 1.25,
                        py: 0.4,
                        borderRadius: "6px",
                        bgcolor: shap > 0 ? "#eff6ff" : "#fff7ed",
                        border: `1px solid ${shap > 0 ? "#bfdbfe" : "#fed7aa"}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 0.75,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          fontFamily: "monospace",
                          fontWeight: 600,
                          color: shap > 0 ? "#1d4ed8" : "#ea580c",
                        }}
                      >
                        {token}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ fontSize: "0.65rem", color: "#94a3b8" }}
                      >
                        {shap > 0 ? "+" : ""}
                        {shap.toExponential(2)}
                      </Typography>
                    </Box>
                  ),
                )}
              </Box>
            </Box>
          )}

          {/* Heatmap */}
          {heatmapUrl && (
            <Section>
              <Label>SHAP Concept Attribution Heatmap</Label>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1.5}
              >
                All tokens × all concepts. Red = positive attribution, Blue =
                negative.
              </Typography>
              <Box
                sx={{
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  overflow: "hidden",
                  bgcolor: "#fff",
                }}
              >
                <img
                  src={heatmapUrl}
                  crossOrigin="anonymous"
                  alt="SHAP concept attribution heatmap"
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              </Box>
            </Section>
          )}
        </Section>
      )}
    </Box>
  );

  // ─── Technical ────────────────────────────────────────────────────────────
  const renderTechnical = () => (
    <Box>
      {/* Metadata */}
      <Section>
        <Label>Explanation Metadata</Label>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          <Chip
            label="SHAP Concept"
            size="small"
            sx={{
              bgcolor: "#eff6ff",
              color: "#1d4ed8",
              fontWeight: 700,
              fontSize: "0.7rem",
              height: 22,
              borderRadius: "6px",
            }}
          />
          <Chip
            label="Text"
            size="small"
            sx={{
              bgcolor: "#f0fdf4",
              color: "#16a34a",
              fontWeight: 700,
              fontSize: "0.7rem",
              height: 22,
              borderRadius: "6px",
            }}
          />
          {ontologySource !== "—" && (
            <Chip
              label={ontologySource}
              size="small"
              sx={{
                bgcolor: "#fefce8",
                color: "#a16207",
                fontSize: "0.7rem",
                height: 22,
                borderRadius: "6px",
              }}
            />
          )}
          <Chip
            label={`${ontologyConcepts.length} concepts`}
            size="small"
            sx={{
              bgcolor: "#f8fafc",
              color: "#475569",
              fontSize: "0.7rem",
              height: 22,
              borderRadius: "6px",
            }}
          />
        </Stack>
      </Section>

      {/* Generic JSON */}
      <Section>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            mb: 1.5,
          }}
        >
          <Label sx={{ mb: 0 }}>Generic Explanation JSON</Label>
          {genericJson && (
            <IconButton
              size="small"
              onClick={handleCopyJson}
              sx={{ color: "#94a3b8" }}
            >
              <ContentCopyIcon sx={{ fontSize: 16 }} />
            </IconButton>
          )}
        </Box>
        {jsonLoading ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              py: 4,
              color: "#94a3b8",
            }}
          >
            <CircularProgress size={18} />
            <Typography variant="body2">Fetching generic.json…</Typography>
          </Box>
        ) : jsonError ? (
          <Box
            sx={{
              p: 2,
              borderRadius: "8px",
              bgcolor: "#fef2f2",
              border: "1px solid #fecaca",
            }}
          >
            <Typography variant="body2" color="error">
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
                  shap_values: "[omitted]",
                  tokens: genericJson.tokens?.length
                    ? `[${genericJson.tokens.length} tokens]`
                    : [],
                },
                null,
                2,
              )}
            </Box>
          </JSONDisplay>
        ) : (
          <Box
            sx={{
              height: 160,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: "#f8fafc",
              borderRadius: "10px",
              border: "2px dashed #e2e8f0",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              No generic.json found
            </Typography>
          </Box>
        )}
      </Section>
    </Box>
  );

  // ─── Render ───────────────────────────────────────────────────────────────
  if (section === "visual") return <>{renderVisual()}</>;
  if (section === "technical") return <>{renderTechnical()}</>;
  return (
    <Box>
      {renderVisual()}
      {renderTechnical()}
    </Box>
  );
};

export default ShapTextConceptExplanation;
