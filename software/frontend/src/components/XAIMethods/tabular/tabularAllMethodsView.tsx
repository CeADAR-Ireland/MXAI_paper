import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Chip,
  Stack,
  CircularProgress,
  IconButton,
  Tabs,
  Tab,
  Tooltip,
  Paper,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import { styled } from "@mui/material/styles";
import { toast } from "react-toastify";
import ExplanationLegend from "../MethodsLegends";

// ─── Types ────────────────────────────────────────────────────────────────────

type TabularXAIMethod = "shap" | "lime";

interface TabularXAIExplanationProps {
  explanation?: any;
  method: TabularXAIMethod;
  section?: "visual" | "technical";
}

// ─── Method config ────────────────────────────────────────────────────────────
// Only the things that genuinely differ between SHAP and LIME.

const METHOD_CONFIG: Record<
  TabularXAIMethod,
  {
    resultKey: string;
    featureValueKey: string;
    chartNames: string[]; // URL substrings to find chart images
    comparisonChartName: string; // class comparison chart URL substring
    perClassChartPrefix: string; // prefix for per-class chart URL
    featureLabel: string; // label for the feature impact section
    chartLabels: string[]; // labels for the chart panels
  }
> = {
  shap: {
    resultKey: "shap",
    featureValueKey: "shap_value",
    chartNames: ["waterfall", "importance"],
    comparisonChartName: "class_comparison",
    perClassChartPrefix: "class_",
    featureLabel: "Top Feature Impacts",
    chartLabels: ["SHAP Waterfall", "Feature Importance"],
  },
  lime: {
    resultKey: "lime",
    featureValueKey: "mean_weight",
    chartNames: ["lime_bar"],
    comparisonChartName: "lime_class_comparison",
    perClassChartPrefix: "lime_class_",
    featureLabel: "LIME Bar Chart",
    chartLabels: ["LIME Bar Chart"],
  },
};

// ─── Styled ───────────────────────────────────────────────────────────────────

const Section = styled(Box)(() => ({
  padding: "1.5rem 1.75rem",
  borderBottom: "1px solid #f1f5f9",
  backgroundColor: "#ffffff",
  "&:last-child": { borderBottom: "none" },
}));

const Label = styled(Typography)(() => ({
  fontSize: "0.68rem",
  fontWeight: 700,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: "#94a3b8",
  marginBottom: "0.75rem",
}));

const MetaChip = styled(Chip)(() => ({
  fontSize: "0.7rem",
  height: 22,
  borderRadius: "6px",
  fontWeight: 600,
  fontFamily: "monospace",
}));

const JSONDisplay = styled(Paper)(() => ({
  backgroundColor: "#0d1117",
  border: "1px solid #21262d",
  padding: "1rem",
  borderRadius: "8px",
  fontFamily: "'Fira Code', 'SF Mono', Monaco, monospace",
  fontSize: "0.75rem",
  lineHeight: 1.7,
  overflow: "auto",
  maxHeight: "480px",
  color: "#e6edf3",
  "& pre": { margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-all" },
}));

const FeatureBar = styled(Box)<{ positive: boolean; width: number }>(
  ({ positive, width }) => ({
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    width: "100%", // ← added: force full width of parent column
    boxSizing: "border-box", // ← added: padding doesn't cause overflow
    padding: "0.45rem 0.75rem",
    borderRadius: "8px",
    backgroundColor: positive ? "#f0fdf4" : "#fff5f5",
    border: `1px solid ${positive ? "#bbf7d0" : "#fecaca"}`,
    marginBottom: "0.4rem",
    "& .bar-track": {
      width: 120,
      height: 6, // fixed width instead of flex: 1 — bar no longer competes with name for space
      flexShrink: 0,
      backgroundColor: positive ? "#dcfce7" : "#fee2e2",
      borderRadius: 3,
      overflow: "hidden",
      "& .bar-fill": {
        height: "100%",
        width: `${Math.min(width, 100)}%`,
        backgroundColor: positive ? "#22c55e" : "#ef4444",
        borderRadius: 3,
        transition: "width 0.6s ease",
      },
    },
  }),
);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const cleanUrl = (url: string): string => {
  if (!url) return url;
  console.log("url123", url);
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

const findUrl = (result: any[], substring: string): string =>
  cleanUrl(result.find((f: any) => f.url?.includes(substring))?.url ?? "");

// ─── Small shared components ──────────────────────────────────────────────────

const ImagePanel: React.FC<{ url: string; label: string }> = ({
  url,
  label,
}) => {
  const [err, setErr] = useState(false);
  if (!url || err) {
    return (
      <Box
        sx={{
          height: 220,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "#f8fafc",
          borderRadius: "8px",
          border: "1px dashed #e2e8f0",
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {err ? "Failed to load" : label}
        </Typography>
      </Box>
    );
  }
  return (
    <Box
      sx={{
        borderRadius: "8px",
        overflow: "hidden",
        border: "1px solid #f1f5f9",
        bgcolor: "#fafafa",
        textAlign: "center",
      }}
    >
      <img
        src={url}
        alt={label}
        onError={() => setErr(true)}
        style={{
          maxWidth: "100%",
          height: "auto",
          display: "block",
          margin: "0 auto",
        }}
      />
    </Box>
  );
};

const FeatureList: React.FC<{
  features: any[];
  valueKey: string;
  max: number;
}> = ({ features, valueKey, max }) => (
  <>
    {features.slice(0, 10).map((f: any, i: number) => {
      const val = f[valueKey] ?? 0;
      const positive = val >= 0;
      const pct = max > 0 ? (Math.abs(val) / max) * 100 : 0;
      return (
        <FeatureBar key={i} positive={positive} width={pct}>
          {positive ? (
            <TrendingUpIcon
              sx={{ fontSize: 14, color: "#16a34a", flexShrink: 0 }}
            />
          ) : (
            <TrendingDownIcon
              sx={{ fontSize: 14, color: "#dc2626", flexShrink: 0 }}
            />
          )}
          <Typography
            variant="caption"
            sx={{
              fontFamily: "monospace",
              color: "#1e293b",
              flex: 1, // now safe — bar-track has a fixed width, so this can freely take the rest
              minWidth: 0,
            }}
          >
            {f.feature ?? f.feature_condition}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              fontFamily: "monospace",
              fontWeight: 700,
              color: positive ? "#16a34a" : "#dc2626",
              flexShrink: 0,
            }}
          >
            {val > 0 ? "+" : ""}
            {val.toFixed(4)}
          </Typography>
          <Box className="bar-track">
            <Box className="bar-fill" />
          </Box>
        </FeatureBar>
      );
    })}
  </>
);

// ─── Row-level visual ─────────────────────────────────────────────────────────

const RowVisual: React.FC<{
  genericJson: any;
  result: any[];
  method: TabularXAIMethod;
}> = ({ genericJson, result, method }) => {
  const config = METHOD_CONFIG[method];
  const explanation = genericJson?.explanation ?? {};
  const allFeatures: any[] = explanation?.all_features ?? [];
  const maxShap = allFeatures.reduce(
    (m: number, f: any) =>
      Math.max(m, Math.abs(f[config.featureValueKey] ?? 0)),
    0,
  );

  const chartUrls = config.chartNames.map((name) => findUrl(result, name));

  // LIME-specific
  const positiveConditions: any[] = explanation?.top_positive_conditions ?? [];
  const negativeConditions: any[] = explanation?.top_negative_conditions ?? [];

  return (
    <>
      {/* <PredictionPanel genericJson={genericJson} /> */}

      {/* LIME summary + conditions */}
      {method === "lime" && explanation?.summary && (
        <Section>
          <Label>LIME Explanation Summary</Label>
          <Box
            sx={{
              p: 1.5,
              borderRadius: "8px",
              bgcolor: "#fffbeb",
              border: "1px solid #fde68a",
              mb: 2,
            }}
          >
            <Typography
              variant="body2"
              sx={{ color: "#92400e", lineHeight: 1.6 }}
            >
              {explanation.summary}
            </Typography>
          </Box>
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <Box>
              <Label>Supporting Conditions</Label>
              {positiveConditions.length > 0 ? (
                positiveConditions.map((c: any, i: number) => (
                  <Box
                    key={i}
                    sx={{
                      p: "0.4rem 0.75rem",
                      mb: 0.5,
                      borderRadius: "8px",
                      bgcolor: "#f0fdf4",
                      border: "1px solid #bbf7d0",
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                    }}
                  >
                    <TrendingUpIcon
                      sx={{ fontSize: 13, color: "#16a34a", flexShrink: 0 }}
                    />
                    <Typography
                      variant="caption"
                      sx={{
                        fontFamily: "monospace",
                        color: "#14532d",
                        fontSize: "0.72rem",
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {c.condition ?? c.feature_condition}
                    </Typography>
                    <MetaChip
                      label={`+${(c.weight ?? 0).toFixed(3)}`}
                      sx={{
                        bgcolor: "#dcfce7",
                        color: "#15803d",
                        ml: "auto",
                        flexShrink: 0,
                      }}
                    />
                  </Box>
                ))
              ) : (
                <Typography variant="caption" color="text.secondary">
                  None identified
                </Typography>
              )}
            </Box>
            <Box>
              <Label>Opposing Conditions</Label>
              {negativeConditions.length > 0 ? (
                negativeConditions.map((c: any, i: number) => (
                  <Box
                    key={i}
                    sx={{
                      p: "0.4rem 0.75rem",
                      mb: 0.5,
                      borderRadius: "8px",
                      bgcolor: "#fff5f5",
                      border: "1px solid #fecaca",
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                    }}
                  >
                    <TrendingDownIcon
                      sx={{ fontSize: 13, color: "#dc2626", flexShrink: 0 }}
                    />
                    <Typography
                      variant="caption"
                      sx={{
                        fontFamily: "monospace",
                        color: "#7f1d1d",
                        fontSize: "0.72rem",
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {c.condition ?? c.feature_condition}
                    </Typography>
                    <MetaChip
                      label={(c.weight ?? 0).toFixed(3)}
                      sx={{
                        bgcolor: "#fee2e2",
                        color: "#b91c1c",
                        ml: "auto",
                        flexShrink: 0,
                      }}
                    />
                  </Box>
                ))
              ) : (
                <Typography variant="caption" color="text.secondary">
                  None identified
                </Typography>
              )}
            </Box>
          </Box>
        </Section>
      )}

      {/* Charts */}
      <Section>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              md: `repeat(${chartUrls.length}, 1fr)`,
            },
            gap: 2,
          }}
        >
          {chartUrls.map((url, i) => (
            <Box key={i}>
              <Label>{config.chartLabels[i]}</Label>
              <ImagePanel
                url={url}
                label={`${config.chartLabels[i]} not available`}
              />
            </Box>
          ))}
        </Box>
      </Section>

      {/* Feature impacts (SHAP only) */}
      {method === "shap" && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          }}
        >
          <Section sx={{ borderRight: "1px solid #f1f5f9" }}>
            <Label>{config.featureLabel}</Label>
            {allFeatures.length > 0 ? (
              <FeatureList
                features={allFeatures}
                valueKey={config.featureValueKey}
                max={maxShap}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">
                No feature data
              </Typography>
            )}
          </Section>
        </Box>
      )}
    </>
  );
};

// ─── Class summary visual ─────────────────────────────────────────────────────

const ClassSummaryVisual: React.FC<{
  genericJson: any;
  result: any[];
  method: TabularXAIMethod;
}> = ({ genericJson, result, method }) => {
  const config = METHOD_CONFIG[method];
  const classSummary = genericJson?.class_summary ?? {};
  const perClass = classSummary?.per_class ?? {};
  const classKeys = Object.keys(perClass);
  const [activeTab, setActiveTab] = useState(0);

  const comparisonUrl = findUrl(result, config.comparisonChartName);
  const activeKey = classKeys[activeTab];
  const activeClass = perClass[activeKey] ?? {};
  const allFeatures: any[] = activeClass?.all_features ?? [];
  const maxVal = allFeatures.reduce(
    (m: number, f: any) =>
      Math.max(
        m,
        Math.abs(f[method === "shap" ? "mean_shap" : "mean_weight"] ?? 0),
      ),
    0,
  );
  const classChartUrl = findUrl(
    result,
    `${config.perClassChartPrefix}${activeKey}_`,
  );

  return (
    <>
      <Section>
        <Label>Class Comparison — Feature Impact Across All Classes</Label>
        <ImagePanel
          url={comparisonUrl}
          label="Comparison chart not available"
        />
        <Stack direction="row" spacing={1} mt={1.5} flexWrap="wrap">
          <MetaChip
            label={`${classSummary.n_classes ?? 0} classes`}
            sx={{ bgcolor: "#f1f5f9", color: "#475569" }}
          />
          <MetaChip
            label={`target: ${classSummary.target_column ?? "—"}`}
            sx={{ bgcolor: "#eff6ff", color: "#1d4ed8" }}
          />
        </Stack>
      </Section>

      <Section>
        <Label>Per-Class Breakdown</Label>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{
            mb: 2,
            "& .MuiTab-root": {
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.85rem",
            },
          }}
        >
          {classKeys.map((key) => (
            <Tab key={key} label={perClass[key]?.label ?? `Class ${key}`} />
          ))}
        </Tabs>

        {activeKey && (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 3,
            }}
          >
            <Box>
              <Label>
                {method === "shap" ? "SHAP" : "LIME"} Chart —{" "}
                {activeClass.label}
              </Label>
              <ImagePanel
                url={classChartUrl}
                label={`Chart for ${activeClass.label} not available`}
              />
              <Stack direction="row" spacing={1} mt={1.5}>
                <MetaChip
                  label={`${activeClass.total_count?.toLocaleString() ?? 0} total`}
                  sx={{ bgcolor: "#f8fafc", color: "#64748b" }}
                />
                <MetaChip
                  label={`${activeClass.sample_count ?? 0} sampled`}
                  sx={{ bgcolor: "#f0fdf4", color: "#16a34a" }}
                />
              </Stack>
            </Box>
            <Box>
              <Label>Feature Impacts — {activeClass.label}</Label>
              {activeClass.summary && (
                <Box
                  sx={{
                    p: 1.25,
                    mb: 1.5,
                    borderRadius: "8px",
                    bgcolor: "#fffbeb",
                    border: "1px solid #fde68a",
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ color: "#92400e", lineHeight: 1.5 }}
                  >
                    {activeClass.summary}
                  </Typography>
                </Box>
              )}
              {allFeatures.length > 0 ? (
                <FeatureList
                  features={allFeatures}
                  valueKey={method === "shap" ? "mean_shap" : "mean_weight"}
                  max={maxVal}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No feature data
                </Typography>
              )}
            </Box>
          </Box>
        )}
      </Section>
    </>
  );
};

// ─── Technical section ────────────────────────────────────────────────────────

const TechnicalSection: React.FC<{
  genericJson: any;
  method: TabularXAIMethod;
  isClassSummary: boolean;
  taskType: string;
  onCopy: () => void;
}> = ({ genericJson, method, isClassSummary, taskType, onCopy }) => (
  <>
    <Section>
      <Label>Explanation metadata</Label>
      <Stack direction="row" spacing={1} flexWrap="wrap">
        <MetaChip
          label={method.toUpperCase()}
          sx={{
            bgcolor: method === "shap" ? "#eff6ff" : "#f0fdf4",
            color: method === "shap" ? "#1d4ed8" : "#16a34a",
          }}
        />
        <MetaChip
          label="Tabular"
          sx={{ bgcolor: "#f8fafc", color: "#475569" }}
        />
        {genericJson?.model?.class && (
          <MetaChip
            label={genericJson.model.class}
            sx={{ bgcolor: "#f8fafc", color: "#475569" }}
          />
        )}
        <MetaChip
          label={taskType}
          sx={{ bgcolor: "#fefce8", color: "#a16207" }}
        />
        {isClassSummary ? (
          <MetaChip
            label="Class Summary"
            sx={{ bgcolor: "#fdf4ff", color: "#7e22ce" }}
          />
        ) : (
          <MetaChip
            label={`Row ${genericJson?.prediction?.explained_row ?? "—"}`}
            sx={{ bgcolor: "#fff7ed", color: "#c2410c" }}
          />
        )}
      </Stack>
    </Section>

    <Section>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 1.25,
        }}
      >
        <Label sx={{ mb: 0 }}>Generic explanation JSON</Label>
        <Tooltip title="Copy JSON">
          <span>
            <IconButton
              size="small"
              onClick={onCopy}
              disabled={!genericJson}
              sx={{ color: "#94a3b8", "&:hover": { color: "#475569" } }}
            >
              <ContentCopyIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
      <JSONDisplay elevation={0}>
        <pre>{JSON.stringify(genericJson, null, 2)}</pre>
      </JSONDisplay>
    </Section>
  </>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const TabularAllMethodsView: React.FC<TabularXAIExplanationProps> = ({
  explanation,
  method,
  section,
}) => {
  const [genericJson, setGenericJson] = useState<any>(null);
  const [jsonLoading, setJsonLoading] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  const config = METHOD_CONFIG[method];
  const result: any[] =
    explanation?.resources?.results?.[config.resultKey] ?? [];
  const genericUrl = cleanUrl(
    result.find((f: any) => f.file_name === "generic.json")?.url ?? "",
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

  const focusType = genericJson?.focus_type ?? "index";
  const isClassSummary = focusType === "class_summary";
  const taskType = genericJson?.model?.task_type ?? "classification";

  const handleCopy = () => {
    navigator.clipboard
      .writeText(JSON.stringify(genericJson, null, 2))
      .then(() => toast.success("JSON copied!"))
      .catch(() => toast.error("Copy failed"));
  };

  if (!explanation) {
    return (
      <Box p={4}>
        <Typography color="error">No explanation data available.</Typography>
      </Box>
    );
  }

  if (jsonLoading) {
    return (
      <Section>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            color: "#94a3b8",
          }}
        >
          <CircularProgress size={16} />
          <Typography variant="body2">
            Loading {method.toUpperCase()} explanation…
          </Typography>
        </Box>
      </Section>
    );
  }

  if (jsonError) {
    return (
      <Section>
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
      </Section>
    );
  }

  if (!genericJson) {
    return (
      <Section>
        <Box
          sx={{
            height: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: "#f8fafc",
            borderRadius: "8px",
            border: "1px dashed #e2e8f0",
          }}
        >
          <Typography variant="body2" color="text.secondary">
            No tabular {method.toUpperCase()} results available yet.
          </Typography>
        </Box>
      </Section>
    );
  }

  const visualContent = (
    <>
      <Section>
        <ExplanationLegend
          method={method}
          modality="tabular"
          taskType={taskType}
        />
      </Section>
      {isClassSummary ? (
        <ClassSummaryVisual
          genericJson={genericJson}
          result={result}
          method={method}
        />
      ) : (
        <RowVisual genericJson={genericJson} result={result} method={method} />
      )}
    </>
  );

  const technicalContent = (
    <TechnicalSection
      genericJson={genericJson}
      method={method}
      isClassSummary={isClassSummary}
      taskType={taskType}
      onCopy={handleCopy}
    />
  );

  if (section === "visual") return <Box>{visualContent}</Box>;
  if (section === "technical") return <Box>{technicalContent}</Box>;

  // Legacy: no section prop
  return (
    <Box>
      {visualContent}
      {technicalContent}
    </Box>
  );
};

export default TabularAllMethodsView;