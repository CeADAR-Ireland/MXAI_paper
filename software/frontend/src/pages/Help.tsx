import React, { useState } from "react";
import {
  Layers3,
  Download,
  Cpu,
  Upload,
  Sparkles,
  TableProperties,
  Box,
  FileArchive,
  ArrowRight,
  ExternalLink,
  NotebookPen,
} from "lucide-react";

import step1 from "../assets/screenshots/createexplanation1.png";
import step2 from "../assets/screenshots/createexplanation2.png";
import step3 from "../assets/screenshots/createexplanation3.png";

const images = [step1, step2, step3];


async function downloadTabularNotebook() {
  try {
    const res = await fetch(tabularNotebookUrl);
    if (!res.ok) throw new Error(`${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tabular_model_training_template.ipynb";
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    alert(
      "Could not download notebook. Ensure tabular_model_training_template.ipynb is in src/assets/notebooks/",
    );
  }
}

function downloadNotebook(typeId: string) {
  if (typeId === "tabular") {
    downloadTabularNotebook();
  } 
}

// ── XAI type definitions ──────────────────────────────────────────────────────
const XAI_TYPES = [
  {
    id: "tabular",
    label: "Tabular",
    Icon: TableProperties,
    methods: ["SHAP", "LIME"],
    supportedModels: "XGBoost, CatBoost, LightGBM, sklearn",
    status: "available",
    description: "Scikit-learn classification & regression models",
    howItWorks: {
      title: "How the tabular encoder works",
      intro:
        "One notebook handles any tabular dataset and any sklearn model type. Edit the CONFIG block at the top, run all cells — the notebook auto-detects column types, builds a standard preprocessor pipeline, trains your chosen model, and produces a verified .pkl bundle.",
      steps: [
        {
          icon: "1",
          title: "Edit the CONFIG block only",
          body: "Set your dataset path, target column, task type (regression or classification), any ID columns to drop, and your chosen model. Every other cell runs automatically — you don't touch anything else.",
        },
        {
          icon: "2",
          title: "Auto column detection",
          body: "The notebook detects categorical vs numerical columns automatically from dtypes. Object/category columns get OneHotEncoded. Numeric columns get StandardScaled. Everything goes through a single ColumnTransformer pipeline.",
        },
        {
          icon: "3",
          title: "Train and evaluate",
          body: "The model is trained on the preprocessed data. For regression you get R², RMSE and MAE. For classification you get accuracy and a full classification report. Check these before downloading.",
        },
        {
          icon: "4",
          title: "Verify and download",
          body: "The last cell loads the saved .pkl and runs assertions on every required key. It also tests inference on one raw sample end-to-end. Only download if all checks pass.",
        },
      ],
      notes: [
        "Edit only Section 2 (CONFIG). The notebook has ready-made config blocks for all 4 example datasets — Flight, House, Loan, and Telco Churn — as copy-paste examples.",
        "Always use OneHotEncoder for categoricals, never LabelEncoder. SHAP and LIME need OHE feature names to produce trustworthy explanations.",
        "Drop all ID columns before training (e.g. flight number, customer ID). The notebook has a DROP_COLUMNS config for this.",
        "The bundle always saves 100 rows of preprocessed training data as background_data. This is what shap_tabular.py uses for its expected value baseline — do not remove it.",
        "The preprocessor (ColumnTransformer) is saved as a single object. At inference time the XAI service calls preprocessor.transform(X_raw) — one call, no manual column ordering needed.",
      ],
    },
    requirements: [
      {
        id: 1,
        level: "required",
        title: "Set data_type to exactly 'tabular'",
        body: "The loader uses this string to route the bundle to shap_tabular.py and lime_tabular.py. Any other value sends it to the wrong pipeline.",
        good: `"data_type": "tabular"`,
        bad: `"data_type": "table"   # ❌ unrecognised`,
      },
      {
        id: 2,
        level: "required",
        title: "Save the full preprocessor, not separate scaler + encoders",
        body: "The XAI service calls preprocessor.transform(X_raw) as a single step. If you save a separate scaler and label_encoders dict instead, the service has no way to apply them in the correct order.",
        good: `"preprocessor": fitted_column_transformer`,
        bad: `"scaler": scaler,\n"label_encoders": {...}  # ❌ separate objects — service can't use these`,
      },
      {
        id: 3,
        level: "required",
        title: "Use OneHotEncoder for categorical columns",
        body: "SHAP and LIME assign one value per feature. With LabelEncoder, airline becomes a single int column — SHAP can't tell whether the contribution came from Indigo vs Vistara.",
        good: `OneHotEncoder(\n    drop='first',\n    sparse_output=False,\n    handle_unknown='ignore'\n)`,
        bad: `LabelEncoder()  # ❌ collapses all categories into one column`,
      },
      {
        id: 4,
        level: "required",
        title: "Include metadata.task_type",
        body: "shap_tabular.py checks this to decide whether to use LinearExplainer vs TreeExplainer and whether SHAP output means predicted value change (regression) or log-odds (classification).",
        good: `"metadata": {\n    "task_type": "regression"      # or "classification"\n}`,
        bad: `# ❌ Missing task_type: service falls back to KernelExplainer`,
      },
      {
        id: 5,
        level: "required",
        title: "Include metadata.feature_names (post-OHE)",
        body: "These are the column names after OneHotEncoding. SHAP waterfall plots and LIME bar charts use these as axis labels.",
        good: `feature_names = preprocessor.get_feature_names_out().tolist()\n# e.g. ['duration', 'days_left', 'airline_AirAsia', ...]`,
        bad: `"feature_names": ["airline", "duration"]  # ❌ pre-OHE names\n"feature_names": []                       # ❌ empty`,
      },
      {
        id: 6,
        level: "required",
        title: "Include background_data (100 preprocessed rows)",
        body: "SHAP's LinearExplainer and KernelExplainer both need a background dataset to compute expected values.",
        good: `bg_idx = np.random.choice(len(X_train_transformed), 100, replace=False)\n"background_data": X_train_transformed[bg_idx]  # shape (100, n_features)`,
        bad: `# ❌ Missing background_data:\n# LinearExplainer raises: background must be provided`,
      },
      {
        id: 7,
        level: "required",
        title: "Drop ID and leakage columns before training",
        body: "High-cardinality ID columns get encoded and trained on, causing the model to partially memorise IDs. SHAP will assign importance to them, producing misleading explanations.",
        good: `DROP_COLUMNS = ["flight", "customerID"]\ndf = df.drop(columns=DROP_COLUMNS)`,
        bad: `# ❌ Keeping 'flight' col: 1561 unique values\n# SHAP reports flight number as top feature — meaningless`,
      },
      {
        id: 8,
        level: "best-practice",
        title: "Save with joblib, not pickle",
        body: "sklearn objects serialise more efficiently and safely with joblib. pickle can produce silent numerical differences across sklearn versions.",
        good: `import joblib\njoblib.dump(model_package, "my_model.pkl")`,
        bad: `import pickle\npickle.dump(model_package, f)  # ❌ less safe for sklearn objects`,
      },
      {
        id: 9,
        level: "best-practice",
        title: "Run the Section 12 validation cell before downloading",
        body: "The notebook's last cell reloads the .pkl and tests inference on one raw sample end-to-end.",
        good: `assert "model"           in loaded\nassert "preprocessor"    in loaded\nassert "background_data" in loaded\nassert "task_type"       in loaded["metadata"]\nprint("✅ Package is valid and ready!")`,
        bad: null,
      },
    ],
    schema: [
      { key: "model", required: true, note: "fitted sklearn model object" },
      { key: "preprocessor", required: true, note: "fitted ColumnTransformer" },
      { key: "data_type", required: true, note: '"tabular"' },
      {
        key: "background_data",
        required: true,
        note: "np.ndarray shape (100, n_features) — preprocessed",
      },
      {
        key: "metadata.task_type",
        required: true,
        note: '"regression" | "classification"',
      },
      {
        key: "metadata.model_class",
        required: true,
        note: '"LinearRegression" | "RandomForestClassifier" | ...',
      },
      {
        key: "metadata.feature_names",
        required: true,
        note: "list[str] — post-OHE column names",
      },
      {
        key: "metadata.target_column",
        required: true,
        note: "target col name string",
      },
      {
        key: "metadata.original_columns",
        required: true,
        note: "list[str] — pre-OHE column names",
      },
      {
        key: "metadata.categorical_columns",
        required: true,
        note: "list[str]",
      },
      { key: "metadata.numerical_columns", required: true, note: "list[str]" },
      {
        key: "metadata.sklearn_version",
        required: true,
        note: "sklearn.__version__",
      },
      {
        key: "metadata.num_classes",
        required: false,
        note: "int — classification only, None for regression",
      },
      {
        key: "metadata.class_labels",
        required: false,
        note: 'list[str] e.g. ["Rejected", "Approved"]',
      },
      {
        key: "metadata.drop_columns",
        required: false,
        note: "list[str] — columns excluded before training",
      },
      {
        key: "metadata.created_at",
        required: false,
        note: "ISO datetime string",
      },
    ],
  },
];

// ── CSS-in-JS design tokens matching the HTML template ─────────────────────
const T = {
  bg: "#f6f7fb",
  panel: "#ffffff",
  line: "#e7e8ee",
  text: "#171923",
  muted: "#5f6472",
  muted2: "#8e93a3",
  blue: "#3b82f6",
  blue2: "#eff6ff",
  pill: "#4b5568",
  radius: "0px", // flat corners = template aesthetic
  shadow: "0 10px 24px rgba(15,23,42,.06)",
};

const methodColors: Record<string, [string, string]> = {
  SHAP: ["#eff6ff", "#2563eb"],
  LIME: ["#f0fdf4", "#16a34a"],
};

// ── Sub-components ────────────────────────────────────────────────────────────
function MethodPill({ method }: { method: string }) {
  const [bg, color] = methodColors[method] || ["#f1f5f9", "#475569"];
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        background: bg,
        color,
        padding: "3px 9px",
        borderRadius: 999,
        border: `1px solid ${color}22`,
      }}
    >
      {method}
    </span>
  );
}

function CodeBlock({ code, isGood }: { code: string; isGood: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      style={{
        position: "relative",
        background: isGood ? "#f0f9ff" : "#fff5f5",
        border: `1px solid ${isGood ? "#bae6fd" : "#fecaca"}`,
        marginTop: 10,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 7,
          left: 10,
          fontSize: 10,
          fontWeight: 800,
          color: isGood ? "#0369a1" : "#dc2626",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
        }}
      >
        {isGood ? "✓ Correct" : "✗ Avoid"}
      </span>
      <button
        onClick={() => {
          navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        style={{
          position: "absolute",
          top: 5,
          right: 8,
          background: "none",
          border: "none",
          fontSize: 11,
          color: "#94a3b8",
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        {copied ? "copied" : "copy"}
      </button>
      <pre
        style={{
          margin: 0,
          padding: "26px 14px 12px",
          fontSize: 12,
          fontFamily: "'Fira Mono', 'Cascadia Code', monospace",
          color: isGood ? "#0c4a6e" : "#991b1b",
          overflowX: "auto",
          whiteSpace: "pre",
        }}
      >
        {code}
      </pre>
    </div>
  );
}

function RequirementRow({ req }: { req: any }) {
  const [open, setOpen] = useState(false);
  const isReq = req.level === "required";
  return (
    <div style={{ borderBottom: `1px solid ${T.line}` }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: "100%",
          background: "none",
          border: "none",
          padding: "14px 20px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            width: 24,
            height: 24,
            background: isReq ? "#171923" : "#e2e8f0",
            color: isReq ? "#fff" : "#5f6472",
            fontSize: 11,
            fontWeight: 800,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            fontFamily: "inherit",
          }}
        >
          {req.id}
        </span>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: T.text }}>
          {req.title}
        </span>
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            background: isReq ? "#171923" : T.blue2,
            color: isReq ? "#fff" : T.blue,
            padding: "3px 10px",
            flexShrink: 0,
          }}
        >
          {isReq ? "Required" : "Best Practice"}
        </span>
        <span style={{ color: T.muted2, fontSize: 10, fontWeight: 700 }}>
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div style={{ padding: "0 20px 20px 58px" }}>
          <p
            style={{
              margin: "0 0 6px",
              fontSize: 13,
              color: "#475569",
              lineHeight: 1.65,
            }}
          >
            {req.body}
          </p>
          <CodeBlock code={req.good} isGood={true} />
          {req.bad && <CodeBlock code={req.bad} isGood={false} />}
        </div>
      )}
    </div>
  );
}

function HowItWorksPanel({ info }: { info: any }) {
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        padding: 20,
        marginBottom: 14,
      }}
    >
      <div
        style={{
          fontSize: 14,
          fontWeight: 800,
          color: T.text,
          marginBottom: 4,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
        }}
      >
        {info.title}
      </div>
      <p
        style={{
          margin: "0 0 18px",
          fontSize: 14,
          color: "#2e3441",
          lineHeight: 1.65,
          maxWidth: 860,
        }}
      >
        {info.intro}
      </p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        {info.steps.map((step: any) => (
          <div
            key={step.icon}
            style={{
              background: T.bg,
              border: `1px solid ${T.line}`,
              padding: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  background: T.text,
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {step.icon}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>
                {step.title}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "#475569",
                lineHeight: 1.65,
              }}
            >
              {step.body}
            </p>
          </div>
        ))}
      </div>
      <div
        style={{
          background: "#fefce8",
          border: "1px solid #fef08a",
          padding: "12px 16px",
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: "#713f12",
            marginBottom: 8,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          ⚠ Things to know
        </div>
        {info.notes.map((note: string, i: number) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 8,
              marginBottom: i < info.notes.length - 1 ? 6 : 0,
            }}
          >
            <span
              style={{
                fontSize: 11,
                color: "#92400e",
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              —
            </span>
            <span style={{ fontSize: 13, color: "#78350f", lineHeight: 1.65 }}>
              {note}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Section 01 — Modality Selector ────────────────────────────────────────────
function ModalityCards() {
  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          01
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Select data type
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Choose the type of data your model uses to load the appropriate
            encoder configuration.
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 18,
          marginLeft: 54,
        }}
      >
        {XAI_TYPES.map((type) => {
          const Icon = type.Icon;
          return (
            <div
              key={type.id}
              style={{
                background: "#fff",
                border: `1.5px solid ${T.line}`,
                borderRadius: T.radius,
                padding: "20px",
                textAlign: "left",
                minHeight: 196,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  background: "#f3f4f7",
                  border: "1px solid #eceef4",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <Icon size={24} strokeWidth={1.8} color={T.muted} />
              </div>

              <h3
                style={{
                  margin: "0 0 10px",
                  fontSize: 22,
                  fontWeight: 800,
                  color: T.text,
                }}
              >
                {type.label}
              </h3>

              <div
                style={{
                  fontSize: 11,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#333947",
                  fontWeight: 800,
                  marginBottom: 4,
                }}
              >
                Supported models
              </div>

              <div
                style={{
                  color: "#303644",
                  fontSize: 13,
                  minHeight: 36,
                  marginBottom: 10,
                }}
              >
                {type.supportedModels}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {type.methods.map((m) => (
                  <span
                    key={m}
                    style={{
                      fontSize: 11,
                      color: "white",
                      background: T.pill,
                      padding: "4px 10px",
                      borderRadius: 999,
                    }}
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
// ── Section 02 — Download Notebooks ──────────────────────────────────────────
function DownloadSection() {
  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          02
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Download encoder notebook
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Use the Colab notebook to package your model into an XAI-ready{" "}
            <code
              style={{
                background: "#f1f5f9",
                padding: "1px 5px",
                fontSize: 14,
              }}
            >
              .pkl
            </code>{" "}
            bundle.
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 18,
          marginLeft: 54,
        }}
      >
        {XAI_TYPES.map((type) => {
          const Icon = type.Icon;
          return (
            <div
              key={type.id}
              style={{
                border: `1px solid ${T.line}`,
                padding: 18,
                background: "#fff",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 16,
                  fontWeight: 800,
                  fontSize: 18,
                }}
              >
                <Icon size={20} strokeWidth={1.8} color={T.muted} />
                <span>{type.label}</span>
                <div
                  style={{
                    display: "flex",
                    gap: 4,
                    marginLeft: "auto",
                    flexWrap: "wrap",
                  }}
                >
                  {type.methods.map((m) => (
                    <MethodPill key={m} method={m} />
                  ))}
                </div>
              </div>
              <div style={{ fontSize: 13, color: T.muted, marginBottom: 14 }}>
                {type.description}
              </div>
              <button
                onClick={() => downloadNotebook(type.id)}
                style={{
                  width: "100%",
                  border: `1px solid #bfc5d2`,
                  background: "#fff",
                  padding: "11px 14px",
                  fontSize: 14,
                  color: "#4b5563",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontWeight: 600,
                }}
              >
                <ExternalLink size={16} strokeWidth={1.8} color="#4b5563" />
                <span>Download Colab Notebook</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── Section 03 — Generate .pkl ────────────────────────────────────────────────
function GenerateSection() {
  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          03
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Generate{" "}
            <code style={{ fontSize: 32, background: "none" }}>.pkl</code>{" "}
            bundle
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Run the notebook to generate the{" "}
            <code
              style={{
                background: "#f1f5f9",
                padding: "1px 5px",
                fontSize: 14,
              }}
            >
              .pkl
            </code>{" "}
            bundle required for explanations. Make sure all required metadata
            fields are filled in before generating.
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.1fr 0.9fr",
          gap: 28,
          marginLeft: 54,
          alignItems: "center",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 14,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              fontWeight: 800,
              marginBottom: 18,
            }}
          >
            Execution steps
          </div>
          <div
            style={{ display: "grid", gap: 16, fontSize: 15, color: "#2a3040" }}
          >
            {[
              "Load your original trained model into the Jupyter notebook.",
              "Update the CONFIG block with your dataset path, target column, and model type.",
              "Run all cells to generate the encoded .pkl bundle.",
              "Download the generated .pkl file.",
            ].map((step, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "24px 1fr",
                  gap: 14,
                  alignItems: "start",
                }}
              >
                <div style={{ fontWeight: 800, color: T.muted2, fontSize: 13 }}>
                  {i + 1}
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.6 }}>{step}</div>
              </div>
            ))}
          </div>
        </div>
        <div
          style={{
            background: "#fff",
            border: `1px solid ${T.line}`,
            boxShadow: T.shadow,
            padding: 28,
            minHeight: 190,
            display: "grid",
            placeItems: "center",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginBottom: 16,
                textAlign: "center",
              }}
            >
              Generate <code>.pkl</code> Bundle
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 14,
                textAlign: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <Box size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  Model
                </div>
              </div>
              <ArrowRight size={20} strokeWidth={1.8} color={T.muted2} />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <Cpu size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  Encoder
                </div>
              </div>
              <ArrowRight size={20} strokeWidth={1.8} color={T.muted2} />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <FileArchive size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  <code>.pkl</code> bundle
                </div>
              </div>
            </div>
            <div
              style={{
                marginTop: 14,
                textAlign: "center",
                color: "#404655",
                fontSize: 13,
              }}
            >
              Run the encoder to generate the <code>.pkl</code> bundle required
              by MXAI.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Section 04 — Upload ───────────────────────────────────────────────────────
function UploadSection() {
  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          04
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Upload{" "}
            <code style={{ fontSize: 32, background: "none" }}>.pkl</code>{" "}
            bundle
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Upload your encoded{" "}
            <code
              style={{
                background: "#f1f5f9",
                padding: "1px 5px",
                fontSize: 14,
              }}
            >
              .pkl
            </code>{" "}
            bundle to the MXAI UI to start generating explanations.{" "}
            <strong>Max file size: 250 MB</strong>
          </div>
        </div>
      </div>
      <div style={{ marginLeft: 54, textAlign: "left" }}>
        <div
          style={{
            background: "#fff",
            border: `1px solid ${T.line}`,
            boxShadow: T.shadow,
            padding: 28,
            maxWidth: 520,
            display: "grid",
            placeItems: "center",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                marginBottom: 16,
                textAlign: "center",
              }}
            >
              Upload <code>.pkl</code> Bundle to MXAI
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 20,
                textAlign: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <FileArchive size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  <code>.pkl</code> bundle
                </div>
              </div>
              <ArrowRight size={20} strokeWidth={1.8} color={T.muted2} />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <Upload size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  Upload
                </div>
              </div>
              <ArrowRight size={20} strokeWidth={1.8} color={T.muted2} />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 72,
                }}
              >
                <Sparkles size={28} strokeWidth={1.8} color={T.muted} />
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                  MXAI
                </div>
              </div>
            </div>
            <div
              style={{
                marginTop: 14,
                textAlign: "center",
                color: "#404655",
                fontSize: 13,
              }}
            >
              Push your bundle to the MXAI UI for instant explainability
              generation.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Section 05 — Run Explanation ─────────────────────────────────────────────
function RunSection() {
  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          05
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Run explanation
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Fill out the required input fields, then click{" "}
            <strong>Create Explanation</strong> to generate results.
          </div>
        </div>
      </div>
      <div style={{ marginLeft: 54 }}>
        <div
          style={{
            background: "#f8f9fb",
            border: "1px solid #e5e7eb",
            borderRadius: 12,
            padding: 16,
            marginBottom: 18,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 16,
            }}
          >
            {images.map((img, i) => (
              <div
                key={i}
                style={{
                  background: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: 10,
                  overflow: "hidden",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
                }}
              >
                <img
                  src={img}
                  alt={`Step ${i + 1}`}
                  style={{
                    width: "100%",
                    display: "block",
                    filter: "grayscale(100%)",
                  }}
                />
                <div
                  style={{
                    padding: "8px 10px",
                    fontSize: 13,
                    color: "#4b5563",
                    borderTop: "1px solid #f0f0f0",
                    textAlign: "center",
                    fontWeight: 500,
                  }}
                >
                  Step {i + 1}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 16,
          }}
        >
          {[
            {
              head: "Feature Importance",
              content: (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 8,
                    height: 70,
                  }}
                >
                  {[32, 76, 56, 18, 64].map((h, i) => (
                    <div
                      key={i}
                      style={{
                        width: 32,
                        height: h,
                        background: [
                          "#dadde5",
                          "#9ca3af",
                          "#c9ccd5",
                          "#ececf1",
                          "#a8afb9",
                        ][i],
                      }}
                    />
                  ))}
                </div>
              ),
            },
          ].map(({ head, content }) => (
            <div
              key={head}
              style={{ border: `1px solid ${T.line}`, background: "#fff" }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: "#2c3140",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  padding: "11px 14px",
                  borderBottom: `1px solid ${T.line}`,
                }}
              >
                {head}
              </div>
              <div
                style={{
                  padding: 16,
                  height: 104,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                {content}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Section 06 — Interactive Bundle Reference (new, from our XAI knowledge) ──
function BundleReferenceSection({ activeType, tab, setTab, switchType }: any) {
  const current = XAI_TYPES.find((t) => t.id === activeType)!;
  const hasHowItWorks = !!current.howItWorks;
  const tabs: [string, string][] = [
    ...(hasHowItWorks
      ? [["how-it-works", "How it works"] as [string, string]]
      : []),
    ["requirements", "Requirements"],
    ["schema", "Bundle Schema"],
  ];

  return (
    <section
      style={{ borderTop: `1px solid ${T.line}`, padding: "28px 0 36px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 1fr",
          gap: 14,
          alignItems: "start",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            color: T.text,
            fontSize: 20,
            paddingTop: 6,
          }}
        >
          06
        </div>
        <div>
          <h2
            style={{
              fontSize: 38,
              lineHeight: 1.08,
              margin: "0 0 6px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Bundle reference
          </h2>
          <div style={{ fontSize: 16, color: "#2e3441" }}>
            Detailed requirements and schema for each{" "}
            <code
              style={{
                background: "#f1f5f9",
                padding: "1px 5px",
                fontSize: 14,
              }}
            >
              .pkl
            </code>{" "}
            bundle type.
          </div>
        </div>
      </div>

      <div style={{ marginLeft: 54 }}>
        {/* Type selector */}
        <div
          style={{
            display: "flex",
            gap: 0,
            marginBottom: 20,
            borderBottom: `1px solid ${T.line}`,
          }}
        >
          {XAI_TYPES.map((type) => {
            const isActive = activeType === type.id;
            const Icon = type.Icon;
            return (
              <button
                key={type.id}
                onClick={() => switchType(type.id)}
                style={{
                  background: "none",
                  border: "none",
                  borderBottom: `2px solid ${isActive ? T.blue : "transparent"}`,
                  padding: "10px 20px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontSize: 13,
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? T.blue : T.muted,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Icon size={15} strokeWidth={1.8} />
                <span>{type.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stats row */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
            marginBottom: 16,
          }}
        >
          {[
            {
              label: "Required fields",
              count: current.requirements.filter(
                (r: any) => r.level === "required",
              ).length,
              color: T.text,
            },
            {
              label: "Best practices",
              count: current.requirements.filter(
                (r: any) => r.level === "best-practice",
              ).length,
              color: T.muted,
            },
            {
              label: "Required bundle keys",
              count: current.schema.filter((s: any) => s.required).length,
              color: T.blue,
            },
          ].map((s) => (
            <div
              key={s.label}
              style={{
                background: "#fff",
                border: `1px solid ${T.line}`,
                padding: "12px 16px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 26, fontWeight: 800, color: s.color }}>
                {s.count}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: T.muted2,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  fontWeight: 700,
                  marginTop: 2,
                }}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* Download CTA */}
        <div
          style={{
            background: T.blue2,
            border: `1px solid #bfdbfe`,
            padding: "12px 16px",
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            gap: 12,
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#1d4ed8",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                marginBottom: 2,
              }}
            >
              {current.label} — {current.methods.join(", ")}
            </div>
            <div style={{ fontSize: 13, color: "#3b82f6" }}>
              Download the Colab encoder, run it with your data, upload the .pkl
              to MXAI.
            </div>
          </div>
          <button
            onClick={() => downloadNotebook(current.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: T.text,
              color: "#fff",
              border: "none",
              padding: "9px 16px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              flexShrink: 0,
            }}
          >
            ↓ Colab Encoder Notebook
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: 0,
            background: "#e2e8f0",
            padding: 3,
            marginBottom: 14,
          }}
        >
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              style={{
                flex: 1,
                padding: "8px 0",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                fontSize: 13,
                fontWeight: 700,
                background: tab === id ? "#fff" : "transparent",
                color: tab === id ? T.text : T.muted,
                boxShadow: tab === id ? "0 1px 2px rgba(0,0,0,0.07)" : "none",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "how-it-works" && hasHowItWorks && (
          <HowItWorksPanel info={current.howItWorks} />
        )}

        {tab === "requirements" && (
          <div
            style={{
              background: "#fff",
              border: `1px solid ${T.line}`,
              overflow: "hidden",
            }}
          >
            {current.requirements.map((req: any) => (
              <RequirementRow key={req.id} req={req} />
            ))}
          </div>
        )}

        {tab === "schema" && (
          <div
            style={{
              background: "#fff",
              border: `1px solid ${T.line}`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "10px 20px",
                background: T.bg,
                borderBottom: `1px solid ${T.line}`,
                display: "grid",
                gridTemplateColumns: "2fr 90px 1fr",
                gap: 8,
              }}
            >
              {["Key", "Required", "Value / notes"].map((h) => (
                <div
                  key={h}
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    color: T.muted2,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  {h}
                </div>
              ))}
            </div>
            {current.schema.map((row: any, i: number) => (
              <div
                key={row.key}
                style={{
                  padding: "11px 20px",
                  borderBottom:
                    i < current.schema.length - 1
                      ? `1px solid ${T.bg}`
                      : "none",
                  display: "grid",
                  gridTemplateColumns: "2fr 90px 1fr",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <code
                  style={{
                    fontSize: 12,
                    color: T.blue,
                    background: T.blue2,
                    padding: "2px 7px",
                    fontFamily: "'Fira Mono', monospace",
                  }}
                >
                  {row.key}
                </code>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: row.required ? T.text : T.muted2,
                  }}
                >
                  {row.required ? "✓ yes" : "optional"}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: T.muted,
                    fontFamily: "'Fira Mono', monospace",
                  }}
                >
                  {row.note}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Footer note */}
        <div
          style={{
            marginTop: 14,
            padding: "12px 16px",
            background: T.bg,
            border: `1px solid ${T.line}`,
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
          }}
        >
          <NotebookPen
            size={16}
            strokeWidth={1.8}
            color={T.muted}
            style={{ flexShrink: 0, marginTop: 1 }}
          />
          <p
            style={{ margin: 0, fontSize: 12, color: T.muted, lineHeight: 1.6 }}
          >
            The <strong>Tabular</strong> encoder is loaded from{" "}
            <code
              style={{
                fontSize: 11,
                background: "#f1f5f9",
                padding: "1px 4px",
              }}
            >
              src/assets/notebooks/tabular_model_training_template.ipynb
            </code>{" "}
            — place the file there before deploying.
          </p>
        </div>
      </div>
    </section>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function ModelPackagingGuide() {
  const [activeType, setActiveType] = useState("tabular");
  const [tab, setTab] = useState("how-it-works");

  function switchType(typeId: string) {
    setActiveType(typeId);
    const t = XAI_TYPES.find((x) => x.id === typeId);
    setTab(t?.howItWorks ? "how-it-works" : "requirements");
  }

  const WORKFLOW_STEPS: {
    Icon: React.ComponentType<any>;
    label: string;
    step: string;
  }[] = [
    { Icon: Layers3, label: "Select data\ntype", step: "01" },
    { Icon: Download, label: "Download\nnotebook", step: "02" },
    { Icon: Cpu, label: "Generate .pkl\nbundle", step: "03" },
    { Icon: Upload, label: "Upload .pkl\nbundle", step: "04" },
    { Icon: Sparkles, label: "Run\nexplanation", step: "05" },
  ];

  return (
    <div
      style={{
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        background: T.bg,
        color: T.text,
        lineHeight: 1.4,
      }}
    >
      <div
        style={{
          background: T.panel,
          border: `1px solid ${T.line}`,
          boxShadow: T.shadow,
          minHeight: "100vh",
        }}
      >
        <main style={{ padding: "28px 44px 56px" }}>
          {/* Hero */}
          <h1
            style={{
              fontSize: 60,
              lineHeight: 1.02,
              letterSpacing: "-0.03em",
              margin: "0 0 16px",
              fontWeight: 800,
            }}
          >
            Multimodal XAI User Guide
          </h1>
          <div
            style={{
              maxWidth: 980,
              fontSize: 16,
              color: "#222633",
              marginBottom: 40,
            }}
          >
            <p style={{ margin: "0 0 10px" }}>
              Unlock black-box models using our unified{" "}
              <code
                style={{
                  background: "#f1f5f9",
                  padding: "1px 5px",
                  fontSize: 14,
                }}
              >
                .pkl
              </code>{" "}
              bundle workflow. MXAI Core supports tabular data with
              industry-standard attribution methods (SHAP and LIME).
            </p>
            <p style={{ margin: 0 }}>
              To use MXAI, models must be uploaded as encoded{" "}
              <code
                style={{
                  background: "#f1f5f9",
                  padding: "1px 5px",
                  fontSize: 14,
                }}
              >
                .pkl
              </code>{" "}
              bundles. This format standardizes the model, input data, and
              metadata, allowing the system to correctly interpret the model and
              generate reliable, consistent explanations.
            </p>
          </div>

          {/* 5-step stepper */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5,1fr)",
              alignItems: "start",
              gap: 14,
              margin: "10px 0 34px",
            }}
          >
            {WORKFLOW_STEPS.map((s, i) => (
              <div
                key={s.step}
                style={{
                  position: "relative",
                  textAlign: "center",
                  paddingTop: 10,
                }}
              >
                {i < WORKFLOW_STEPS.length - 1 && (
                  <div
                    style={{
                      position: "absolute",
                      top: 28,
                      left: "58%",
                      width: "84%",
                      height: 1,
                      background: "#d9dce6",
                      zIndex: 0,
                    }}
                  />
                )}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    margin: "0 auto 10px",
                    background: "#fff",
                    border: `1px solid ${T.line}`,
                    display: "grid",
                    placeItems: "center",
                    position: "relative",
                    zIndex: 1,
                    boxShadow: "0 2px 8px rgba(15,23,42,.04)",
                  }}
                >
                  <s.Icon size={18} strokeWidth={1.8} color={T.muted} />
                </div>
                <div
                  style={{
                    fontSize: 10,
                    color: T.muted2,
                    textTransform: "uppercase",
                    letterSpacing: ".08em",
                    marginBottom: 4,
                    fontWeight: 700,
                  }}
                >
                  Step {s.step}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#222633",
                    lineHeight: 1.3,
                    whiteSpace: "pre-line",
                  }}
                >
                  {s.label}
                </div>
              </div>
            ))}
          </div>

          {/* Sections */}
          <ModalityCards />
          <DownloadSection />
          <GenerateSection />
          <UploadSection />
          <RunSection />
          <BundleReferenceSection
            activeType={activeType}
            tab={tab}
            setTab={setTab}
            switchType={switchType}
          />
        </main>
      </div>
    </div>
  );
}