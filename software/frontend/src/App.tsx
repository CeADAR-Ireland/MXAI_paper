import { useEffect, useState, useRef } from "react";
import { Provider, useSelector } from "react-redux";
import {
  Box,
  CssBaseline,
  ThemeProvider,
  createTheme,
  CircularProgress,
} from "@mui/material";
import store, { RootState } from "./redux/store";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import ExplanationsManagement from "./pages/ExplanationsManagement";
import keycloak from "./config/keycloak";
import { selectIsAuthenticated } from "./redux/slices/authSlice";

import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import ModelPackagingGuide from "./pages/Help";
import MainXAIDashboard from "./pages/XAIMethodExplanantionDashboard";
import SamplesPage from "./pages/Sample";

import { useDispatch } from "react-redux";
import { initializeAuth } from "./redux/slices/authSlice";
import { AppDispatch } from "./redux/store";

import LoginPage from "./pages/LoginPage";

import AuthCallback from "./pages/AuthCallback";
import { useAppSelector } from "./redux/hooks";
import MXAIPremiumAccessPage from "./pages/Premium";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#3b82f6",
      light: "#60a5fa",
      dark: "#2563eb",
    },
    secondary: {
      main: "#10b981",
      light: "#34d399",
      dark: "#059669",
    },
    background: {
      default: "#f8fafc",
      paper: "#ffffff",
    },
    text: {
      primary: "#1e293b",
      secondary: "#64748b",
    },
    success: {
      main: "#10b981",
      light: "#d1fae5",
      contrastText: "#059669",
    },
    warning: {
      main: "#f59e0b",
      light: "#fef3c7",
      contrastText: "#d97706",
    },
    error: {
      main: "#ef4444",
      light: "#fee2e2",
      contrastText: "#dc2626",
    },
    info: {
      main: "#3b82f6",
      light: "#dbeafe",
      contrastText: "#1e40af",
    },
  },
  typography: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h1: {
      fontSize: "2rem",
      fontWeight: 600,
      color: "#1e293b",
    },
    h2: {
      fontSize: "1.5rem",
      fontWeight: 600,
      color: "#1e293b",
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 500,
          borderRadius: 8,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          boxShadow: "0 4px 6px rgba(0, 0, 0, 0.05)",
        },
      },
    },
  },
});

function AppContent() {
  const [activeSection, setActiveSection] = useState<"explanations" | "help">(
    "explanations",
  );
  // const [keycloakReady, setKeycloakReady] = useState(false);
  const keycloakReady = useSelector(
    (state: RootState) => state.auth.keycloakReady,
  );

  const initRef = useRef(false);
  const location = useLocation();
  const [showLogin, setShowLogin] = useState(false);

  const dispatch = useDispatch<AppDispatch>();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  // ✅ Add this useEffect

  useEffect(() => {
    console.log("🔍 useEffect fired. initRef.current:", initRef.current);

    if (initRef.current) return;
    initRef.current = true;

    // By this point localStorage already has the SSI token (set by handleQRSuccess
    // during polling). We just clean the URL and let initializeAuth
    // pick up the token from localStorage — no extra fetch needed.
    if (window.location.pathname.includes("/auth/callback")) {
      window.history.replaceState(
        {},
        "",
        import.meta.env.VITE_BASE_PATH || "/",
      );
    }

    dispatch(initializeAuth())
      .unwrap()
      .then(({ authenticated }) => {
        if (!authenticated) {
          setShowLogin(true);
          return;
        }
      })
      .catch((err) => {
        console.error("initializeAuth failed:", err);
        setShowLogin(true);
      });
  }, [dispatch]);

  // Update activeSection based on route
  useEffect(() => {
    if (location.pathname === "/explanations" || location.pathname === "/") {
      setActiveSection("explanations");
    }
  }, [location.pathname]);

  if (showLogin && !isAuthenticated) {
    return <LoginPage />;
  }

  if (!keycloakReady && !keycloak.authenticated) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
      >
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box className="min-h-screen bg-gray-50">
      <Header />

      <Box className="flex" style={{ height: "calc(100vh - 64px)" }}>
        <Sidebar activeSection={activeSection} />

        {/* Main content area */}
        <Box className="flex-1 flex flex-col">
          {/* Page content */}
          <Box className="flex-1 overflow-y-auto p-8">
            <Routes>
              <Route path="/" element={<ExplanationsManagement />} />
              <Route
                path="/explanations"
                element={<ExplanationsManagement />}
              />
              <Route path="/help" element={<ModelPackagingGuide />} />
              <Route path="/sample" element={<SamplesPage />} />
              <Route path="/buypremium" element={<MXAIPremiumAccessPage />} />

              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route
                path="/explanations/:explanationId/dashboard"
                element={<MainXAIDashboard />}
              />
            </Routes>
          </Box>

          {/* Footer */}
          <Box
            sx={{
              width: "100%",
              textAlign: "center",
              py: 1,
              fontSize: "12px",
              fontWeight: 500,
              color: "#475569",
              background: "rgba(255, 255, 255, 0.75)",
              backdropFilter: "blur(6px)",
              borderTop: "1px solid rgba(0,0,0,0.06)",
            }}
          >
            This project has received funding from the European Union's Horizon
            Europe research and innovation programme under grant agreement n°
            101135513.
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

function App() {
  return (
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <AppContent />
        </BrowserRouter>
      </ThemeProvider>
    </Provider>
  );
}

export default App;
