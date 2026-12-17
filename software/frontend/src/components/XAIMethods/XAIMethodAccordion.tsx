import React, { useState } from "react";
import { Box, Typography, Collapse } from "@mui/material";
import { styled } from "@mui/material/styles";

interface XAIMethodAccordionProps {
  title: string;
  subtitle: string;
  methodLabel: string;
  accentColor: string;
  icon?: React.ElementType;
  iconBg?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const AccordionWrapper = styled(Box)(() => ({
  border: "1px solid #1e293b",
  borderRadius: "12px",
  overflow: "hidden",
  backgroundColor: "#ffffff",
  transition: "border-color 0.2s",
  "&:hover": { borderColor: "#1e293b" },
}));

const Trigger = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "12px 16px",
  cursor: "pointer",
  userSelect: "none",
  backgroundColor: "#1e293b",
  transition: "background 0.15s",
  "&:hover": { backgroundColor: "#ffffff" },
  "&:hover .acc-title": { color: "#1e293b" },
  "&:hover .acc-subtitle": { color: "#475569" },
  "&:hover .acc-chevron": { backgroundColor: "#e2e8f0", color: "#1e293b" },
}));

const TriggerLeft = styled(Box)(() => ({
  display: "flex",
  alignItems: "center",
  gap: "10px",
}));

const MethodPill = styled(Box, {
  shouldForwardProp: (p) => p !== "accentColor",
})<{ accentColor: string }>(({ accentColor }) => ({
  display: "inline-flex",
  alignItems: "center",
  padding: "2px 9px",
  borderRadius: "999px",
  border: `1px solid ${accentColor}44`,
  backgroundColor: `${accentColor}12`,
  color: accentColor,
  fontSize: "10px",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase" as const,
}));

const Chevron = styled(Box, {
  shouldForwardProp: (p) => p !== "open",
})<{ open: boolean }>(({ open }) => ({
  width: 22,
  height: 22,
  borderRadius: "5px",
  backgroundColor: "rgba(255,255,255,0.1)",
  display: "grid",
  placeItems: "center",
  fontSize: "11px",
  color: "rgba(255,255,255,0.7)",
  flexShrink: 0,
  transition: "transform 0.25s ease",
  transform: open ? "rotate(180deg)" : "rotate(0deg)",
}));

const Divider = styled(Box, {
  shouldForwardProp: (p) => p !== "accentColor",
})<{ accentColor: string }>(({ accentColor }) => ({
  height: "1px",
  backgroundColor: `${accentColor}20`,
}));

const XAIMethodAccordion: React.FC<XAIMethodAccordionProps> = ({
  title,
  subtitle,
  methodLabel,
  accentColor,
  icon: Icon,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <AccordionWrapper>
      <Trigger
        onClick={() => setOpen((prev) => !prev)}
        role="button"
        aria-expanded={open}
      >
        <TriggerLeft>
          <Box
            sx={{
              width: 30,
              height: 30,
              borderRadius: "7px",
              backgroundColor: "#ffffff",
              display: "grid",
              placeItems: "center",
              fontSize: "15px",
              flexShrink: 0,
            }}
          >
            {Icon ? (
              <Icon
                sx={{
                  fontSize: 20,
                  color: "#475569",
                }}
              />
            ) : (
              "◈"
            )}
          </Box>
          <Box>
            <Typography
              className="acc-title"
              sx={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#ffffff",
                lineHeight: 1.3,
              }}
            >
              {title}
            </Typography>
            <Typography
              className="acc-subtitle"
              sx={{
                fontSize: "11px",
                color: "rgba(255,255,255,0.6)",
                marginTop: "2px",
                lineHeight: 1.4,
              }}
            >
              {subtitle}
            </Typography>
          </Box>
        </TriggerLeft>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexShrink: 0,
          }}
        >
          <MethodPill accentColor={accentColor}>{methodLabel}</MethodPill>
          <Chevron open={open} className="acc-chevron">
            ▾
          </Chevron>
        </Box>
      </Trigger>

      <Collapse in={open} timeout={250} unmountOnExit={false}>
        <Divider accentColor={accentColor} />
        {children}
      </Collapse>
    </AccordionWrapper>
  );
};

export default XAIMethodAccordion;
