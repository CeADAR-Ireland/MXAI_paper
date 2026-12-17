import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  IconButton,
  Divider,
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { logout } from "../config/keycloak";
import { useAppSelector } from "../redux/hooks";
import { selectUser } from "../redux/slices/authSlice";
import cyclopsLogo from "../assets/logos/Logo_CyclOps.webp";
import { useState } from "react";

const Header = () => {
  const user = useAppSelector(selectUser);
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user?.username?.[0]?.toUpperCase() || "U";

  return (
    <AppBar
      position="static"
      elevation={0}
      sx={{
        background: "rgba(10, 18, 35, 0.95)",
        backdropFilter: "blur(12px)",
        borderBottom: "1px solid rgba(56,189,248,0.12)",
      }}
    >
      <Toolbar
        sx={{
          justifyContent: "space-between",
          px: { xs: 2, sm: 3 },
          minHeight: "56px !important",
        }}
      >
        {/* LEFT: Logo + brand */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <img
            src={cyclopsLogo}
            alt="CyclOps"
            style={{ height: 30, filter: "brightness(1.1)" }}
          />
          <Divider
            orientation="vertical"
            flexItem
            sx={{ borderColor: "rgba(255,255,255,0.08)", mx: 0.5 }}
          />
          {/* XAI logo mark */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {/* <Box sx={{
              width: 28, height: 28, borderRadius: '7px',
              background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <circle cx="5" cy="12" r="2.2" fill="white" opacity="0.9" />
                <circle cx="12" cy="5" r="2.2" fill="white" opacity="0.9" />
                <circle cx="19" cy="12" r="2.2" fill="white" opacity="0.9" />
                <circle cx="12" cy="19" r="2.2" fill="white" opacity="0.9" />
                <circle cx="12" cy="12" r="2.8" fill="white" />
                <line x1="5" y1="12" x2="12" y2="12" stroke="white" strokeWidth="1.2" opacity="0.55" />
                <line x1="12" y1="5" x2="12" y2="12" stroke="white" strokeWidth="1.2" opacity="0.55" />
                <line x1="19" y1="12" x2="12" y2="12" stroke="white" strokeWidth="1.2" opacity="0.55" />
                <line x1="12" y1="19" x2="12" y2="12" stroke="white" strokeWidth="1.2" opacity="0.55" />
              </svg>
            </Box> */}
            <Box>
              <Typography
                sx={{
                  color: "#f1f5f9",
                  fontWeight: 700,
                  fontSize: 14,
                  letterSpacing: "-0.2px",
                  lineHeight: 1.1,
                }}
              >
                MXAI
              </Typography>
              <Typography
                sx={{
                  color: "#38bdf8",
                  fontSize: 9.5,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  lineHeight: 1,
                }}
              >
                Explainable AI
              </Typography>
            </Box>
          </Box>
        </Box>

        {/* CENTER: modality pills (hidden on small)
        <Box sx={{ display: { xs: 'none', lg: 'flex' }, gap: 1, alignItems: 'center' }}>
          {['Image', 'Tabular', 'Time Series', 'Text'].map((m) => (
            <Box key={m} sx={{
              px: 1.25, py: 0.35, borderRadius: '999px',
              border: '1px solid rgba(56,189,248,0.18)',
              background: 'rgba(56,189,248,0.06)',
              color: '#7dd3fc', fontSize: 11, fontWeight: 500,
            }}>
              {m}
            </Box>
          ))}
        </Box> */}

        {/* RIGHT: user menu */}
        <Box>
          <IconButton
            onClick={(e) => setAnchor(e.currentTarget)}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              borderRadius: "10px",
              px: 1.5,
              py: 0.75,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.04)",
              "&:hover": {
                background: "rgba(56,189,248,0.08)",
                borderColor: "rgba(56,189,248,0.25)",
              },
              transition: "all 0.2s",
            }}
          >
            <Avatar
              sx={{
                width: 28,
                height: 28,
                fontSize: 11,
                fontWeight: 700,
                background: "linear-gradient(135deg, #0ea5e9, #6366f1)",
              }}
            >
              {initials}
            </Avatar>
            <Box
              sx={{ textAlign: "left", display: { xs: "none", sm: "block" } }}
            >
              <Typography
                sx={{
                  color: "#f1f5f9",
                  fontSize: 12,
                  fontWeight: 600,
                  lineHeight: 1.2,
                }}
              >
                {user?.name || user?.username || "User"}
              </Typography>
              <Typography
                sx={{ color: "#64748b", fontSize: 10, lineHeight: 1.2 }}
              >
                {user?.email || "researcher"}
              </Typography>
            </Box>
            <KeyboardArrowDownIcon sx={{ color: "#64748b", fontSize: 16 }} />
          </IconButton>

          <Menu
            anchorEl={anchor}
            open={Boolean(anchor)}
            onClose={() => setAnchor(null)}
            PaperProps={{
              sx: {
                mt: 1,
                background: "rgba(15,23,42,0.97)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: "12px",
                backdropFilter: "blur(20px)",
                minWidth: 180,
                boxShadow: "0 16px 40px rgba(0,0,0,0.5)",
              },
            }}
          >
            <Box sx={{ px: 2, py: 1.5 }}>
              <Typography
                sx={{
                  color: "#94a3b8",
                  fontSize: 11,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  fontWeight: 600,
                }}
              >
                Signed in as
              </Typography>
              <Typography
                sx={{
                  color: "#f1f5f9",
                  fontSize: 13,
                  fontWeight: 600,
                  mt: 0.3,
                }}
              >
                {user?.username || "user"}
              </Typography>
            </Box>
            <Divider sx={{ borderColor: "rgba(255,255,255,0.07)" }} />
            <MenuItem
              onClick={() => {
                setAnchor(null);
                logout();
              }}
              sx={{
                color: "#f87171",
                fontSize: 13,
                gap: 1.5,
                py: 1.25,
                "&:hover": { background: "rgba(239,68,68,0.08)" },
              }}
            >
              <LogoutIcon sx={{ fontSize: 16 }} />
              Sign out
            </MenuItem>
          </Menu>
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default Header;
