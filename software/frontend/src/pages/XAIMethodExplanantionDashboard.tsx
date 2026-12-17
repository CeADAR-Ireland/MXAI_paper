import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Box,
  Typography,
  Alert,
  Paper,
  Tabs,
  Tab,
  Button,
  Stack,
  Chip,
} from "@mui/material";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import { styled } from "@mui/material/styles";
import { useParams, useSearchParams } from "react-router-dom";


// Import method-specific components
// import ShapXAIExplanation from '../components/XAIMethods/image/XAIShap';

// import LimeXAIExplanation from '../components/XAIMethods/image/XAILime';
// import GradCamXAIExplanation from '../components/XAIMethods/image/XAIGradcam';

import AllMethodsViews from "../components/XAIMethods/image/ImageAllMethodViews";
import XAIOverview from "../components/XAIMethods/XAIOverview";

//ts
import ShapTimeSeriesExplanation from "../components/XAIMethods/timeseries/ts_xai_shap";
import ShapTextConceptExplanation from "../components/XAIMethods/text/text_xai_shap_concept";
import ShapTextClassifyExplanation from "../components/XAIMethods/text/text_xai_shap_classify";

import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import ExtensionIcon from "@mui/icons-material/Extension";
import WhatshotIcon from "@mui/icons-material/Whatshot";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import DataObjectIcon from "@mui/icons-material/DataObject";

import { CircularProgress } from "@mui/material";
import { toast } from "react-toastify";
import { useReportGenerator } from "../hook/useReportGenerator";
import XAIMethodAccordion from "../components/XAIMethods/XAIMethodAccordion";
import TabularAllMethodsView from "../components/XAIMethods/tabular/tabularAllMethodsView";
import explanationApi from "../api/explanationApi";

const METHOD_META: Record<
  string,
  {
    label: string;
    visualSubtitle: string;
    accentColor: string;
    icon: React.ElementType;
  }
> = {
  shap: {
    label: "SHAP",
    visualSubtitle: "How much did each region contribute?",
    accentColor: "#60a5fa",
    icon: AutoAwesomeIcon,
  },

  lime: {
    label: "LIME",
    visualSubtitle: "Which parts actually mattered?",
    accentColor: "#22c55e",
    icon: ExtensionIcon,
  },

  gradcam: {
    label: "Grad-CAM",
    visualSubtitle: "Where did the model look?",
    accentColor: "#f97316",
    icon: WhatshotIcon,
  },

  shap_concept: {
    label: "SHAP Concept",
    visualSubtitle: "Concept-level text attribution",
    accentColor: "#a78bfa",
    icon: TextFieldsIcon,
  },

  shap_classify: {
    label: "SHAP Classify",
    visualSubtitle: "Token-level classification attribution",
    accentColor: "#f472b6",
    icon: LocalOfferIcon,
  },
};

// ─── Image modality methods that use AllMethodsViews ──────────────────────

const IMAGE_METHODS = ["shap", "lime", "gradcam"] as const;
type ImageMethod = (typeof IMAGE_METHODS)[number];

const DashboardContainer = styled(Box)(() => ({
  background: "#f8fafc",
  minHeight: "100vh",
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
}));

const HeaderSection = styled(Box)(() => ({
  position: "fixed",
  top: "56px",
  left: "228px",
  right: 0,
  zIndex: 1000,
  background: "#1e293b",
  color: "white",
  padding: "1.5rem 2rem 0 2rem",
  boxShadow: "0 4px 24px rgba(0, 0, 0, 0.15)",
}));

// ─── Helper Functions ────────────────────────────────────────────────────────

const getMethodStatus = (explanation: any, method: string): string => {
  // Check new multi-method structure first
  if (explanation?.execution?.method_executions) {
    const methodExec = explanation.execution.method_executions[method]; // ✅ Fixed: Use bracket notation for plain object
    if (methodExec) {
      return methodExec.status;
    }
  }

  // Fallback to overall status for backward compatibility
  return explanation?.execution?.status || "pending";
};

const getStatusColor = (status: string) => {
  const colors = {
    explained: { bgcolor: "#dcfce7", color: "#16a34a" },
    processing: { bgcolor: "#fef3c7", color: "#d97706" },
    pending: { bgcolor: "#f1f5f9", color: "#64748b" },
    partial: { bgcolor: "#fde047", color: "#ca8a04" },
    failed: { bgcolor: "#fee2e2", color: "#dc2626" },
  };
  return colors[status as keyof typeof colors] || colors.pending;
};

const getMethodResults = (explanation: any, method: string) => {
  // ── Primary: method_executions[method].result_files ──────────────
  if (explanation?.execution?.method_executions) {
    const methodExec = explanation.execution.method_executions[method];
    if (methodExec?.result_files?.length > 0) {
      return methodExec.result_files;
    }
  }

  // ── Fallback 1: resources.results[method] (old structure) ────────
  if (explanation?.resources?.results) {
    const results = explanation.resources.results;
    if (results instanceof Map) return results.get(method) || [];
    if (typeof results === "object") return results[method] || [];
  }

  // ── Fallback 2: top-level result array (legacy) ───────────────────
  return explanation?.resources?.result || [];
};

const buildReportMeta = (
  explanation: any,
  method: string,
): Record<string, string> => {
  const modality = explanation?.xai_config?.modality ?? "—";
  const taskType = explanation?.xai_config?.task_type ?? "—";
  const predictType = explanation?.xai_config?.predict_type;
  const purpose = explanation?.context?.purpose;
  const status = getMethodStatus(explanation, method);
  return {
    Method: method.toUpperCase(),
    Modality: modality,
    Task: taskType,
    ...(predictType ? { "Predict Type": predictType } : {}),
    Status: status,
    ...(purpose ? { Purpose: purpose.slice(0, 60) } : {}),
    Date: new Date().toLocaleDateString("en-IE"),
  };
};

const buildReportTitle = (explanation: any, method: string): string => {
  const modality = explanation?.xai_config?.modality ?? "";
  const methodLabel: Record<string, string> = {
    shap: "SHAP",
    lime: "LIME",
    gradcam: "GradCAM",
    shap_concept: "SHAP Concept",
    shap_classify: "SHAP Classify",
  };
  return `${methodLabel[method] ?? method.toUpperCase()} ${modality} Explanation`;
};

// ─── Component ────────────────────────────────────────────────────────────────

const MainXAIDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState(0);

  const { explanationId } = useParams<{ explanationId: string }>();
  const [searchParams] = useSearchParams();

  const contentRef = useRef<HTMLDivElement>(null);

  // Pull explanation object from Redux
  const [explanation, setExplanation] = useState<any>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (!explanationId) return;

    const version = searchParams.get("version");
    let cancelled = false;

    setLoadingExplanation(true);
    setFetchError(null);

    explanationApi
      .getExplanationById(explanationId, version ? Number(version) : null)
      .then((res) => {
        if (!cancelled) setExplanation(res.data);
      })
      .catch((err) => {
        if (!cancelled) setFetchError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingExplanation(false);
      });

    return () => {
      cancelled = true;
    };
  }, [explanationId, searchParams]);

  //  FIXED: Get ALL selected methods from explanation, not just one from URL
  const selectedMethods: string[] =
    explanation?.xai_config?.methods ||
    (explanation?.xai_config?.method
      ? [explanation.xai_config.method]
      : ["shap"]);

  // Current method from URL or first selected method
  const currentMethod =
    searchParams.get("method") || selectedMethods[0] || "shap";

  const jobId = explanation?.explanation_id ?? explanationId ?? "";
  const jobDescription = explanation?.context?.purpose ?? "";
  const overallStatus = explanation?.execution?.status || "pending";

  console.log("🔧 DEBUG Dashboard:", {
    selectedMethods,
    currentMethod,
    overallStatus,
    hasExplanation: !!explanation,
  });

  //  FIXED: Create tabs dynamically based on ALL selected methods
  const tabs = [
    {
      label: "Overview",
      index: 0,
      method: null,
      status: "",
    },
    ...selectedMethods.map((method, idx) => ({
      label: method.toUpperCase(),
      index: idx + 1,
      method: method,
      status: getMethodStatus(explanation, method),
    })),
  ];

  const StyledTabs = styled(Tabs)(() => ({
    backgroundColor: "#1e293b",
    borderTop: "1px solid rgba(255,255,255,0.06)",
    "& .MuiTab-root": {
      color: "rgba(255,255,255,0.7)",
      fontWeight: 600,
      fontSize: "0.875rem",
      textTransform: "uppercase",
      letterSpacing: "0.05em",
      minHeight: 56,
      padding: "12px 32px",
      transition: "all 0.2s ease",
      minWidth: 120,
      "&:hover": {
        color: "rgba(255,255,255,0.9)",
        backgroundColor: "rgba(255,255,255,0.05)",
      },
      "&.Mui-selected": {
        color: "#ffffff",
        backgroundColor: "rgba(59,130,246,0.08)",
      },
    },
    "& .MuiTabs-indicator": {
      backgroundColor: "#3b82f6",
      height: 3,
      borderRadius: "2px 2px 0 0",
    },
  }));

  const TabLabel = ({ label, status }: { label: string; status?: string }) => (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0.5,
      }}
    >
      <Typography variant="inherit" sx={{ lineHeight: 1.2 }}>
        {label}
      </Typography>
      {status && (
        <Box
          sx={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            backgroundColor: getStatusDotColor(status),
            opacity: 0.9,
          }}
        />
      )}
    </Box>
  );

  const getStatusDotColor = (status: string) => {
    switch (status) {
      case "explained":
        return "#10b981"; // Green
      case "processing":
        return "#f59e0b"; // Orange
      case "failed":
        return "#ef4444"; // Red
      case "pending":
        return "#6b7280"; // Gray
      default:
        return "#6b7280";
    }
  };

  // Set initial active tab based on URL method parameter
  useEffect(() => {
    if (currentMethod && currentMethod !== "recap") {
      const methodTabIndex = tabs.findIndex(
        (tab) => tab.method === currentMethod,
      );
      if (methodTabIndex > 0) {
        setActiveTab(methodTabIndex);
      }
    }
  }, [currentMethod, tabs.length]);

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);

    // Update URL to reflect current method
    const newMethod = tabs[newValue]?.method;
    if (newMethod) {
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.set("method", newMethod);
      window.history.replaceState(null, "", `?${newSearchParams.toString()}`);
    } else {
      // Recap tab - remove method parameter
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.delete("method");
      const queryString = newSearchParams.toString();
      window.history.replaceState(
        null,
        "",
        queryString ? `?${queryString}` : "",
      );
    }
  };

  // const handleGeneratePDF = () => {
  //   console.log('📄 Generating PDF report for methods:', selectedMethods);
  // };

  const { generating, generateReport } = useReportGenerator({
    externalRef: contentRef,
    filename: "xai-report",
    onSuccess: () => toast.success("PDF downloaded!"),
    onError: (err) => toast.error(`PDF failed: ${err.message}`),
  });

  const handleGenerateReport = useCallback(() => {
    const activeMethodTab = tabs[activeTab];
    const isRecap = activeTab === 0;

    if (isRecap) {
      generateReport(
        {
          "Explanation ID": jobId,
          Methods: selectedMethods.join(", "),
          Date: new Date().toLocaleDateString("en-IE"),
        },
        "XAI Analysis — Recap",
      );
    } else {
      const method = activeMethodTab.method!;
      generateReport(
        buildReportMeta(explanation, method),
        buildReportTitle(explanation, method),
      );
    }
  }, [activeTab, tabs, explanation, jobId, selectedMethods, generateReport]);

  //  FIXED: Render method-specific component with method-specific results
  const renderMethodTab = (method: string) => {
    const methodExecution = explanation?.execution?.method_executions?.[method];
    const methodStatus = methodExecution?.status;

    // ── Failed state ──────────────────────────────────────────────────
    if (methodStatus === "failed") {
      return (
        <Box sx={{ p: 3 }}>
          <Alert severity="error" sx={{ mb: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} mb={0.5}>
              {method.toUpperCase()} failed
            </Typography>
            <Typography variant="body2">
              {methodExecution?.error_message || "An unknown error occurred."}
            </Typography>
          </Alert>
          <Typography variant="caption" color="text.secondary">
            Check your model bundle and try again. For shap_concept, ensure you
            uploaded a generative model (MODE='generative' in the encoder
            notebook).
          </Typography>
        </Box>
      );
    }

    // ── Build method-scoped explanation object ────────────────────────
    const methodResults = getMethodResults(explanation, method);
    const methodExplanation = {
      ...explanation,
      resources: { ...explanation?.resources, result: methodResults },
    };

    const modality = explanation?.xai_config?.modality;
    const meta = METHOD_META[method] ?? {
      label: method.toUpperCase(),
      visualSubtitle: "",
      accentColor: "#94a3b8",
      icon: "◈",
    };

    // ── Image modality: shap / lime / gradcam ─────────────────────────
    if (IMAGE_METHODS.includes(method as ImageMethod) && modality === "Image") {
      return (
        <Box sx={{ p: 3, display: "grid", gap: 2 }}>
          <XAIMethodAccordion
            title="Visual Explanation"
            subtitle={meta.visualSubtitle}
            methodLabel={meta.label}
            accentColor={meta.accentColor}
            icon={meta.icon}
            defaultOpen={true}
          >
            <AllMethodsViews
              explanation={methodExplanation}
              method={method as ImageMethod}
              section="visual"
            />
          </XAIMethodAccordion>

          <XAIMethodAccordion
            title="Technical Details"
            subtitle="Predictions, JSON output and raw metrics"
            methodLabel={meta.label}
            accentColor={meta.accentColor}
            icon={DataObjectIcon}
            defaultOpen={false}
          >
            <AllMethodsViews
              explanation={methodExplanation}
              method={method as ImageMethod}
              section="technical"
            />
          </XAIMethodAccordion>
        </Box>
      );
    }

    // ── Other modalities — single accordion, legacy components ────────
    let inner: React.ReactNode;

    switch (method) {
      case "shap":
        if (modality === "TimeSeries")
          inner = <ShapTimeSeriesExplanation explanation={methodExplanation} />;
        else if (modality === "Tabular") {
          return (
            <Box sx={{ p: 3, display: "grid", gap: 2 }}>
              <XAIMethodAccordion
                title="Visual Explanation"
                subtitle={meta.visualSubtitle}
                methodLabel={meta.label}
                accentColor={meta.accentColor}
                icon={meta.icon}
                defaultOpen={true}
              >
                <TabularAllMethodsView
                  explanation={methodExplanation}
                  method="shap"
                  section="visual"
                />
              </XAIMethodAccordion>
              <XAIMethodAccordion
                title="Technical Details"
                subtitle="Predictions, JSON output and raw metrics"
                methodLabel={meta.label}
                accentColor={meta.accentColor}
                icon={DataObjectIcon}
                defaultOpen={false}
              >
                <TabularAllMethodsView
                  explanation={methodExplanation}
                  method="shap"
                  section="technical"
                />
              </XAIMethodAccordion>
            </Box>
          );
        } else
          inner = (
            <AllMethodsViews explanation={methodExplanation} method="shap" />
          );
        break;

      case "lime":
        if (modality === "Tabular") {
          return (
            <Box sx={{ p: 3, display: "grid", gap: 2 }}>
              <XAIMethodAccordion
                title="Visual Explanation"
                subtitle={meta.visualSubtitle}
                methodLabel={meta.label}
                accentColor={meta.accentColor}
                icon={meta.icon}
                defaultOpen={true}
              >
                <TabularAllMethodsView
                  explanation={methodExplanation}
                  method="lime"
                  section="visual"
                />
              </XAIMethodAccordion>
              <XAIMethodAccordion
                title="Technical Details"
                subtitle="Predictions, JSON output and raw metrics"
                methodLabel={meta.label}
                accentColor={meta.accentColor}
                icon={DataObjectIcon}
                defaultOpen={false}
              >
                <TabularAllMethodsView
                  explanation={methodExplanation}
                  method="lime"
                  section="technical"
                />
              </XAIMethodAccordion>
            </Box>
          );
        } else
          inner = (
            <AllMethodsViews explanation={methodExplanation} method="lime" />
          );
        break;

      case "gradcam":
        inner = (
          <AllMethodsViews explanation={methodExplanation} method="gradcam" />
        );
        break;

      case "shap_concept":
        return (
          <Box sx={{ p: 3, display: "grid", gap: 2 }}>
            <XAIMethodAccordion
              title="Visual Explanation"
              subtitle={meta.visualSubtitle}
              methodLabel={meta.label}
              accentColor={meta.accentColor}
              icon={meta.icon}
              defaultOpen={true}
            >
              <ShapTextConceptExplanation
                explanation={methodExplanation}
                section="visual"
              />
            </XAIMethodAccordion>
            <XAIMethodAccordion
              title="Technical Details"
              subtitle="Heatmap, JSON output and raw metrics"
              methodLabel={meta.label}
              accentColor={meta.accentColor}
              icon={DataObjectIcon}
              defaultOpen={false}
            >
              <ShapTextConceptExplanation
                explanation={methodExplanation}
                section="technical"
              />
            </XAIMethodAccordion>
          </Box>
        );

      case "shap_classify":
        return (
          <Box sx={{ p: 3, display: "grid", gap: 2 }}>
            <XAIMethodAccordion
              title="Visual Explanation"
              subtitle={meta.visualSubtitle}
              methodLabel={meta.label}
              accentColor={meta.accentColor}
              icon={meta.icon}
              defaultOpen={true}
            >
              <ShapTextClassifyExplanation
                explanation={methodExplanation}
                section="visual"
              />
            </XAIMethodAccordion>
            <XAIMethodAccordion
              title="Technical Details"
              subtitle="Heatmap, JSON output and raw metrics"
              methodLabel={meta.label}
              accentColor={meta.accentColor}
              icon={DataObjectIcon}
              defaultOpen={false}
            >
              <ShapTextClassifyExplanation
                explanation={methodExplanation}
                section="technical"
              />
            </XAIMethodAccordion>
          </Box>
        );

      default:
        inner = (
          <Alert severity="error" sx={{ m: 3 }}>
            Unsupported XAI method: {method}
          </Alert>
        );
    }

    return (
      <Box sx={{ p: 3 }}>
        <XAIMethodAccordion
          title="Visual & Technical Explanation"
          subtitle={meta.visualSubtitle}
          methodLabel={meta.label}
          accentColor={meta.accentColor}
          icon={meta.icon}
          defaultOpen={false}
        >
          {inner}
        </XAIMethodAccordion>
      </Box>
    );
  };

  if (loadingExplanation) {
    return (
      <DashboardContainer>
        <Box p={4} display="flex" justifyContent="center">
          <CircularProgress />
        </Box>
      </DashboardContainer>
    );
  }

  if (!explanation || fetchError) {
    return (
      <DashboardContainer>
        <Box p={4}>
          <Alert severity="warning" sx={{ borderRadius: 2 }}>
            Explanation <strong>{explanationId}</strong> not found. Please go
            back and select an explanation from the list.
          </Alert>
        </Box>
      </DashboardContainer>
    );
  }

  return (
    <DashboardContainer>
      <HeaderSection>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ pb: 2 }}
        >
          <Stack spacing={1}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Typography
                variant="h4"
                fontWeight={700}
                sx={{ color: "#ffffff", letterSpacing: "-0.02em" }}
              >
                XAI Analysis: {jobId}
              </Typography>
              <Chip
                label={overallStatus.toUpperCase()}
                size="small"
                sx={{
                  ...getStatusColor(overallStatus),
                  fontWeight: 700,
                  fontSize: "0.7rem",
                }}
              />
            </Box>
            <Typography variant="body2" sx={{ color: "#64748b" }}>
              {jobDescription}
            </Typography>
          </Stack>
          <Button
            variant="contained"
            startIcon={
              generating ? <CircularProgress size={16} /> : <PictureAsPdfIcon />
            }
            onClick={handleGenerateReport}

            data-report-hide="true"
            sx={{
              background: "#3b82f6",
              padding: "10px 20px",
              borderRadius: "8px",
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.875rem",
              boxShadow: "none",
              "&:hover": { background: "#2563eb", boxShadow: "none" },
            }}
          >
            {generating ? "Generating PDF…" : "Generate Report"}
          </Button>
        </Stack>

        {/*  FIXED: Dynamic tabs with status indicators */}
        <StyledTabs value={activeTab} onChange={handleTabChange}>
          {tabs.map((tab) => (
            <Tab
              key={tab.index}
              label={<TabLabel label={tab.label} status={tab.status} />}
            />
          ))}
        </StyledTabs>
      </HeaderSection>

      {/* Content */}
      <Box sx={{ maxWidth: "100%", mt: "140px" }}>
        <Paper
          ref={contentRef}
          sx={{ borderRadius: 0, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}
        >
          <Box sx={{ backgroundColor: "#ffffff" }}>
            {activeTab === 0 ? (
              <XAIOverview
                explanation={explanation}
                onMethodClick={(method) => {
                  const idx = tabs.findIndex((t) => t.method === method);
                  if (idx > 0) handleTabChange(null as any, idx);
                }}
              />
            ) : (
              tabs[activeTab]?.method && renderMethodTab(tabs[activeTab].method)
            )}
          </Box>
        </Paper>
      </Box>
    </DashboardContainer>
  );
};

export default MainXAIDashboard;
