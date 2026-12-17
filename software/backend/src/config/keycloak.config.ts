import session from "express-session";
import Keycloak from "keycloak-connect";
import { KeycloakConfig } from "../types/keyCloak.types";
import dotenv from "dotenv";

dotenv.config();

// Memory store for sessions
export const memoryStore = new session.MemoryStore();

// Keycloak configuration
export const keycloakConfig: KeycloakConfig = {
  realm: process.env.KEYCLOAK_REALM || "xai-realm",
  "auth-server-url": process.env.KEYCLOAK_URL || "http://localhost:9000",
  "ssl-required": "external",
  resource: process.env.KEYCLOAK_CLIENT_ID || "xai-backend",
  credentials: {
    secret: process.env.KEYCLOAK_CLIENT_SECRET || "",
  },
  "confidential-port": 0,
};

// Initialize Keycloak instance
export const keycloak = new Keycloak(
  { store: memoryStore },
  keycloakConfig as any,
);

// Override redirectToLogin AFTER creating the instance
(Keycloak as any).prototype.redirectToLogin = function (req: any) {
  const apiReqMatcher = /\/(api|v\d+)\//i;
  return !apiReqMatcher.test(req.originalUrl || req.url);
};

// Session configuration
export const sessionConfig: session.SessionOptions = {
  secret: process.env.SESSION_SECRET || "my-secret-key-change-in-production",
  resave: false,
  saveUninitialized: true,
  store: memoryStore,
  name: "xai-session",
  cookie: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: "lax",
  },
};
