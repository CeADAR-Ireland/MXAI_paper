// src/config/keycloak.ts
import Keycloak, { KeycloakConfig } from "keycloak-js";

// User info interface
export interface UserInfo {
  id: string;
  username?: string;
  email?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  roles: string[];
}

// Keycloak configuration
const keycloakConfig: KeycloakConfig = {
  url: import.meta.env.VITE_KEYCLOAK_URL,
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
};

let isInitialized = false;

// Initialize Keycloak instance
const keycloak = new Keycloak(keycloakConfig);

// Base URL works for both local (/) and prod (/cyclops/mxai/)
const appBaseUrl = window.location.origin + import.meta.env.BASE_URL;

/**
 * Initialize Keycloak with options
 */
export const initKeycloak = async (): Promise<boolean> => {
  console.log("initKeycloak called. isInitialized:", isInitialized);
  console.log("Current URL:", window.location.href);
  console.log("Hash:", window.location.hash);

  // ── Skip Keycloak init entirely if SSI session is active ──
  const authType = localStorage.getItem("auth_type");
  const ssiToken = localStorage.getItem("ssi_access_token");

  if (authType === "password") {
    const accessToken = localStorage.getItem("kc_access_token");
    const refreshToken = localStorage.getItem("kc_refresh_token");
    const idToken = localStorage.getItem("kc_id_token");

    if (accessToken) {
      try {
        const payload = JSON.parse(
          atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
        );
        if (payload.exp * 1000 > Date.now()) {
          keycloak.token = accessToken;
          keycloak.refreshToken = refreshToken || undefined;
          keycloak.idToken = idToken || undefined;
          (keycloak as any).authenticated = true;
          (keycloak as any).tokenParsed = payload;
          isInitialized = true;
          setupTokenRefresh();
          return true;
        }
      } catch {
        // token invalid, clear and fall through
      }
      localStorage.removeItem("kc_access_token");
      localStorage.removeItem("kc_refresh_token");
      localStorage.removeItem("kc_id_token");
      localStorage.removeItem("auth_type");
    }
  }
  // ─────────────────────────────────────────────────────────

  if (isInitialized) {
    console.log("🔍 Already initialized, returning:", keycloak.authenticated);
    return keycloak.authenticated || false;
  }

  // ── Strip SSI hash before Keycloak.js sees it ──
  // before keycloak.init() runs so it doesn't try to consume it
  if (
    window.location.hash.includes("code=") ||
    window.location.hash.includes("error=")
  ) {
    window.history.replaceState({}, "", window.location.pathname);
  }
  // ───────────────────────────────────────────────

  try {
    console.log("🔍 Calling keycloak.init()...");
    const authenticated = await keycloak.init({
      onLoad: "check-sso",
      silentCheckSsoRedirectUri: `${window.location.origin}${import.meta.env.BASE_URL}silent-check-sso.html`,
      checkLoginIframe: false,
      silentCheckSsoFallback: false,
      pkceMethod: "S256",
      // ← no redirectUri here
    });

    isInitialized = true;
    console.log("🔍 keycloak.init() resolved. authenticated:", authenticated);
    console.log("🔍 URL after init:", window.location.href);

    if (authenticated && keycloak.token) {
      setupTokenRefresh();
    }

    return authenticated;
  } catch (error: any) {
    if (
      error?.message?.includes("Timeout") ||
      error?.message?.includes("iframe")
    ) {
      console.warn(
        "⚠️ Keycloak silent SSO timed out, treating as unauthenticated",
      );
      isInitialized = true; // prevent retry loop
      return false;
    }
    isInitialized = false;
    console.error("❌ Keycloak initialization failed:", error);
    throw error;
  }
};

/**
 * Setup automatic token refresh
 */
const setupTokenRefresh = (): void => {
  keycloak.onTokenExpired = () => {
    console.log("🔄 Token expired, refreshing...");
    keycloak
      .updateToken(30)
      .then((refreshed) => {
        if (refreshed) {
          console.log("✅ Token refreshed");
        }
      })
      .catch(() => {
        console.error("❌ Token refresh failed");
        keycloak.login({ redirectUri: appBaseUrl });
      });
  };

  // Auto-refresh every minute
  setInterval(() => {
    keycloak
      .updateToken(70)
      .then((refreshed) => {
        if (refreshed) {
          console.log("✅ Token auto-refreshed");
        }
      })
      .catch(() => {
        console.error("❌ Token auto-refresh failed");
      });
  }, 60000);
};

/**
 * Login to Keycloak
 */
export const login = (): void => {
  keycloak.login({
    redirectUri: `${appBaseUrl}auth/callback`,
  });
};

/**
 * Logout from Keycloak
 */
export const logout = (): void => {
  console.log("logout");

  // Clear tokens from keycloak-js instance
  keycloak.token = undefined;
  keycloak.refreshToken = undefined;
  keycloak.idToken = undefined;
  (keycloak as any).authenticated = false;
  (keycloak as any).tokenParsed = undefined;

  localStorage.removeItem("ssi_access_token");
  localStorage.removeItem("auth_type");

  localStorage.removeItem("kc_access_token");
  localStorage.removeItem("kc_refresh_token");
  localStorage.removeItem("kc_id_token");
  localStorage.removeItem("auth_type");

  // Redirect to base — app will show LoginPage again
  window.location.replace(appBaseUrl);
};

/**
 * Get access token
 */
export const getToken = (): string | undefined => {
  const authType = localStorage.getItem("auth_type");
  if (authType === "password") {
    return localStorage.getItem("kc_access_token") || keycloak.token;
  }
  return keycloak.token;
};

/**
 * Get user info
 */
export const getUserInfo = (): UserInfo | null => {
  if (!keycloak.authenticated || !keycloak.tokenParsed) return null;

  return {
    id: keycloak.tokenParsed.sub || "",
    username: keycloak.tokenParsed.preferred_username,
    email: keycloak.tokenParsed.email,
    name: keycloak.tokenParsed.name,
    firstName: keycloak.tokenParsed.given_name,
    lastName: keycloak.tokenParsed.family_name,
    roles: keycloak.tokenParsed.realm_access?.roles || [],
  };
};

/**
 * Check if user has role
 */
export const hasRole = (role: string): boolean => {
  return keycloak.hasRealmRole(role);
};

/**
 * Check if user is authenticated
 */
export const isAuthenticated = (): boolean => {
  return keycloak.authenticated || false;
};

/**
 * Get Keycloak instance
 */
export const getKeycloak = (): Keycloak => {
  return keycloak;
};

export const loginWithCredentials = async (
  username: string,
  password: string,
): Promise<void> => {
  const tokenUrl = `${import.meta.env.VITE_KEYCLOAK_URL}/realms/${import.meta.env.VITE_KEYCLOAK_REALM}/protocol/openid-connect/token`;

  const params = new URLSearchParams({
    grant_type: "password",
    client_id: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
    username,
    password,
    scope: "openid",
  });

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error_description || "Login failed");
  }

  localStorage.setItem("kc_access_token", data.access_token);
  localStorage.setItem("kc_refresh_token", data.refresh_token);
  localStorage.setItem("kc_id_token", data.id_token);
  localStorage.setItem("auth_type", "password");

  // Inject tokens into keycloak-js instance so rest of app works normally
  await keycloak.init({ adapter: "default" }).catch(() => {}); // silent, may already be init'd
  keycloak.token = data.access_token;
  keycloak.refreshToken = data.refresh_token;
  keycloak.idToken = data.id_token;
  (keycloak as any).authenticated = true;

  // Parse token to populate tokenParsed
  const base64 = data.access_token.split(".")[1];
  const decoded = JSON.parse(
    atob(base64.replace(/-/g, "+").replace(/_/g, "/")),
  );
  (keycloak as any).tokenParsed = decoded;

  setupTokenRefresh();
};

export default keycloak;
