import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  TextField,
  MenuItem,
  Alert,
  CircularProgress,
  Chip,
  Stack,
  Card,
  CardContent,
  IconButton,
  Divider,
} from "@mui/material";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "../redux/store";
import { createExplanation } from "../redux/slices/explanationsSlice";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CloseIcon from "@mui/icons-material/Close";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import { useNavigate } from "react-router-dom";
import { selectIsPremium } from "../redux/slices/authSlice";

// ── File accept strings per modality / purpose ────────────────────────────────
const ACCEPT = {
  model: ".pkl,.joblib",
  ontology: ".ttl",
  image: ".jpg,.jpeg,.png,.webp,.bmp,.tiff",
  imageZip: ".jpg,.jpeg,.png,.webp,.bmp,.tiff,.zip",
  tabular: ".csv,.xlsx,.xls,.tsv,.parquet,.json",
  text: ".txt",
} as const;

// Helper: derive the correct accept string for the input-data upload
const getDatasetAccept = (modality: string): string => {
  if (modality === "Image") return ACCEPT.imageZip;
  if (modality === "Text") return ACCEPT.text;
  return ACCEPT.tabular; // Tabular + TimeSeries
};

// TODO: replace with the real Google Form link
const PREMIUM_REQUEST_FORM_URL = "https://forms.gle/BTfzDdXex1RnDba99";

// Helper: human-readable hint for upload zone
const getDatasetHint = (modality: string): string => {
  if (modality === "Image")
    return "Accepted: .jpg, .png, .webp, .bmp, .tiff — or a .zip archive of images";
  if (modality === "TimeSeries")
    return "Accepted: .csv, .xlsx, .xls, .tsv, .parquet — must contain a date column";
  if (modality === "Text") return "Accepted: .txt plain-text document";
  return "Accepted: .csv, .xlsx, .xls, .tsv, .parquet, .json";
};

interface CreateExplanationDialogProps {
  open: boolean;
  onClose: () => void;
}

type PredictType = "multiclass" | "binary" | "multilabel";

// ── Step indicator ───────────────────────────────────────────────────────────
const StepIndicator: React.FC<{ currentStep: number }> = ({ currentStep }) => {
  const steps = [
    { label: "Model\nbundle", num: 1 },
    { label: "Input\ndata", num: 2 },
    { label: "Explanation", num: 3 },
  ];

  return (
    <Box
      display="flex"
      alignItems="center"
      justifyContent="center"
      mb={3}
      mt={1}
    >
      {steps.map((step, idx) => (
        <React.Fragment key={step.num}>
          {/* Circle */}
          <Box
            display="flex"
            flexDirection="column"
            alignItems="center"
            gap={0.5}
          >
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor:
                  currentStep > step.num
                    ? "#1976d2"
                    : currentStep === step.num
                      ? "#1976d2"
                      : "#e0e0e0",
                color: currentStep >= step.num ? "#fff" : "#9e9e9e",
                fontWeight: 700,
                fontSize: 14,
                transition: "all 0.3s ease",
              }}
            >
              {currentStep > step.num ? (
                <CheckCircleIcon sx={{ fontSize: 20 }} />
              ) : (
                step.num
              )}
            </Box>
            <Typography
              variant="caption"
              sx={{
                whiteSpace: "pre-line",
                textAlign: "center",
                color:
                  currentStep >= step.num ? "text.primary" : "text.disabled",
                fontWeight: currentStep === step.num ? 600 : 400,
                fontSize: 11,
                lineHeight: 1.3,
              }}
            >
              {step.label}
            </Typography>
          </Box>

          {/* Connector line */}
          {idx < steps.length - 1 && (
            <Box
              sx={{
                flex: 1,
                height: 2,
                mx: 1,
                mb: 2.5,
                bgcolor: currentStep > idx + 1 ? "#1976d2" : "#e0e0e0",
                transition: "background-color 0.3s ease",
                maxWidth: 80,
              }}
            />
          )}
        </React.Fragment>
      ))}
    </Box>
  );
};

// ── Drag-and-drop upload zone ─────────────────────────────────────────────────
interface UploadZoneProps {
  file: File | null;
  accept?: string;
  label: string;
  hint: string;
  onChange: (file: File | null) => void;
}

const UploadZone: React.FC<UploadZoneProps> = ({
  file,
  accept,
  label,
  hint,
  onChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    if (dropped) onChange(dropped);
  };

  return (
    <Box
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      sx={{
        border: `2px dashed ${dragging ? "#1976d2" : file ? "#43a047" : "#c8d0da"}`,
        borderRadius: 2,
        p: 3,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
        cursor: "pointer",
        minHeight: 130,
        bgcolor: dragging ? "#e3f2fd" : file ? "#f1f8e9" : "#fafbfc",
        transition: "all 0.2s",
        "&:hover": { borderColor: "#1976d2", bgcolor: "#f0f7ff" },
      }}
    >
      <input
        ref={inputRef}
        hidden
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      {file ? (
        <>
          <InsertDriveFileOutlinedIcon
            sx={{ color: "#43a047", fontSize: 32 }}
          />
          <Typography
            variant="body2"
            fontWeight={600}
            color="success.main"
            textAlign="center"
          >
            {file.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {(file.size / 1024).toFixed(1)} KB · Click to replace
          </Typography>
        </>
      ) : (
        <>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              bgcolor: "#e8f0fe",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CloudUploadIcon sx={{ color: "#1976d2", fontSize: 22 }} />
          </Box>
          <Typography variant="body2" fontWeight={600} color="text.primary">
            {label}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            textAlign="center"
          >
            {hint}
          </Typography>
        </>
      )}
    </Box>
  );
};

// ── Method card ───────────────────────────────────────────────────────────────
interface MethodCardProps {
  method: string;
  label: string;
  description: string;
  available: boolean;
  selected: boolean;
  recommended: boolean;
  badge?: string;
  icon: React.ReactNode;
  onToggle: () => void;
}

const MethodCard: React.FC<MethodCardProps> = ({
  label,
  description,
  available,
  selected,
  badge,
  icon,
  onToggle,
}) => (
  <Card
    onClick={available ? onToggle : undefined}
    sx={{
      flex: 1,
      minWidth: 0,
      cursor: available ? "pointer" : "not-allowed",
      border: selected ? "2px solid #1976d2" : "1.5px solid #e0e6ed",
      borderRadius: 2,
      bgcolor: selected ? "#f0f7ff" : available ? "#fff" : "#f5f5f5",
      opacity: available ? 1 : 0.55,
      transition: "all 0.18s ease",
      position: "relative",
      "&:hover": available
        ? {
            borderColor: "#1976d2",
            boxShadow: "0 2px 8px rgba(25,118,210,0.12)",
          }
        : {},
    }}
  >
    <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
      {/* Badges row */}
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="flex-start"
        mb={1}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1.5,
            bgcolor: selected ? "#1976d2" : "#e8f0fe",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: selected ? "#fff" : "#1976d2",
            transition: "all 0.2s",
          }}
        >
          {icon}
        </Box>
        {badge && (
          <Chip
            label={badge}
            size="small"
            sx={{
              fontSize: 10,
              height: 20,
              fontWeight: 600,
              bgcolor: badge === "Recommended" ? "#1976d2" : "#f5f5f5",
              color: badge === "Recommended" ? "#fff" : "#666",
            }}
          />
        )}
      </Box>

      <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
        <Typography
          variant="body2"
          fontWeight={700}
          color={available ? "text.primary" : "text.disabled"}
        >
          {label}
        </Typography>
        {selected && (
          <CheckCircleIcon sx={{ fontSize: 14, color: "#1976d2" }} />
        )}
      </Box>

      <Typography
        variant="caption"
        color="text.secondary"
        display="block"
        sx={{ lineHeight: 1.4 }}
      >
        {description}
      </Typography>
    </CardContent>
  </Card>
);

// ── Icons ────────────────────────────────────────────────────────────────────
const ShapIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <rect x="3" y="12" width="4" height="9" rx="1" />
    <rect x="10" y="6" width="4" height="15" rx="1" />
    <rect x="17" y="3" width="4" height="18" rx="1" />
  </svg>
);

const LimeIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="9" strokeDasharray="3 2" />
    <line x1="12" y1="3" x2="12" y2="7" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
);

const GradCamIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
  </svg>
);

const TextIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M4 6h16v2H4zm0 4h16v2H4zm0 4h10v2H4z" />
  </svg>
);

const CrownIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 8l4 3 5-6 5 6 4-3-2 10H5L3 8z" />
    <rect x="5" y="19" width="14" height="2" rx="1" />
  </svg>
);

const PremiumBadge = () => (
  <Chip
    icon={<CrownIcon />}
    label="Premium"
    size="small"
    sx={{
      height: 18,
      fontSize: 10,
      fontWeight: 600,
      ml: 1,
      bgcolor: "#fff3cd",
      color: "#8a6d00",
      "& .MuiChip-icon": { fontSize: 12, color: "#c99a00", ml: "4px" },
    }}
  />
);

// ── Main component ────────────────────────────────────────────────────────────
const CreateExplanationDialog: React.FC<CreateExplanationDialogProps> = ({
  open,
  onClose,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const isPremium = useSelector(selectIsPremium);
  const { actionLoading } = useSelector(
    (state: RootState) => state.explanations,
  );
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);

  const [formData, setFormData] = useState({
    mxai_purpose: "",
    task_type: "classification" as "classification" | "regression",
    predict_type: "multiclass" as PredictType,
    modality: "Tabular" as "Tabular" | "Image" | "TimeSeries" | "Text",
    explainer: "partition",
    model_type: "xgboost",
    cyclopsModelRef: "",
    dataset_file_key: "",
    model_file_key: "",
    dataset_file_url: "",
    model_file_url: "",
  });

  const [selectedMethods, setSelectedMethods] = useState<string[]>(["shap"]);

  const [files, setFiles] = useState<{
    dataset: File | null;
    model: File | null;
  }>({
    dataset: null,
    model: null,
  });

  const [configParams, setConfigParams] = useState({
    top_k: 5,
    max_evals: 500,
    date_column: "date",
    target_column: "target",
    colormap: "RdBu_r",
  });

  const [focusType, setFocusType] = useState<"latest" | "date" | "range">(
    "latest",
  );
  const [focusDate, setFocusDate] = useState("");
  const [focusStart, setFocusStart] = useState("");
  const [focusEnd, setFocusEnd] = useState("");

  const [tabularFocusType, setTabularFocusType] = useState<
    "latest" | "index" | "class_summary"
  >("latest");
  const [tabularFocusIndex, setTabularFocusIndex] = useState<number>(0);

  const [textConfidence, setTextConfidence] = useState(0.7);
  const [validationError, setValidationError] = useState("");

  // ── Method logic ─────────────────────────────────────────────────────────
  const getAvailableMethods = (modality: string) => {
    if (modality === "Text") {
      return [
        {
          method: "shap_classify",
          label: "SHAP",
          description:
            "Token-level attribution for HuggingFace text classifiers. Requires: .pkl + .txt",
          available: true,
        },
      ];
    }
    return [
      {
        method: "shap",
        label: "SHAP",
        description: "Explains global and local feature importance.",
        available: true,
      },
      {
        method: "lime",
        label: "LIME",
        description: "Explains individual predictions locally.",
        available: ["Image", "Tabular"].includes(modality),
      },
      {
        method: "gradcam",
        label: "GradCAM",
        description: "Highlights important regions in images.",
        available: modality === "Image",
      },
    ];
  };

  const getRecommendations = (
    modality: string,
    task: string,
    predict: string,
  ) => {
    const rules: any = {
      Image: {
        classification: {
          binary: {
            recommended: ["shap", "lime"],
            desc: "SHAP for global insights, LIME for local pixel attribution.",
          },
          multiclass: {
            recommended: ["shap", "gradcam"],
            desc: "GradCAM for visual attention, SHAP for detailed analysis.",
          },
          multilabel: {
            recommended: ["shap", "gradcam"],
            desc: "GradCAM for class-specific attention, SHAP for comprehensive analysis.",
          },
        },
      },
      Tabular: {
        classification: {
          recommended: ["shap", "lime"],
          desc: "Recommended for tabular classification: SHAP provides a clear overview of feature importance.",
        },
        regression: {
          recommended: ["shap"],
          desc: "SHAP is recommended for tabular regression.",
        },
      },
      TimeSeries: {
        regression: {
          recommended: ["shap"],
          desc: "SHAP to identify which historical lags influence forecasts.",
        },
      },
      Text: {
        classification: {
          recommended: ["shap_classify"],
          desc: "SHAP explains which tokens most influenced the classification.",
        },
      },
    };

    return (
      rules[modality]?.[task]?.[predict] ??
      rules[modality]?.[task] ?? {
        recommended: ["shap"],
        desc: "SHAP is the recommended default.",
      }
    );
  };

  const availableMethods = getAvailableMethods(formData.modality);
  const recs = getRecommendations(
    formData.modality,
    formData.task_type,
    formData.predict_type,
  );

  useEffect(() => {
    const availableNames = availableMethods
      .filter((m) => m.available)
      .map((m) => m.method);
    const validSelection = selectedMethods.filter((m) =>
      availableNames.includes(m),
    );
    if (validSelection.length === 0) {
      const recommended = recs.recommended.filter((m: string) =>
        availableNames.includes(m),
      );
      setSelectedMethods(
        recommended.length > 0 ? recommended : [availableNames[0] || "shap"],
      );
    } else {
      setSelectedMethods(validSelection);
    }
  }, [formData.modality, formData.task_type, formData.predict_type]);

  useEffect(() => {
    if (formData.task_type === "classification") {
      setConfigParams((prev) => ({
        ...prev,
        top_k: formData.predict_type === "binary" ? 1 : 5,
      }));
    }
  }, [formData.predict_type, formData.task_type]);

  useEffect(() => {
    if (formData.modality === "TimeSeries") {
      setFormData((prev) => ({
        ...prev,
        task_type: "regression",
        predict_type: "multiclass",
      }));
    }
    // Clear dataset file when modality changes — accepted file types differ per modality
    setFiles((prev) => ({ ...prev, dataset: null }));
    setFormData((prev) => ({
      ...prev,
      dataset_file_key: "",
      dataset_file_url: "",
    }));
  }, [formData.modality]);

  // ── File handlers ─────────────────────────────────────────────────────────
  const handleModelFile = (file: File | null) => {
    setFiles((prev) => ({ ...prev, model: file }));
    if (file) {
      setFormData((prev) => ({
        ...prev,
        model_file_key: `uploads/${Date.now()}_${file.name}`,
        model_file_url: URL.createObjectURL(file),
      }));
    }
  };

  const handleDatasetFile = (file: File | null) => {
    setFiles((prev) => ({ ...prev, dataset: file }));
    if (file) {
      setFormData((prev) => ({
        ...prev,
        dataset_file_key: `uploads/${Date.now()}_${file.name}`,
        dataset_file_url: URL.createObjectURL(file),
      }));
    }
  };

  const handleMethodToggle = (method: string) => {
    setSelectedMethods((prev) => {
      if (prev.includes(method)) {
        const next = prev.filter((m) => m !== method);
        return next.length > 0
          ? next
          : [availableMethods.find((m) => m.available)?.method || "shap"];
      }
      return [...prev, method];
    });
  };

  const buildFocusPayload = () => {
    if (formData.modality === "TimeSeries") {
      if (focusType === "latest") return { type: "latest" };
      if (focusType === "date") return { type: "date", date: focusDate };
      if (focusType === "range")
        return { type: "range", start_date: focusStart, end_date: focusEnd };
    }
    if (formData.modality === "Tabular") {
      if (tabularFocusType === "latest") return { type: "latest" };
      if (tabularFocusType === "index")
        return { type: "index", value: tabularFocusIndex };
      if (tabularFocusType === "class_summary")
        return { type: "class_summary" };
    }
    return undefined;
  };

  // ── Step validation ───────────────────────────────────────────────────────
  const validateStep = (step: number): string => {
    if (step === 1) {
      if (!files.model)
        return "Please upload your XAI bundle (.pkl) to continue.";
    }
    if (step === 2) {
      if (!files.dataset)
        return "Please upload your input data file to continue.";
      if (formData.modality === "TimeSeries") {
        if (focusType === "date" && !focusDate) return "Please select a date.";
        if (focusType === "range" && (!focusStart || !focusEnd))
          return "Please select start and end date.";
      }
    }
    if (step === 3) {
      if (selectedMethods.length === 0)
        return "Please select at least one XAI method.";
    }
    return "";
  };

  const handleNext = () => {
    const err = validateStep(currentStep);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError("");
    setCurrentStep((s) => Math.min(s + 1, 3));
  };

  const handleBack = () => {
    setValidationError("");
    setCurrentStep((s) => Math.max(s - 1, 1));
  };

  const handleClose = () => {
    setFiles({ dataset: null, model: null });
    setSelectedMethods(["shap"]);
    setFormData((prev) => ({
      ...prev,
      modality: "Tabular",
      task_type: "classification",
      predict_type: "multiclass",
    }));
    setValidationError("");
    setTextConfidence(0.7);
    setCurrentStep(1);
    if (window.location.pathname !== "/explanations") navigate("/explanations");
    onClose();
  };

  const handleSubmit = async () => {
    const err = validateStep(3);
    if (err) {
      setValidationError(err);
      return;
    }

    const submissionPayload = {
      ...formData,
      mxai_method: selectedMethods,
      top_k: configParams.top_k,
      dataset_file: files.dataset!,
      model_file: files.model,
      ...(formData.modality === "TimeSeries"
        ? {
            focus: buildFocusPayload(),
            config: {
              explain: { scope: "local", background_samples: 100 },
              output: {
                plots: [
                  "waterfall",
                  "summary",
                  "importance",
                  "time_overlay",
                  "time_series_overlay",
                ],
                return_shap_values: true,
              },
            },
          }
        : formData.modality === "Tabular"
          ? { focus: buildFocusPayload() }
          : formData.modality === "Text"
            ? {
                config: {
                  max_evals: configParams.max_evals,
                  top_k: configParams.top_k,
                  ...{ confidence: textConfidence },
                },
              }
            : {
                config: {
                  ...configParams,
                  explainer: formData.explainer,
                  model_type: formData.model_type,
                },
              }),
    };

    try {
      console.log("***Multi-Method Submission Payload***:", submissionPayload);
      setValidationError("");
      await dispatch(createExplanation(submissionPayload)).unwrap();
      handleClose();
    } catch (err: any) {
      setValidationError(err.message || "Failed to initiate explanation.");
    }
  };

  // ── Method icons map ─────────────────────────────────────────────────────
  const methodIcons: Record<string, React.ReactNode> = {
    shap: <ShapIcon />,
    lime: <LimeIcon />,
    gradcam: <GradCamIcon />,
    shap_classify: <TextIcon />,
  };

  const methodBadge = (method: string): string | undefined => {
    if (recs.recommended.includes(method)) return "Recommended";
    const m = availableMethods.find((a) => a.method === method);
    if (m && !m.available) return "Image Only";
    if (method === "lime") return "Local";
    return undefined;
  };

  // ── Loading state ─────────────────────────────────────────────────────────
  if (actionLoading) {
    return (
      <Dialog open={open} maxWidth="sm" fullWidth>
        <DialogContent>
          <Box
            display="flex"
            flexDirection="column"
            alignItems="center"
            justifyContent="center"
            minHeight={300}
            gap={2}
          >
            <CircularProgress size={48} />
            <Typography variant="h6" fontWeight={600}>
              Running XAI analysis…
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Processing{" "}
              {selectedMethods.map((m) => m.toUpperCase()).join(", ")}
            </Typography>
          </Box>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        if (reason === "backdropClick") return;
        handleClose();
      }}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3, overflow: "hidden" } }}
    >
      {/* Header */}
      <DialogTitle sx={{ pb: 0, pt: 2.5, px: 3 }}>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="flex-start"
        >
          <Box>
            <Typography variant="h6" fontWeight={700} gutterBottom={false}>
              Create Explanation
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Follow these steps to generate an explanation.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Provide your model details, upload the data for which you want to
              explain its predictions, and choose how the explanation should be
              generated.
            </Typography>
          </Box>
          <IconButton onClick={handleClose} size="small" sx={{ mt: -0.5 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* Step indicator */}
        <StepIndicator currentStep={currentStep} />
      </DialogTitle>

      <DialogContent sx={{ px: 3, pt: 0 }}>
        {validationError && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            onClose={() => setValidationError("")}
          >
            {validationError}
          </Alert>
        )}

        {/* ── STEP 1: Model Bundle ─────────────────────────────────────────── */}
        {currentStep === 1 && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                Step 1 — Model bundle
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Provide information about the model you want to explain.
              </Typography>
            </Box>

            {/* Modality + Task */}
            <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
              <TextField
                select
                label="Modality"
                value={formData.modality}
                onChange={(e) =>
                  setFormData({ ...formData, modality: e.target.value as any })
                }
                size="small"
              >
                <MenuItem value="Tabular">Tabular Data</MenuItem>
                <MenuItem value="Image" disabled={!isPremium}>
                  <Box display="flex" alignItems="center" width="100%">
                    Image <PremiumBadge />
                  </Box>
                </MenuItem>
                <MenuItem value="TimeSeries" disabled={!isPremium}>
                  <Box display="flex" alignItems="center" width="100%">
                    Time Series <PremiumBadge />
                  </Box>
                </MenuItem>
                <MenuItem value="Text" disabled={!isPremium}>
                  <Box display="flex" alignItems="center" width="100%">
                    Text <PremiumBadge />
                  </Box>
                </MenuItem>
              </TextField>

              <TextField
                select
                label="Task Type"
                value={formData.task_type}
                disabled={
                  formData.modality === "Text" ||
                  formData.modality === "TimeSeries"
                }
                onChange={(e) =>
                  setFormData({ ...formData, task_type: e.target.value as any })
                }
                size="small"
              >
                <MenuItem
                  value="classification"
                  disabled={formData.modality === "TimeSeries"}
                >
                  Classification
                </MenuItem>
                <MenuItem value="regression">Regression</MenuItem>
              </TextField>
            </Box>

            {/* Premium upsell */}

            {!isPremium && (
              <Card
                sx={{
                  bgcolor: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: 2,
                }}
              >
                <CardContent
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 2,
                    p: "12px 16px !important",
                  }}
                >
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        bgcolor: "#fde68a",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#8a6d00",
                      }}
                    >
                      <CrownIcon />
                    </Box>
                    <Box>
                      <Typography
                        variant="body2"
                        fontWeight={700}
                        color="text.primary"
                      >
                        Unlock Image, Text &amp; Time Series
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Tabular explanations are free — upgrade for the rest.
                      </Typography>
                    </Box>
                  </Box>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<CrownIcon />}
                    href={PREMIUM_REQUEST_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{
                      bgcolor: "#c99a00",
                      fontWeight: 600,
                      borderRadius: 2,
                      whiteSpace: "nowrap",
                      "&:hover": { bgcolor: "#a67e00" },
                    }}
                  >
                    Buy Premium
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Prediction type */}

            {/* Prediction type */}

            {/* Prediction type */}
            {formData.task_type === "classification" &&
              formData.modality !== "TimeSeries" &&
              formData.modality !== "Text" && (
                <TextField
                  select
                  fullWidth
                  label="Prediction Type"
                  value={formData.predict_type}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      predict_type: e.target.value as any,
                    })
                  }
                  size="small"
                >
                  <MenuItem value="binary">Binary</MenuItem>
                  <MenuItem value="multiclass">Multiclass</MenuItem>
                  <MenuItem value="multilabel">Multilabel</MenuItem>
                </TextField>
              )}

            <Divider />

            {/* ── Upload: Model bundle (.pkl) — always required ─────────── */}
            <Box>
              <Typography variant="body2" fontWeight={600} mb={0.5}>
                {formData.modality === "Text"
                  ? "HuggingFace classifier bundle (.pkl)"
                  : "XAI model bundle (.pkl)"}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1}
              >
                {formData.modality === "Text"
                  ? "Export your HuggingFace text-classification model as an MXAI bundle using the encoder notebook."
                  : "Trained model + preprocessing metadata. Generate it using the MXAI notebook."}
              </Typography>
              <UploadZone
                file={files.model}
                accept={ACCEPT.model}
                label={
                  formData.modality === "Text"
                    ? "Upload classifier model bundle (.pkl)"
                    : "Upload XAI bundle (.pkl)"
                }
                hint="Expected format: .pkl"
                onChange={handleModelFile}
              />
            </Box>

            <Box>
              <Typography variant="body2" fontWeight={600} mb={0.5}>
                Cyclops Model Reference
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1}
              >
                Enter Model Id to refer cyclops model repository
              </Typography>
              <TextField
                fullWidth
                multiline
                minRows={1}
                placeholder="Model Id"
                value={formData.cyclopsModelRef}
                onChange={(e) =>
                  setFormData({ ...formData, cyclopsModelRef: e.target.value })
                }
                size="small"
              />
            </Box>
          </Stack>
        )}

        {/* ── STEP 2: Input data ───────────────────────────────────────────── */}
        {currentStep === 2 && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                Step 2 — Input data
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Provide the data for which you want to explain the model's
                predictions.
              </Typography>
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1}
              >
                {formData.modality === "Image"
                  ? "Accepted formats: .jpg, .jpeg, .png, .webp, .bmp, .tiff or a .zip archive of images"
                  : formData.modality === "TimeSeries"
                    ? "Accepted formats: .csv — must contain a date column"
                    : formData.modality === "Text"
                      ? "Accepted formats: .txt"
                      : "Accepted formats: .csv"}
              </Typography>
              <UploadZone
                file={files.dataset}
                accept={getDatasetAccept(formData.modality)}
                label={
                  formData.modality === "Image"
                    ? "Upload image or image archive"
                    : formData.modality === "Text"
                      ? "Upload input document (.txt)"
                      : "Upload input data"
                }
                hint={getDatasetHint(formData.modality)}
                onChange={handleDatasetFile}
              />
            </Box>

            {/* TimeSeries focus */}
            {formData.modality === "TimeSeries" && (
              <Card sx={{ bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <CardContent>
                  <Typography variant="body2" fontWeight={600} mb={1.5}>
                    Explain window
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    label="Focus Type"
                    value={focusType}
                    onChange={(e) => setFocusType(e.target.value as any)}
                    size="small"
                    sx={{ mb: 1.5 }}
                  >
                    <MenuItem value="latest">Latest Data</MenuItem>
                    <MenuItem value="date">Specific Date</MenuItem>
                    <MenuItem value="range">Date Range</MenuItem>
                  </TextField>
                  {focusType === "date" && (
                    <TextField
                      fullWidth
                      type="date"
                      label="Select Date"
                      size="small"
                      InputLabelProps={{ shrink: true }}
                      value={focusDate}
                      onChange={(e) => setFocusDate(e.target.value)}
                    />
                  )}
                  {focusType === "range" && (
                    <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
                      <TextField
                        type="date"
                        label="Start Date"
                        size="small"
                        InputLabelProps={{ shrink: true }}
                        value={focusStart}
                        onChange={(e) => setFocusStart(e.target.value)}
                      />
                      <TextField
                        type="date"
                        label="End Date"
                        size="small"
                        InputLabelProps={{ shrink: true }}
                        value={focusEnd}
                        onChange={(e) => setFocusEnd(e.target.value)}
                      />
                    </Box>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Tabular focus */}
            {formData.modality === "Tabular" && (
              <Card sx={{ bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <CardContent>
                  <Typography variant="body2" fontWeight={600} mb={1.5}>
                    What to explain
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    label="Explain Scope"
                    value={tabularFocusType}
                    onChange={(e) => setTabularFocusType(e.target.value as any)}
                    size="small"
                    sx={{ mb: 1.5 }}
                  >
                    <MenuItem value="latest">
                      Latest Row — explain the most recent record
                    </MenuItem>
                    <MenuItem value="index">
                      Specific Row — explain one record by position
                    </MenuItem>
                    {formData.task_type === "classification" && (
                      <MenuItem value="class_summary">
                        Class Summary — explain all classes
                      </MenuItem>
                    )}
                  </TextField>
                  {tabularFocusType === "index" && (
                    <TextField
                      fullWidth
                      type="number"
                      label="Row Index"
                      size="small"
                      helperText="0-based position of the row in your CSV"
                      value={tabularFocusIndex}
                      onChange={(e) =>
                        setTabularFocusIndex(
                          Math.max(0, parseInt(e.target.value) || 0),
                        )
                      }
                      inputProps={{ min: 0 }}
                    />
                  )}
                  {tabularFocusType === "class_summary" && (
                    <Alert severity="info" sx={{ mt: 1 }}>
                      The model will explain why it assigns each class across a
                      sample of your dataset. The target column is read
                      automatically from your model package.
                    </Alert>
                  )}
                </CardContent>
              </Card>
            )}
          </Stack>
        )}

        {/* ── STEP 3: Explanation method ───────────────────────────────────── */}
        {currentStep === 3 && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                Step 3 — Explanation method
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Choose how the explanation should be generated.
              </Typography>
            </Box>

            {/* Method cards — same picker for every modality */}
            <Box display="flex" gap={1.5} flexWrap="wrap">
              {availableMethods.map(
                ({ method, label, description, available }) => (
                  <Box
                    key={method}
                    sx={{ flex: "1 1 140px", minWidth: 130, maxWidth: 200 }}
                  >
                    <MethodCard
                      method={method}
                      label={label}
                      description={description}
                      available={available}
                      selected={selectedMethods.includes(method)}
                      recommended={recs.recommended.includes(method)}
                      badge={methodBadge(method)}
                      icon={methodIcons[method] || <ShapIcon />}
                      onToggle={() => handleMethodToggle(method)}
                    />
                  </Box>
                ),
              )}
            </Box>

            {/* Recommendation hint */}
            <Alert
              severity="info"
              icon={false}
              sx={{
                bgcolor: "#f0f7ff",
                border: "1px solid #bbdefb",
                borderRadius: 2,
              }}
            >
              <Typography variant="body2" color="primary.main">
                💡 {recs.desc}
              </Typography>
            </Alert>

            {/* Purpose description */}
            <Box>
              <Typography variant="body2" fontWeight={600} mb={0.5}>
                Explanation description
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                mb={1}
              >
                Describe what you want to understand from this explanation.
              </Typography>
              <TextField
                fullWidth
                multiline
                minRows={2}
                placeholder="e.g. Identify which features influence predictions"
                value={formData.mxai_purpose}
                onChange={(e) =>
                  setFormData({ ...formData, mxai_purpose: e.target.value })
                }
                size="small"
              />
            </Box>
          </Stack>
        )}
      </DialogContent>

      {/* Footer */}
      <DialogActions
        sx={{
          px: 3,
          py: 2,
          borderTop: "1px solid #f0f0f0",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Button
          onClick={currentStep === 1 ? handleClose : handleBack}
          color="inherit"
          sx={{ fontWeight: 500, color: "text.secondary" }}
        >
          {currentStep === 1 ? "Cancel" : "← Back"}
        </Button>

        <Box display="flex" alignItems="center" gap={2}>
          {currentStep === 3 && (
            <Typography variant="caption" color="text.disabled">
              Estimated time: ~30s–2m depending on model size.
            </Typography>
          )}

          {currentStep < 3 ? (
            <Button
              variant="contained"
              onClick={handleNext}
              sx={{ px: 3, fontWeight: 600, borderRadius: 2 }}
            >
              Next →
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={actionLoading || selectedMethods.length === 0}
              sx={{ px: 3, fontWeight: 600, borderRadius: 2, minWidth: 160 }}
            >
              {actionLoading ? (
                <CircularProgress size={20} color="inherit" />
              ) : (
                `Create Explanation`
              )}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default CreateExplanationDialog;
