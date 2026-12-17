import React, { useEffect, useState } from "react";
import { Box, Grid, CircularProgress } from "@mui/material";
import { styled, keyframes } from "@mui/material/styles";
import ExplanationLegend from "../MethodsLegends";
// ─── Animations ────────────────────────────────────────────────────────────

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to   { opacity: 1; transform: translateY(0); }
`;

// ─── Tokens ────────────────────────────────────────────────────────────────

const T = {
  text: "#0f172a",
  textSub: "#475569",
  textDim: "#94a3b8",
  border: "#e2e8f0",
  borderHi: "#cbd5e1",
  accent: "#2563eb",
  accentBg: "#eff6ff",
  green: "#16a34a",
  greenBg: "#f0fdf4",
  amber: "#d97706",
  mono: "'JetBrains Mono', 'Fira Code', monospace",
  sans: "'DM Sans', system-ui, sans-serif",
};

// ─── Styled components ─────────────────────────────────────────────────────

const Root = styled(Box)(() => ({
  background: "transparent",
  color: T.text,
  fontFamily: T.sans,
}));

const Header = styled(Box)(() => ({
  padding: "1.5rem 2rem 1.25rem",
  borderBottom: `1px solid ${T.border}`,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "1rem",
  flexWrap: "wrap",
  animation: `${fadeUp} 0.35s ease both`,
}));

const Badge = styled("span")<{ variant?: "blue" | "green" | "default" }>(
  ({ variant = "default" }) => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    fontFamily: T.mono,
    fontSize: "0.62rem",
    fontWeight: 600,
    letterSpacing: "0.06em",
    padding: "3px 9px",
    borderRadius: 5,
    border: `1px solid ${variant === "blue" ? "#bfdbfe" : variant === "green" ? "#bbf7d0" : T.border}`,
    color:
      variant === "blue" ? T.accent : variant === "green" ? T.green : T.textSub,
    background:
      variant === "blue"
        ? T.accentBg
        : variant === "green"
          ? T.greenBg
          : "transparent",
  }),
);

const Dot = styled("span")<{ color?: string }>(({ color = T.green }) => ({
  width: 5,
  height: 5,
  borderRadius: "50%",
  background: color,
  display: "inline-block",
}));

const HeaderStat = styled(Box)(() => ({
  textAlign: "center",
  padding: "0.4rem 1.1rem",
  borderLeft: `1px solid ${T.border}`,
}));

const StatNum = styled("div")<{ color?: string }>(({ color = T.text }) => ({
  fontFamily: T.mono,
  fontSize: "1.3rem",
  fontWeight: 700,
  color,
  lineHeight: 1,
  marginBottom: 3,
}));

const StatLbl = styled("div")(() => ({
  fontFamily: T.mono,
  fontSize: "0.58rem",
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: T.textDim,
}));

const Section = styled(Box)<{ delay?: number }>(({ delay = 0 }) => ({
  padding: "1.75rem 2rem",
  borderBottom: `1px solid ${T.border}`,
  animation: `${fadeUp} 0.4s ease both`,
  animationDelay: `${delay}ms`,
}));

const SectionHead = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  gap: 10,
  marginBottom: "1.25rem",
}));

const SectionNum = styled("span")(() => ({
  fontFamily: T.mono,
  fontSize: "0.58rem",
  color: T.textDim,
  border: `1px solid ${T.border}`,
  borderRadius: 4,
  padding: "1px 6px",
  letterSpacing: "0.04em",
}));

const SectionTitle = styled("span")(() => ({
  fontSize: "0.72rem",
  fontWeight: 600,
  color: T.textSub,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
}));

const SectionRule = styled("span")(() => ({
  flex: 1,
  height: 1,
  background: T.border,
}));

// Card wraps the header + scrollable image body
const ChartCard = styled(Box)(() => ({
  border: `1px solid ${T.border}`,
  borderRadius: 10,
  overflow: "hidden",
  background: "#fff",
  transition: "box-shadow 0.2s, border-color 0.2s",
  "&:hover": {
    borderColor: T.borderHi,
    boxShadow: "0 4px 20px rgba(0,0,0,0.07)",
  },
}));

// Styled header bar — the "fixed" part of every card
const CardHeader = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  px: 1.5,
  padding: "0.6rem 1rem 0.6rem 0",
  background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
  borderBottom: `1px solid ${T.border}`,
  // blue left accent strip
  borderLeft: `3px solid ${T.accent}`,
  position: "sticky",
  top: 0,
  zIndex: 2,
}));

const CardHeaderLeft = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  gap: 8,
  paddingLeft: 10,
}));

const CardHeaderDot = styled("span")(() => ({
  width: 7,
  height: 7,
  borderRadius: "50%",
  background: T.accent,
  boxShadow: `0 0 0 3px ${T.accentBg}`,
  flexShrink: 0,
  display: "inline-block",
}));

const CardFilename = styled("span")(() => ({
  fontFamily: T.mono,
  fontSize: "0.65rem",
  fontWeight: 600,
  color: T.textSub,
}));

const CardHeaderRight = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  gap: 4,
}));

// Action buttons in the card header
const CardBtn = styled("button")(() => ({
  background: "none",
  border: `1px solid ${T.border}`,
  borderRadius: 4,
  color: T.textDim,
  padding: "2px 8px",
  fontSize: "0.6rem",
  fontFamily: T.mono,
  cursor: "pointer",
  lineHeight: 1.6,
  transition: "color 0.15s, border-color 0.15s, background 0.15s",
  "&:hover": {
    color: T.accent,
    borderColor: "#bfdbfe",
    background: T.accentBg,
  },
}));

// Scrollable image body
const CardBody = styled(Box)<{ cardHeight?: number }>(
  ({ cardHeight = 320 }) => ({
    height: cardHeight,
    overflowY: "auto",
    overflowX: "hidden",
  }),
);

const ChartImg = styled("img")(() => ({
  width: "100%",
  display: "block",
  minHeight: "max-content",
}));

// Timestamp badge inside card header for waterfalls
const WfBadge = styled("span")(() => ({
  fontFamily: T.mono,
  fontSize: "0.58rem",
  color: T.textDim,
  border: `1px solid ${T.border}`,
  borderRadius: 4,
  padding: "1px 6px",
}));

const Caption = styled(Box)(() => ({
  marginTop: "0.8rem",
  fontSize: "0.72rem",
  color: T.textDim,
  lineHeight: 1.7,
}));

const Lightbox = styled(Box)(() => ({
  position: "fixed",
  inset: 0,
  zIndex: 9999,
  background: "rgba(15,23,42,0.88)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backdropFilter: "blur(6px)",
  cursor: "zoom-out",
  animation: `${fadeUp} 0.15s ease both`,
}));

const MetaStrip = styled(Box)(() => ({
  display: "flex",
  border: `1px solid ${T.border}`,
  borderRadius: 8,
  overflow: "hidden",
  marginBottom: "1.25rem",
}));

const MetaStat = styled(Box)(() => ({
  flex: 1,
  padding: "1rem 1.25rem",
  borderRight: `1px solid ${T.border}`,
  "&:last-child": { borderRight: "none" },
}));

const MetaVal = styled("div")<{ color?: string }>(({ color = T.text }) => ({
  fontFamily: T.mono,
  fontSize: "1.5rem",
  fontWeight: 700,
  color,
  lineHeight: 1,
  marginBottom: 4,
}));

const MetaKey = styled("div")(() => ({
  fontFamily: T.mono,
  fontSize: "0.6rem",
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: T.textDim,
}));

const InsightTable = styled(Box)(() => ({
  border: `1px solid ${T.border}`,
  borderRadius: 8,
  overflow: "hidden",
}));

const InsightRow = styled(Box)(() => ({
  display: "grid",
  gridTemplateColumns: "150px 1fr",
  borderBottom: `1px solid ${T.border}`,
  "&:last-child": { borderBottom: "none" },
  "&:hover": { background: "#f8fafc" },
  transition: "background 0.1s",
}));

const InsightKey = styled(Box)(() => ({
  fontFamily: T.mono,
  fontSize: "0.6rem",
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  color: T.textDim,
  padding: "0.8rem 1rem",
  borderRight: `1px solid ${T.border}`,
  display: "flex",
  alignItems: "center",
  background: "#f8fafc",
}));

const InsightVal = styled(Box)(() => ({
  padding: "0.8rem 1rem",
  display: "flex",
  alignItems: "center",
  gap: 6,
  flexWrap: "wrap",
}));

const Tag = styled("span")<{ variant?: "blue" | "green" | "default" }>(
  ({ variant = "default" }) => ({
    fontFamily: T.mono,
    fontSize: "0.67rem",
    padding: "2px 8px",
    borderRadius: 4,
    border: `1px solid ${variant === "blue" ? "#bfdbfe" : variant === "green" ? "#bbf7d0" : T.border}`,
    color:
      variant === "blue" ? T.accent : variant === "green" ? T.green : T.textSub,
    background:
      variant === "blue"
        ? T.accentBg
        : variant === "green"
          ? T.greenBg
          : "transparent",
  }),
);

const SubText = styled("span")(() => ({
  fontSize: "0.7rem",
  color: T.textDim,
}));

const Empty = styled(Box)(() => ({
  height: 160,
  border: `1px dashed ${T.border}`,
  borderRadius: 8,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: T.textDim,
  fontSize: "0.78rem",
}));

// ─── Helpers ───────────────────────────────────────────────────────────────

const cleanUrl = (url: string) => {
  if (!url) return url;
  if (url.includes("/v0/upload/file/")) return url;
  const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4001/api";
  const filePath = url.split("/xai-data/")[1]?.split("?")[0];
  return filePath ? `${apiBase}/v0/upload/file/${filePath}` : url;
};

const findByName = (result: any[], name: string) =>
  result.find((f) => f.file_name?.includes(name))?.url;

const fmt = (v: any) => {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.join(", ") || "—";
  if (typeof v === "number")
    return Number.isInteger(v) ? v.toString() : v.toFixed(3);
  return String(v);
};

// ─── SHead ─────────────────────────────────────────────────────────────────

const SHead = ({ n, label }: { n: string; label: string }) => (
  <SectionHead>
    <SectionNum>{n}</SectionNum>
    <SectionTitle>{label}</SectionTitle>
    <SectionRule />
  </SectionHead>
);

// ─── ImgCard ───────────────────────────────────────────────────────────────
// filename    — shown in the card header (e.g. "shap_time_overlay.png")
// label       — optional extra badge in header (e.g. "t−3" for waterfalls)
// cardHeight  — scrollable image area height in px (default 320)

interface ImgCardProps {
  src: string;
  alt?: string;
  filename: string;
  label?: React.ReactNode;
  cardHeight?: number;
}

const ImgCard = ({
  src,
  alt,
  filename,
  label,
  cardHeight = 320,
}: ImgCardProps) => {
  const [lightbox, setLightbox] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <ChartCard>
        {/* ── Fixed header — always visible ─────────────── */}
        <CardHeader
          sx={{ borderBottom: collapsed ? "none" : `1px solid ${T.border}` }}
        >
          <CardHeaderLeft>
            <CardHeaderDot />
            <CardFilename>{filename}</CardFilename>
            {label && <WfBadge>{label}</WfBadge>}
          </CardHeaderLeft>

          <CardHeaderRight>
            <CardBtn onClick={() => setLightbox(true)}>⤢ fullscreen</CardBtn>
            <CardBtn onClick={() => setCollapsed((prev) => !prev)}>
              {collapsed ? "▼ show" : "▲ hide"}
            </CardBtn>
          </CardHeaderRight>
        </CardHeader>

        {/* ── Scrollable image body — hidden when collapsed ── */}
        {!collapsed && (
          <CardBody cardHeight={cardHeight}>
            <ChartImg src={src} alt={alt || ""} />
          </CardBody>
        )}
      </ChartCard>

      {/* Lightbox */}
      {lightbox && (
        <Lightbox onClick={() => setLightbox(false)}>
          <img
            src={src}
            style={{
              maxWidth: "90vw",
              maxHeight: "88vh",
              borderRadius: 10,
              objectFit: "contain",
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </Lightbox>
      )}
    </>
  );
};

// ─── Main component ────────────────────────────────────────────────────────

const ShapTimeSeriesExplanation = ({ explanation }: any) => {
  const result: any[] = explanation?.resources?.result || [];

  const overlayUrl = cleanUrl(findByName(result, "shap_time_overlay"));
  const importanceUrl = cleanUrl(findByName(result, "shap_importance"));
  const summaryUrl = cleanUrl(findByName(result, "shap_summary"));
  const waterfalls = result
    .filter((f: any) => f.file_name?.includes("waterfall"))
    .sort((a: any, b: any) => a.file_name.localeCompare(b.file_name));

  const metadataUrl = cleanUrl(findByName(result, "metadata.json"));
  const [meta, setMeta] = useState<any>(null);
  const [metaLoading, setMetaLoading] = useState(true);

  useEffect(() => {
    if (!metadataUrl) {
      setMetaLoading(false);
      return;
    }
    fetch(metadataUrl)
      .then((r) => r.json())
      .then((d) => {
        setMeta(d);
        setMetaLoading(false);
      })
      .catch(() => setMetaLoading(false));
  }, [metadataUrl]);

  const fe = meta?.feature_engineering || {};

  return (
    <Root>
      {/* ── Page header ────────────────────────────────── */}
      <Header>
        <Box>
          <Box sx={{ display: "flex", gap: 0.75, mb: 0.75, flexWrap: "wrap" }}>
            <Badge variant="green">
              <Dot />
              SHAP · TIMESERIES
            </Badge>
            {meta?.model_type && (
              <Badge variant="blue">{meta.model_type.toUpperCase()}</Badge>
            )}
            {meta?.explainer_type && <Badge>{meta.explainer_type}</Badge>}
          </Box>
          <Box
            sx={{
              fontSize: "1.15rem",
              fontWeight: 700,
              color: T.text,
              letterSpacing: "-0.02em",
            }}
          >
            Explanation Results
          </Box>
          <Box sx={{ fontSize: "0.75rem", color: T.textDim, mt: 0.3 }}>
            SHAP attribution — feature influence across time
          </Box>
        </Box>

        {meta && (
          <Box sx={{ display: "flex", alignItems: "stretch" }}>
            {meta.num_samples && (
              <HeaderStat>
                <StatNum>{meta.num_samples}</StatNum>
                <StatLbl>samples</StatLbl>
              </HeaderStat>
            )}
            {meta.num_features && (
              <HeaderStat>
                <StatNum color={T.accent}>{meta.num_features}</StatNum>
                <StatLbl>features</StatLbl>
              </HeaderStat>
            )}
            {meta.explained_samples && (
              <HeaderStat>
                <StatNum color={T.green}>{meta.explained_samples}</StatNum>
                <StatLbl>explained</StatLbl>
              </HeaderStat>
            )}
            {meta.base_value !== undefined && (
              <HeaderStat>
                <StatNum color={T.amber}>
                  {Number(meta.base_value).toFixed(2)}
                </StatNum>
                <StatLbl>base value</StatLbl>
              </HeaderStat>
            )}
          </Box>
        )}
      </Header>

      {/* ── Legend ─────────────────────────────────────── */}
      <Section delay={25}>
        <ExplanationLegend
          method="shap"
          modality="timeseries"
          taskType="regression"
        />
      </Section>

      {/* ── 01 Feature Influence Over Time ─────────────── */}
      <Section delay={50}>
        <SHead n="01" label="Feature Influence Over Time" />
        {overlayUrl ? (
          <ImgCard
            src={overlayUrl}
            alt="SHAP temporal overlay"
            filename="shap_time_overlay.png"
            cardHeight={400}
          />
        ) : (
          <Empty>No time overlay available</Empty>
        )}
        <Caption>
          Each subplot shows one feature's SHAP value day by day. Above zero →
          pushed prediction higher. Below zero → pulled it lower.
        </Caption>
      </Section>

      {/* ── 02 Global Feature Importance ───────────────── */}
      <Section delay={100}>
        <SHead n="02" label="Global Feature Importance" />

        {importanceUrl && (
          <Box sx={{ mb: summaryUrl ? 1.5 : 0 }}>
            <ImgCard
              src={importanceUrl}
              alt="Global feature importance"
              filename="shap_importance.png"
              cardHeight={320}
            />
          </Box>
        )}

        {summaryUrl && (
          <ImgCard
            src={summaryUrl}
            alt="SHAP summary beeswarm"
            filename="shap_summary.png"
            cardHeight={320}
          />
        )}

        {!importanceUrl && !summaryUrl && (
          <Empty>No importance plots available</Empty>
        )}

        <Caption>
          Mean |SHAP| across all explained samples. The beeswarm shows direction
          — pink = high feature value pushes prediction up, blue = low value
          pulls down.
        </Caption>
      </Section>

      {/* ── 03 Per-Timestamp Explanations ──────────────── */}
      {waterfalls.length > 0 && (
        <Section delay={150}>
          <SHead
            n="03"
            label={`Per-Timestamp Explanations · ${waterfalls.length} samples`}
          />
          <Grid container spacing={2}>
            {waterfalls.map((wf: any, idx: number) => (
              <Grid item xs={12} md={6} key={idx}>
                <ImgCard
                  src={cleanUrl(wf.url)}
                  alt={`Waterfall ${idx + 1}`}
                  filename={wf.file_name || `shap_waterfall_${idx + 1}.png`}
                  label={`t−${waterfalls.length - idx}`}
                  cardHeight={300}
                />
              </Grid>
            ))}
          </Grid>
          <Caption>
            Each chart shows why the model made one specific prediction. Red
            bars pushed the prediction up; blue bars pulled it down.
          </Caption>
        </Section>
      )}

      {/* ── 04 Model & Feature Configuration ───────────── */}
      <Section delay={200}>
        <SHead n="04" label="Model & Feature Configuration" />

        {metaLoading ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 2 }}>
            <CircularProgress size={15} sx={{ color: T.accent }} />
            <Box sx={{ fontSize: "0.75rem", color: T.textDim }}>
              Loading metadata…
            </Box>
          </Box>
        ) : meta ? (
          <>
            {/* Stat strip */}
            <MetaStrip>
              <MetaStat>
                <MetaVal>{fmt(meta.num_features)}</MetaVal>
                <MetaKey>total features</MetaKey>
              </MetaStat>
              <MetaStat>
                <MetaVal>{fmt(meta.num_samples)}</MetaVal>
                <MetaKey>dataset rows</MetaKey>
              </MetaStat>
              <MetaStat>
                <MetaVal color={T.green}>{fmt(meta.explained_samples)}</MetaVal>
                <MetaKey>explained rows</MetaKey>
              </MetaStat>
              <MetaStat>
                <MetaVal color={T.accent}>
                  {meta.base_value !== undefined
                    ? Number(meta.base_value).toFixed(3)
                    : "—"}
                </MetaVal>
                <MetaKey>SHAP base value</MetaKey>
              </MetaStat>
            </MetaStrip>

            {/* Insight table */}
            <InsightTable>
              <InsightRow>
                <InsightKey>Explainer</InsightKey>
                <InsightVal>
                  <Tag variant="blue">{meta.explainer_type || "—"}</Tag>
                </InsightVal>
              </InsightRow>

              <InsightRow>
                <InsightKey>Model type</InsightKey>
                <InsightVal>
                  <Tag variant="blue">{fmt(meta.model_type)}</Tag>
                </InsightVal>
              </InsightRow>

              {fe.lag_features?.length > 0 && (
                <InsightRow>
                  <InsightKey>Lag features</InsightKey>
                  <InsightVal>
                    {fe.lag_features.map((l: number) => (
                      <Tag key={l}>lag_{l}</Tag>
                    ))}
                  </InsightVal>
                </InsightRow>
              )}

              {fe.rolling_windows?.length > 0 && (
                <InsightRow>
                  <InsightKey>Rolling windows</InsightKey>
                  <InsightVal>
                    {fe.rolling_windows.map((w: number) => (
                      <Tag key={w}>
                        {w}d mean · {w}d std
                      </Tag>
                    ))}
                  </InsightVal>
                </InsightRow>
              )}

              <InsightRow>
                <InsightKey>Time features</InsightKey>
                <InsightVal>
                  <Tag variant={fe.time_features ? "green" : "default"}>
                    {fe.time_features ? "enabled" : "disabled"}
                  </Tag>
                  {fe.time_features && (
                    <SubText>
                      day_of_week · month · quarter · year · is_weekend
                    </SubText>
                  )}
                </InsightVal>
              </InsightRow>

              <InsightRow>
                <InsightKey>Cyclical encoding</InsightKey>
                <InsightVal>
                  <Tag variant={fe.cyclical_encoding ? "green" : "default"}>
                    {fe.cyclical_encoding ? "enabled" : "disabled"}
                  </Tag>
                  {fe.cyclical_encoding && (
                    <SubText>sin/cos of day_of_week and month</SubText>
                  )}
                </InsightVal>
              </InsightRow>

              {meta.explain_config && (
                <InsightRow>
                  <InsightKey>Explain scope</InsightKey>
                  <InsightVal>
                    {meta.explain_config.scope && (
                      <Tag>{meta.explain_config.scope}</Tag>
                    )}
                    {meta.explain_config.last_n && (
                      <Tag>last {meta.explain_config.last_n} rows</Tag>
                    )}
                    {meta.explain_config.background_samples && (
                      <Tag>
                        {meta.explain_config.background_samples} background
                        samples
                      </Tag>
                    )}
                  </InsightVal>
                </InsightRow>
              )}
            </InsightTable>
          </>
        ) : (
          <Box sx={{ fontSize: "0.8rem", color: T.textDim }}>
            Metadata unavailable
          </Box>
        )}
      </Section>
    </Root>
  );
};

export default ShapTimeSeriesExplanation;
