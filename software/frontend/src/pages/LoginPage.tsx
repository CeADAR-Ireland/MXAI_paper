import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  Typography,
  TextField,
  Alert,
  CircularProgress,
} from "@mui/material";
import { loginWithCredentials, getUserInfo } from "../config/keycloak";
import { useAppDispatch } from "../redux/hooks";
import ceadarLogo from "../assets/logos/CeADARLogo.webp";
import { completeLogin } from "../redux/slices/authSlice";
// ...

// ── Animated neural network canvas background ──────────────────────
const NeuralBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    const nodes: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      pulse: number;
    }[] = [];
    const NODE_COUNT = 55;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < NODE_COUNT; i++) {
      nodes.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 2.5 + 1.2,
        pulse: Math.random() * Math.PI * 2,
      });
    }

    const draw = () => {
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      // Move nodes
      nodes.forEach((n) => {
        n.x += n.vx;
        n.y += n.vy;
        n.pulse += 0.018;
        if (n.x < 0 || n.x > W) n.vx *= -1;
        if (n.y < 0 || n.y > H) n.vy *= -1;
      });

      // Draw edges
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 155) {
            const alpha = (1 - dist / 155) * 0.18;
            ctx.beginPath();
            ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
            ctx.lineWidth = 0.7;
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }

      // Draw nodes
      nodes.forEach((n) => {
        const pulse = Math.sin(n.pulse) * 0.5 + 0.5;
        const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r * 3.5);
        glow.addColorStop(0, `rgba(56, 189, 248, ${0.55 + pulse * 0.35})`);
        glow.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${0.7 + pulse * 0.3})`;
        ctx.fill();
      });

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
};

// ── SHAP-style feature bar decoration ─────────────────────────────
const FeatureBars: React.FC = () => {
  const bars = [
    { label: "feature_importance", val: 0.82, color: "#38bdf8" },
    { label: "shap_value", val: 0.67, color: "#818cf8" },
    { label: "lime_weight", val: 0.54, color: "#34d399" },
    { label: "grad_cam", val: 0.43, color: "#f472b6" },
  ];

  return (
    <Box
      sx={{
        position: "absolute",
        right: "6%",
        top: "50%",
        transform: "translateY(-50%)",
        pointerEvents: "none",
      }}
    >
      {bars.map((b) => (
        <Box
          key={b.label}
          sx={{ mb: 1.2, display: "flex", alignItems: "center", gap: 1 }}
        >
          <Typography
            sx={{
              fontFamily: "monospace",
              fontSize: 10,
              color: "#94a3b8",
              width: 110,
              textAlign: "right",
            }}
          >
            {b.label}
          </Typography>
          <Box
            sx={{
              width: 120 * b.val,
              height: 10,
              borderRadius: 1,
              background: b.color,
              transition: "width 1s",
            }}
          />
          <Typography
            sx={{ fontFamily: "monospace", fontSize: 10, color: "#94a3b8" }}
          >
            {b.val.toFixed(2)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

// ── Main LoginPage ────────────────────────────────────────────────
const LoginPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Password login
  const handlePasswordLogin = async () => {
    if (!username || !password) {
      setError("Please enter username and password");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await loginWithCredentials(username, password);
      const userInfo = getUserInfo();
      await dispatch(completeLogin(userInfo));
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Invalid username or password");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handlePasswordLogin();
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, #020617 0%, #0c1a2e 40%, #0f172a 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <NeuralBackground />
      <FeatureBars />

      {/* Left brand column */}
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          justifyContent: "center",
          maxWidth: 380,
          mr: 8,
          zIndex: 1,
        }}
      >
        {/* Logo mark */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3 }}>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: "14px",
              background: "white",
              border: "1px solid rgba(148, 163, 184, 0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backdropFilter: "blur(10px)",
              boxShadow: "0 4px 20px rgba(14, 165, 233, 0.18)",
              overflow: "hidden",
            }}
          >
            <img
              src={ceadarLogo}
              alt="CyclOps Logo"
              style={{
                width: "82%",
                height: "82%",
                objectFit: "contain",
                filter: "drop-shadow(0 0 6px rgba(14,165,233,0.35))",
              }}
            />
          </Box>

          <Box>
            <Typography
              sx={{
                color: "#f1f5f9",
                fontWeight: 700,
                fontSize: 18,
                letterSpacing: "-0.3px",
                lineHeight: 1,
              }}
            >
              MXAI
            </Typography>

            <Typography
              sx={{
                color: "#64748b",
                fontSize: 11,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              Developed by CeADAR
            </Typography>
          </Box>
        </Box>

        <Typography
          sx={{
            color: "#f1f5f9",
            fontSize: 36,
            fontWeight: 700,
            letterSpacing: "-1px",
            lineHeight: 1.15,
            mb: 2,
          }}
        >
          Multimodal
          <br />
          <Box
            component="span"
            sx={{
              background: "linear-gradient(90deg, #38bdf8, #818cf8)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            Explainable AI
          </Box>
        </Typography>

        <Typography
          sx={{ color: "#64748b", fontSize: 14, lineHeight: 1.7, mb: 4 }}
        >
          Interpretable insights across image, tabular, time series, and text
          modalities.
        </Typography>

        {/* Modality pills */}
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {["Image", "Tabular", "Time Series", "Text"].map((m) => (
            <Box
              key={m}
              sx={{
                px: 1.5,
                py: 0.5,
                borderRadius: "999px",
                border: "1px solid rgba(56,189,248,0.25)",
                background: "rgba(56,189,248,0.06)",
                color: "#7dd3fc",
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              {m}
            </Box>
          ))}
        </Box>

        {/* EU funding note */}
        <Typography
          sx={{ color: "#94a3b8", fontSize: 11, mt: 5, lineHeight: 1.5 }}
        >
          Cyclops Project- EU Horizon Europe · Grant No. 101135513
        </Typography>
      </Box>

      {/* Login card */}
      <Box
        sx={{
          zIndex: 1,
          width: "100%",
          maxWidth: 420,
          background: "rgba(15, 23, 42, 0.75)",
          backdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.07)",
          borderRadius: "20px",
          p: { xs: 3, sm: 4 },
          boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
        }}
      >
        {/* Mobile header only */}
        <Box
          sx={{
            display: { xs: "block", md: "none" },
            mb: 3,
            textAlign: "center",
          }}
        >
          <Typography sx={{ color: "#f1f5f9", fontWeight: 700, fontSize: 22 }}>
            MXAI
          </Typography>
          <Typography sx={{ color: "#64748b", fontSize: 13 }}>
            Explainable AI Platform
          </Typography>
        </Box>

        <Typography
          sx={{ color: "#94a3b8", fontSize: 13, mb: 0.5, fontWeight: 500 }}
        >
          Welcome back
        </Typography>
        <Typography
          sx={{
            color: "#f1f5f9",
            fontSize: 20,
            fontWeight: 700,
            mb: 3,
            letterSpacing: "-0.3px",
          }}
        >
          Sign in to continue
        </Typography>

        {error && (
          <Alert
            severity="error"
            sx={{
              mb: 2,
              fontSize: 13,
              background: "rgba(239,68,68,0.1)",
              border: "1px solid rgba(239,68,68,0.2)",
              color: "#fca5a5",
              "& .MuiAlert-icon": { color: "#f87171" },
            }}
          >
            {error}
          </Alert>
        )}

        {/* Password form */}
        <Box>
          <TextField
            label="Username"
            fullWidth
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
            sx={fieldSx}
          />
          <TextField
            label="Password"
            type="password"
            fullWidth
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={handleKeyDown}
            sx={{ ...fieldSx, mt: 2 }}
          />
          <Button
            fullWidth
            onClick={handlePasswordLogin}
            disabled={loading}
            sx={{
              mt: 3,
              py: 1.4,
              borderRadius: "10px",
              background: loading
                ? "rgba(56,189,248,0.3)"
                : "linear-gradient(135deg, #0ea5e9, #6366f1)",
              color: "#fff",
              fontWeight: 600,
              fontSize: 15,
              textTransform: "none",
              "&:hover": {
                background: "linear-gradient(135deg, #38bdf8, #818cf8)",
                boxShadow: "0 0 24px rgba(56,189,248,0.35)",
              },
              "&:disabled": { color: "#94a3b8" },
              transition: "all 0.2s",
            }}
          >
            {loading ? (
              <CircularProgress size={22} sx={{ color: "#94a3b8" }} />
            ) : (
              "Sign in"
            )}
          </Button>
        </Box>

        {/* Footer */}
        <Typography
          sx={{
            color: "#1e293b",
            fontSize: 11,
            textAlign: "center",
            mt: 4,
            letterSpacing: "0.02em",
          }}
        >
          Secured by Keycloak · uself-realm
        </Typography>
      </Box>
    </Box>
  );
};

// Shared text field styles
const fieldSx = {
  "& .MuiOutlinedInput-root": {
    color: "#e2e8f0",
    fontSize: 14,
    borderRadius: "10px",
    background: "rgba(255,255,255,0.04)",

    "& fieldset": {
      borderColor: "rgba(255,255,255,0.1)",
    },

    "&:hover fieldset": {
      borderColor: "rgba(56,189,248,0.4)",
    },

    "&.Mui-focused fieldset": {
      borderColor: "#38bdf8",
      borderWidth: 1.5,
    },
  },

  // 👇 FIX: improve label visibility + spacing
  "& .MuiInputLabel-root": {
    color: "#94a3b8",
    fontSize: 14,
  },

  "& .MuiInputLabel-root.Mui-focused": {
    color: "#38bdf8",
  },

  // 👇 THIS removes the "line cutting through label" issue
  "& .MuiOutlinedInput-notchedOutline legend": {
    maxWidth: "0.01px", // hides the notch when not focused
  },

  "& .Mui-focused .MuiOutlinedInput-notchedOutline legend": {
    maxWidth: "1000px", // restores notch when focused
  },
};

export default LoginPage;
