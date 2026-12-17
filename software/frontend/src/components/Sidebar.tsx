import {
  Box,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
  Divider,
  Tooltip,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import SupportIcon from "@mui/icons-material/Support";
import { useNavigate, useLocation } from "react-router-dom";
import BiotechIcon from "@mui/icons-material/Biotech";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";

import ceadarLogo from "../assets/logos/CeADARLogo.webp";

const menuItems = [
  {
    id: "explanations",
    label: "Explanations",
    icon: CheckCircleIcon,
    path: "/explanations",
    description: "Manage XAI explanations",
  },
  {
    id: "help",
    label: "User Guide",
    icon: SupportIcon,
    path: "/help",
    description: "Model packaging & usage guide",
  },
  {
    id: "sample",
    label: "Sample Models",
    icon: BiotechIcon,
    path: "/sample",
    description: "Sample model bundles and dataset to download",
  },
  {
    id: "Premium",
    label: "Buy Premium",
    icon: ShoppingCartIcon,
    path: "/buypremium",
    description: "Sample model bundles and dataset to download",
  },
];

interface SidebarProps {
  activeSection: "explanations" | "help";
}

const Sidebar = (_props: SidebarProps) => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <Box
      sx={{
        width: 230,
        flexShrink: 0,
        height: "101%",
        display: "flex",
        flexDirection: "column",
        background: "rgba(10, 18, 35, 0.97)",
        borderRight: "1px solid rgba(56,189,248,0.09)",
        backdropFilter: "blur(12px)",
      }}
    >
      {/* Section label */}
      <Box sx={{ px: 3, pt: 2.5, pb: 1 }}>
        <Typography
          sx={{
            color: "#334155",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          Navigation
        </Typography>
      </Box>

      {/* Nav items */}
      <List sx={{ px: 1.5, flex: 1 }}>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            location.pathname === item.path ||
            (item.path === "/explanations" && location.pathname === "/");

          return (
            <Tooltip
              key={item.id}
              title={item.description}
              placement="right"
              arrow
            >
              <ListItem
                onClick={() => navigate(item.path)}
                sx={{
                  borderRadius: "10px",
                  mb: 0.5,
                  px: 1.5,
                  py: 1,
                  cursor: "pointer",
                  position: "relative",
                  overflow: "hidden",
                  background: isActive ? "rgba(56,189,248,0.1)" : "transparent",
                  border: isActive
                    ? "1px solid rgba(56,189,248,0.2)"
                    : "1px solid transparent",
                  "&:hover": {
                    background: isActive
                      ? "rgba(56,189,248,0.12)"
                      : "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(56,189,248,0.15)",
                  },
                  transition: "all 0.18s",
                }}
              >
                {/* Active left bar */}
                {isActive && (
                  <Box
                    sx={{
                      position: "absolute",
                      left: 0,
                      top: "20%",
                      bottom: "20%",
                      width: 3,
                      borderRadius: "0 3px 3px 0",
                      background: "linear-gradient(180deg, #38bdf8, #6366f1)",
                    }}
                  />
                )}
                <ListItemIcon
                  sx={{
                    minWidth: 36,
                    color: isActive ? "#38bdf8" : "#475569",
                    transition: "color 0.18s",
                  }}
                >
                  <Icon sx={{ fontSize: 19 }} />
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{
                    fontSize: 13,
                    fontWeight: isActive ? 600 : 400,
                    color: isActive ? "#e2e8f0" : "#64748b",
                    letterSpacing: "-0.1px",
                  }}
                />
              </ListItem>
            </Tooltip>
          );
        })}
      </List>

      {/* Divider + tech stack note */}

      <Divider sx={{ borderColor: "rgba(56,189,248,0.08)" }} />

      <Box
        sx={{
          px: 2,
          py: 1.75,
          mt: "auto",
          borderTop: "1px solid rgba(255,255,255,0.05)",
          display: "flex",
          alignItems: "center",
          gap: 1,
          position: "sticky",
          bottom: 0,
          background: "#080f1e", // match your sidebar bg exactly
        }}
      >
        <img
          src={ceadarLogo}
          alt="CeADAR"
          style={{
            height: 32,
            width: "auto",
            objectFit: "contain",
            filter: "brightness(1.8) saturate(1.4)",
            opacity: 0.85,
          }}
        />

        <Box sx={{ flex: 1 }}>
          <Typography
            sx={{
              fontSize: 9.5,
              color: "rgba(255,255,255,0.35)",
              letterSpacing: "0.3px",
            }}
          >
            Ireland's Centre for AI
          </Typography>
        </Box>

        <Typography
          sx={{
            fontSize: 9,
            color: "rgba(255,255,255,0.25)",
            letterSpacing: "0.3px",
            px: "7px",
            py: "3px",
            border: "0.5px solid rgba(255,255,255,0.12)",
            borderRadius: "4px",
            fontWeight: 500,
          }}
        >
          v1.0
        </Typography>
      </Box>
    </Box>
  );
};

export default Sidebar;
