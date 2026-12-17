import { useState } from "react";
import {
  ImageIcon,
  Activity,
  TableProperties,
  FileText,
  Download,
  Database,
  FlaskConical,
  Info,
} from "lucide-react";

import type {
  DesignTokens,
  SampleModality,
  SampleModel,
} from "../types/samplePage";

const logistic_regression_loan = "/models/tabular/logistic_regression_loan.pkl";
const linear_regression_loan = "/models/tabular/linear_regression_loan.pkl";
const test_loan_data = "/datasets/test_loan.csv";

// ── Design tokens ─────────────────────────────────────────────────────────

const T: DesignTokens = {
  bg: "#f8fafc",
  panel: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  line: "#e2e8f0",
  shadow: "0 1px 3px rgba(0,0,0,0.06)",
};

// ── Static data ───────────────────────────────────────────────────────────

const MODALITIES: SampleModality[] = [
  { id: "all", label: "All", icon: FlaskConical },
  {
    id: "tabular",
    label: "Tabular",
    icon: TableProperties,
    color: "#0891b2",
    bg: "#ecfeff",
  }
];

const SAMPLES: SampleModel[] = [

  // ── Tabular ────────────────────────────────────────────────────────────
  {
    name: "Linear Classification - Loan data",
    modality: "tabular",
    arch: "Binary",
    task: "Classification",
    xaiMethods: ["SHAP", "LIME"],
    source: "UCI ML Repository",
    bundleSize: "23.4 KB",
    description:
      "XGBoost on UCI German Credit dataset. SHAP waterfall plots show per-applicant feature contributions for regulatory audits.",
    tags: ["Finance", "Credit", "Binary"],
    modelDownloadUrl: logistic_regression_loan,
    hasDataset: true,
    datasetDownloadUrl: test_loan_data,
  },

  {
    name: "Linear regression - loan",
    modality: "tabular",
    arch: "Ridge Regression",
    task: "Regression",
    xaiMethods: ["SHAP", "LIME"],
    source: "Huggingface",
    bundleSize: "< 1 MB",
    description:
      "Ridge regression on California Housing. A minimal starter bundle to validate your MXAI upload pipeline end-to-end.",
    tags: ["Housing", "Regression", "Starter"],
    modelDownloadUrl: linear_regression_loan,
    datasetDownloadUrl: test_loan_data,
    hasDataset: true,
  }
];

// ── Sub-components ────────────────────────────────────────────────────────

interface MethodBadgeProps {
  method: string;
}
function MethodBadge({ method }: MethodBadgeProps) {
  const map: Record<string, [string, string]> = {
    SHAP: ["#eff6ff", "#2563eb"],
    LIME: ["#f0fdf4", "#16a34a"],
    GradCAM: ["#faf5ff", "#7c3aed"],
  };
  const [bg, color] = map[method] ?? ["#f1f5f9", "#475569"];
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        background: bg,
        color,
        padding: "2px 8px",
        borderRadius: 20,
        letterSpacing: "0.02em",
      }}
    >
      {method}
    </span>
  );
}

interface TagBadgeProps {
  tag: string;
}
function TagBadge({ tag }: TagBadgeProps) {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 500,
        background: "#f1f5f9",
        color: "#475569",
        padding: "2px 7px",
        borderRadius: 20,
        border: `1px solid ${T.line}`,
      }}
    >
      {tag}
    </span>
  );
}

interface ModalityPipProps {
  id: string;
}
function ModalityPip({ id }: ModalityPipProps) {
  const m = MODALITIES.find((x) => x.id === id);
  if (!m || id === "all" || !m.color || !m.bg) return null;
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        background: m.bg,
        color: m.color,
        padding: "2px 9px",
        borderRadius: 20,
      }}
    >
      {m.label}
    </span>
  );
}

interface ModelCardProps {
  model: SampleModel;
}
function ModelCard({ model }: ModelCardProps) {
  return (
    <div
      style={{
        background: T.panel,
        border: `1px solid ${T.line}`,
        padding: "20px 22px",
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 15, fontWeight: 700, color: T.text }}>
              {model.name}
            </span>
            <ModalityPip id={model.modality} />
          </div>
          <span style={{ fontSize: 12, color: T.muted }}>
            {model.arch} &nbsp;·&nbsp; {model.task}
          </span>
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            background: "#f8fafc",
            color: T.muted,
            border: `1px solid ${T.line}`,
            padding: "3px 10px",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {model.bundleSize}
        </span>
      </div>

      <p style={{ fontSize: 13, color: "#334155", lineHeight: 1.6, margin: 0 }}>
        {model.description}
      </p>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {model.xaiMethods.map((m) => (
          <MethodBadge key={m} method={m} />
        ))}
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {model.tags.map((t) => (
          <TagBadge key={t} tag={t} />
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: 12,
          borderTop: `1px solid ${T.line}`,
          gap: 8,
        }}
      >
        <div
          style={{
            fontSize: 12,
            color: T.muted,
            display: "flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <Database size={12} strokeWidth={1.8} />
          {model.source}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {model.hasDataset && (
            <a
              href={model.datasetDownloadUrl}
              download
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "#475569",
                background: "#f1f5f9",
                border: `1px solid ${T.line}`,
                padding: "5px 12px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
                textDecoration: "none",
              }}
            >
              <Database size={12} strokeWidth={1.8} /> Dataset
            </a>
          )}
          <a
            href={model.modelDownloadUrl}
            target="_blank"
            download
            rel="noopener noreferrer"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#ffffff",
              background: T.text,
              border: `1px solid ${T.text}`,
              padding: "5px 14px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 5,
              textDecoration: "none",
            }}
          >
            <Download size={12} strokeWidth={2} /> .pkl bundle
          </a>
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function SamplesPage() {
  const [activeModality, setActiveModality] = useState<string>("all");

  const filtered: SampleModel[] =
    activeModality === "all"
      ? SAMPLES
      : SAMPLES.filter((m) => m.modality === activeModality);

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
            Sample Models &amp; Datasets
          </h1>
          <div
            style={{
              maxWidth: 720,
              fontSize: 15,
              color: "#334155",
              marginBottom: 32,
              lineHeight: 1.6,
            }}
          >
            <p style={{ margin: "0 0 8px" }}>
              Download pre-packaged{" "}
              <code
                style={{
                  background: "#f1f5f9",
                  padding: "1px 5px",
                  fontSize: 13,
                }}
              >
                .pkl
              </code>{" "}
              bundles and example input datasets to explore MXAI explanations
              using ready-to-use examples.
            </p>
            <p style={{ margin: 0 }}>
              Each bundle is fully encoded and upload-ready. Select a modality
              to filter, or browse all.
            </p>
          </div>

          {/* Info strip */}
          <div
            style={{
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              padding: "12px 18px",
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              marginBottom: 40,
            }}
          >
            <Info
              size={15}
              strokeWidth={2}
              color="#2563eb"
              style={{ marginTop: 1, flexShrink: 0 }}
            />
            <p
              style={{
                fontSize: 13,
                color: "#1e40af",
                margin: 0,
                lineHeight: 1.6,
              }}
            >
              All bundles are pre-generated using the MXAI Colab encoder — no
              notebook setup required. To retrain or customise, use the encoder
              notebooks in the <strong>User Guide</strong>.
            </p>
          </div>

          {/* ── Models section ── */}
          <section style={{ marginBottom: 52 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                marginBottom: 18,
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    margin: "0 0 4px",
                  }}
                >
                  Sample models
                </h2>
                <p style={{ fontSize: 14, color: T.muted, margin: 0 }}>
                  {filtered.length} bundle{filtered.length !== 1 ? "s" : ""}{" "}
                  available
                </p>
              </div>

              {/* Modality filter */}
              <div
                style={{
                  display: "flex",
                  gap: 0,
                  border: `1px solid ${T.line}`,
                  background: "#f8fafc",
                  padding: 3,
                }}
              >
                {MODALITIES.map((mod) => {
                  const isActive = activeModality === mod.id;
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      onClick={() => setActiveModality(mod.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 14px",
                        fontSize: 12,
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? "#ffffff" : T.muted,
                        background: isActive ? T.text : "transparent",
                        border: "none",
                        cursor: "pointer",
                      }}
                    >
                      <Icon size={13} strokeWidth={isActive ? 2.2 : 1.8} />
                      {mod.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                gap: 14,
              }}
            >
              {filtered.map((m) => (
                <ModelCard key={m.name} model={m} />
              ))}
            </div>

            {/* <div style={{ marginTop: 16, padding: "12px 18px", background: "#f8fafc", border: `1px solid ${T.line}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <CheckCircle2 size={15} strokeWidth={2} color="#16a34a" />
                <span style={{ fontSize: 13, color: "#334155" }}>All bundles validated against the current MXAI pkl schema contract.</span>
              </div>
              <button style={{ fontSize: 12, fontWeight: 600, color: T.text, background: T.panel, border: `1px solid ${T.line}`, padding: "6px 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                <ExternalLink size={12} strokeWidth={2} /> View Colab notebooks
              </button>
            </div> */}
          </section>

          {/* ── Datasets section ── */}
          {/* <section style={{ marginBottom: 52 }}>
            <div style={{ marginBottom: 18 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 4px" }}>Optional datasets</h2>
              <p style={{ fontSize: 14, color: T.muted, margin: 0 }}>
                Companion datasets referenced by sample models. You can also bring your own data in the accepted formats below.
              </p>
            </div>

            <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.06em" }}>ACCEPTED FORMATS</span>
              {[".csv", ".xlsx", ".xls", ".json", ".parquet"].map(f => (
                <span key={f} style={{ fontSize: 11, fontWeight: 600, background: "#f1f5f9", color: "#475569", padding: "2px 8px", border: `1px solid ${T.line}` }}>{f}</span>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {DATASETS.map(ds => <DatasetRow key={ds.name} ds={ds} />)}
            </div>

            <div style={{ marginTop: 12, padding: "10px 16px", background: "#f8fafc", border: `1px solid ${T.line}`, display: "flex", gap: 8, alignItems: "flex-start" }}>
              <Info size={14} strokeWidth={2} color="#94a3b8" style={{ flexShrink: 0, marginTop: 1 }} />
              <p style={{ fontSize: 12, color: T.muted, margin: 0, lineHeight: 1.6 }}>
                Datasets from external sources (UCI, Kaggle, Open-Meteo) are redistributed under their respective open licences. See each source for terms of use.
              </p>
            </div>
          </section> */}

          {/* Footer */}
          {/* <div style={{ borderTop: `1px solid ${T.line}`, paddingTop: 24 }}>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              This project has received funding from the European Union's Horizon Europe research and innovation programme under grant agreement nº 101070930.
            </span>
          </div> */}
        </main>
      </div>
    </div>
  );
}
