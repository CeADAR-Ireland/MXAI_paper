import { useState } from "react";

const STEPS: Step[] = [
  {
    id: 1,
    tag: "REQUIRED",
    title: "Use the correct top-level keys",
    description:
      "Your .pkl bundle must use model_state_dict (not 'model') as the key for weights. The loader checks this key specifically to trigger offline reconstruction.",
    code: `data_to_save = {
    "model_state_dict": model.state_dict(),  # ✅ NOT "model"
    "model_config":     model.config.to_dict(),
    "processor_config": processor.to_dict(),
    "data_type":        "image",
    "model_type":       "pytorch",
    "class_labels":     {int(k): v for k, v in model.config.id2label.items()},
}`,
    bad: `# ❌ This will fail — loader won't find the weights
data_to_save = { "model": model.state_dict() }`,
    impact: "critical",
  },
  {
    id: 2,
    tag: "REQUIRED",
    title: "Include preprocessing in metadata",
    description:
      "The validator explicitly checks for metadata.preprocessing. Missing this key causes readiness_score: 0.4 and the model will be rejected before any explanation runs.",
    code: `"metadata": {
    "labels": {int(k): v for k, v in model.config.id2label.items()},
    "input_size": [224, 224],
    "preprocessing": {           # ✅ validator requires this key
        "mean":             [0.485, 0.456, 0.406],
        "std":              [0.229, 0.224, 0.225],
        "input_size":       [224, 224],
        "normalize_to_0_1": True,
    },
}`,
    bad: `# ❌ Missing preprocessing — validator will reject this
"metadata": {
    "labels": {...},
    "framework": "pytorch"
}`,
    impact: "critical",
  },
  {
    id: 3,
    tag: "REQUIRED",
    title: "Use integer keys for class labels",
    description:
      "shap_image.py calls class_labels.get(class_idx) where class_idx is an integer. If your keys are strings, the lookup silently fails and labels show as 'class_0', 'class_1' etc.",
    code: `# ✅ Integer keys
"class_labels": {int(k): v for k, v in model.config.id2label.items()}

# Result: {0: 'No Finding', 1: 'Cardiomegaly', 2: 'Edema'}`,
    bad: `# ❌ String keys — lookups will fail silently
"class_labels": model.config.id2label
# Result: {'0': 'No Finding', '1': 'Cardiomegaly'}`,
    impact: "critical",
  },
  {
    id: 4,
    tag: "REQUIRED",
    title: "Include model_config for offline reconstruction",
    description:
      "The backend has no internet access in production. model_config allows ResNetConfig.from_dict() to reconstruct the architecture without downloading from HuggingFace Hub.",
    code: `"model_config": model.config.to_dict(),  # ✅ full architecture spec

# The loader does this internally:
# config = ResNetConfig.from_dict(model_config)
# model  = AutoModelForImageClassification.from_config(config)
# model.load_state_dict(model_state_dict)`,
    bad: `# ❌ Without model_config, loader raises:
# "model_state_dict found but model_config is missing"`,
    impact: "critical",
  },
  {
    id: 5,
    tag: "BEST PRACTICE",
    title: "Call model.eval() before saving",
    description:
      "Saving weights while the model is in training mode means dropout and batch norm behave differently at inference time. Always switch to eval mode first.",
    code: `model.eval()   # ✅ disable dropout + set batchnorm to inference mode

with open("model.pkl", "wb") as f:
    pickle.dump(data_to_save, f)`,
    bad: `# ❌ Saving in training mode — inconsistent inference results
# model is in train() mode by default after from_pretrained()
with open("model.pkl", "wb") as f:
    pickle.dump(data_to_save, f)`,
    impact: "warning",
  },
  {
    id: 6,
    tag: "BEST PRACTICE",
    title: "Verify the bundle before downloading",
    description:
      "Run these assertions in Colab after saving to catch issues before uploading to the backend. Saves time debugging failed validation.",
    code: `with open("model.pkl", "rb") as f:
    check = pickle.load(f)

assert "model_state_dict" in check,             "missing model_state_dict"
assert "model_config"     in check,             "missing model_config"
assert "preprocessing"    in check["metadata"], "missing metadata.preprocessing"
assert "labels"           in check["metadata"], "missing metadata.labels"
assert isinstance(list(check["class_labels"].keys())[0], int), "keys must be int"

print("✅ Bundle verified — safe to download")`,
    bad: null,
    impact: "warning",
  },
  {
    id: 7,
    tag: "INFO",
    title:
      "Use partition explainer for block-style heatmaps, gradient for smooth",
    description:
      "The explainer type affects visualization quality. Partition works with any callable (wrapper function OK). Gradient needs the real PyTorch model object — never pass a wrapper function.",
    code: `# partition — black box, works with wrapper, gives blocky heatmap
"config": { "explainer": "partition", "top_k": 3 }

# gradient — white box, needs real model, gives smooth pixel-level heatmap
"config": { "explainer": "gradient", "top_k": 3 }`,
    bad: `# ❌ gradient explainer with wrapper function
shap.GradientExplainer(predict_wrapper, X)
# Raises: <class 'function'> is not currently a supported model type!`,
    impact: "info",
  },
];

const BUNDLE_SCHEMA = [
  {
    key: "model_state_dict",
    type: "dict",
    required: true,
    note: "model.state_dict()",
  },
  {
    key: "model_config",
    type: "dict",
    required: true,
    note: "model.config.to_dict()",
  },
  {
    key: "processor_config",
    type: "dict",
    required: false,
    note: "processor.to_dict()",
  },
  { key: "data_type", type: "string", required: true, note: '"image"' },
  { key: "model_type", type: "string", required: true, note: '"pytorch"' },
  { key: "class_labels", type: "dict", required: true, note: "{int: str}" },
  { key: "metadata.labels", type: "dict", required: true, note: "{int: str}" },
  {
    key: "metadata.preprocessing",
    type: "dict",
    required: true,
    note: "mean, std, input_size",
  },
  {
    key: "metadata.input_size",
    type: "list",
    required: false,
    note: "[224, 224]",
  },
];

const impactStyles = {
  critical: {
    dot: "#ef4444",
    bg: "rgba(239,68,68,0.08)",
    border: "rgba(239,68,68,0.2)",
    tagBg: "rgba(239,68,68,0.15)",
    tagColor: "#ef4444",
  },
  warning: {
    dot: "#f59e0b",
    bg: "rgba(245,158,11,0.08)",
    border: "rgba(245,158,11,0.2)",
    tagBg: "rgba(245,158,11,0.15)",
    tagColor: "#f59e0b",
  },
  info: {
    dot: "#3b82f6",
    bg: "rgba(59,130,246,0.08)",
    border: "rgba(59,130,246,0.2)",
    tagBg: "rgba(59,130,246,0.15)",
    tagColor: "#3b82f6",
  },
};

function CodeBlock({ code, label, isGood }: { code: string; label: string; isGood: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div style={{ marginTop: 8 }}>
      {label && (
        <div
          style={{
            fontSize: 10,
            fontFamily: "monospace",
            color: isGood ? "#4ade80" : "#f87171",
            marginBottom: 4,
            letterSpacing: "0.05em",
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          position: "relative",
          background: "#0d1117",
          borderRadius: 8,
          border: `1px solid ${isGood === false ? "rgba(248,113,113,0.2)" : "rgba(255,255,255,0.06)"}`,
        }}
      >
        <button
          onClick={copy}
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            background: "rgba(255,255,255,0.07)",
            border: "none",
            borderRadius: 4,
            color: "#9ca3af",
            fontSize: 11,
            padding: "3px 8px",
            cursor: "pointer",
            fontFamily: "monospace",
          }}
        >
          {copied ? "✓" : "copy"}
        </button>
        <pre
          style={{
            margin: 0,
            padding: "14px 16px",
            fontSize: 12,
            lineHeight: 1.7,
            color: "#e2e8f0",
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            overflowX: "auto",
            whiteSpace: "pre",
          }}
        >
          {code}
        </pre>
      </div>
    </div>
  );
}
type Impact = "critical" | "warning" | "info";
interface Step {
  id: number;
  tag: string;
  title: string;
  description: string;
  code: string;
  bad: string | null;
  impact: Impact;
}
function StepCard({ step, isOpen, onToggle }: { step: Step; isOpen: boolean; onToggle: () => void }) {
  const s = impactStyles[step.impact];
  return (
    <div
      style={{
        border: `1px solid ${isOpen ? s.border : "rgba(255,255,255,0.07)"}`,
        borderRadius: 10,
        overflow: "hidden",
        transition: "border-color 0.2s",
        background: isOpen ? s.bg : "rgba(255,255,255,0.02)",
      }}
    >
      <button
        onClick={onToggle}
        style={{
          width: "100%",
          background: "none",
          border: "none",
          padding: "14px 18px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: 12,
          textAlign: "left",
        }}
      >
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: s.dot,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: 11,
            fontFamily: "monospace",
            background: s.tagBg,
            color: s.tagColor,
            padding: "2px 7px",
            borderRadius: 4,
            letterSpacing: "0.06em",
            flexShrink: 0,
          }}
        >
          {step.tag}
        </span>
        <span
          style={{
            flex: 1,
            fontSize: 13,
            fontWeight: 600,
            color: "#f1f5f9",
            letterSpacing: "-0.01em",
          }}
        >
          {step.title}
        </span>
        <span
          style={{
            color: "#64748b",
            fontSize: 14,
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s",
          }}
        >
          ▾
        </span>
      </button>

      {isOpen && (
        <div style={{ padding: "0 18px 18px" }}>
          <p
            style={{
              margin: "0 0 12px",
              fontSize: 13,
              color: "#94a3b8",
              lineHeight: 1.6,
            }}
          >
            {step.description}
          </p>
          <CodeBlock code={step.code} label="✅ CORRECT" isGood={true} />
          {step.bad && (
            <CodeBlock code={step.bad} label="❌ INCORRECT" isGood={false} />
          )}
        </div>
      )}
    </div>
  );
}

export default function ModelPackagingGuide() {
  const [openSteps, setOpenSteps] = useState(new Set([1]));
  const [activeTab, setActiveTab] = useState("steps");

  const toggle = (id: number) => {
    setOpenSteps((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const expandAll = () => setOpenSteps(new Set(STEPS.map((s) => s.id)));
  const collapseAll = () => setOpenSteps(new Set());

  const critical = STEPS.filter((s) => s.impact === "critical").length;
  const warnings = STEPS.filter((s) => s.impact === "warning").length;

  return (
    <div
      style={{
        fontFamily: "'Inter', system-ui, sans-serif",
        background: "#0a0e1a",
        minHeight: "100vh",
        padding: "32px 24px",
        color: "#f1f5f9",
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "linear-gradient(135deg, #6366f1, #3b82f6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
              }}
            >
              ⚗️
            </div>
            <div>
              <div
                style={{
                  fontSize: 11,
                  color: "#6366f1",
                  fontFamily: "monospace",
                  letterSpacing: "0.1em",
                }}
              >
                PROJECT CYCLOPS · XAI BACKEND
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                }}
              >
                Model Packaging Guide
              </h1>
            </div>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 13,
              color: "#64748b",
              lineHeight: 1.5,
            }}
          >
            Follow these requirements to ensure your model is compatible with
            the XAI service. Missing any required field will cause validation to
            fail.
          </p>
        </div>

        {/* Stats bar */}
        <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
          {[
            {
              label: "Required",
              count: critical,
              color: "#ef4444",
              bg: "rgba(239,68,68,0.1)",
            },
            {
              label: "Best Practice",
              count: warnings,
              color: "#f59e0b",
              bg: "rgba(245,158,11,0.1)",
            },
            {
              label: "Info",
              count: 1,
              color: "#3b82f6",
              bg: "rgba(59,130,246,0.1)",
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                flex: 1,
                background: item.bg,
                border: `1px solid ${item.color}30`,
                borderRadius: 8,
                padding: "10px 14px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 22, fontWeight: 700, color: item.color }}>
                {item.count}
              </div>
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: 4,
            marginBottom: 20,
            background: "rgba(255,255,255,0.04)",
            borderRadius: 8,
            padding: 4,
          }}
        >
          {["steps", "schema"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1,
                padding: "7px 0",
                borderRadius: 6,
                border: "none",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                background:
                  activeTab === tab ? "rgba(99,102,241,0.25)" : "transparent",
                color: activeTab === tab ? "#a5b4fc" : "#475569",
                transition: "all 0.15s",
              }}
            >
              {tab === "steps" ? "📋 Requirements" : "🗂 Bundle Schema"}
            </button>
          ))}
        </div>

        {activeTab === "steps" && (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginBottom: 12,
              }}
            >
              {([
                ["Expand all", expandAll],
                ["Collapse all", collapseAll],
              ] as [string, () => void][]).map(([label, fn]) => (
                <button
                  key={label}
                  onClick={fn}
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 6,
                    color: "#64748b",
                    fontSize: 11,
                    padding: "4px 10px",
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {STEPS.map((step) => (
                <StepCard
                  key={step.id}
                  step={step}
                  isOpen={openSteps.has(step.id)}
                  onToggle={() => toggle(step.id)}
                />
              ))}
            </div>
          </>
        )}

        {activeTab === "schema" && (
          <div
            style={{
              background: "rgba(255,255,255,0.02)",
              border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: 10,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "12px 18px",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
                display: "grid",
                gridTemplateColumns: "2fr 1fr 80px 1fr",
                gap: 8,
              }}
            >
              {["Key", "Type", "Required", "Notes"].map((h) => (
                <div
                  key={h}
                  style={{
                    fontSize: 10,
                    color: "#475569",
                    fontFamily: "monospace",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {h}
                </div>
              ))}
            </div>
            {BUNDLE_SCHEMA.map((row, i) => (
              <div
                key={row.key}
                style={{
                  padding: "11px 18px",
                  borderBottom:
                    i < BUNDLE_SCHEMA.length - 1
                      ? "1px solid rgba(255,255,255,0.04)"
                      : "none",
                  display: "grid",
                  gridTemplateColumns: "2fr 1fr 80px 1fr",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <code
                  style={{
                    fontSize: 12,
                    color: "#a5b4fc",
                    background: "rgba(99,102,241,0.1)",
                    padding: "2px 6px",
                    borderRadius: 4,
                  }}
                >
                  {row.key}
                </code>
                <span
                  style={{
                    fontSize: 12,
                    color: "#64748b",
                    fontFamily: "monospace",
                  }}
                >
                  {row.type}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: row.required ? "#ef4444" : "#22c55e",
                    background: row.required
                      ? "rgba(239,68,68,0.1)"
                      : "rgba(34,197,94,0.1)",
                    padding: "2px 7px",
                    borderRadius: 4,
                    textAlign: "center",
                  }}
                >
                  {row.required ? "required" : "optional"}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "#475569",
                    fontFamily: "monospace",
                  }}
                >
                  {row.note}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            marginTop: 24,
            padding: "12px 16px",
            background: "rgba(99,102,241,0.06)",
            border: "1px solid rgba(99,102,241,0.15)",
            borderRadius: 8,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 16 }}>💡</span>
          <span style={{ fontSize: 12, color: "#64748b", lineHeight: 1.5 }}>
            Use the provided Colab template — it handles all required keys
            automatically and runs assertions before download.
          </span>
        </div>
      </div>
    </div>
  );
}
