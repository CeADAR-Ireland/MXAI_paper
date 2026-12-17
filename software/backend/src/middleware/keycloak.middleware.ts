import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import { AuthenticatedRequest } from "../types/keyCloak.types";
import { AppError } from "../utils/appError";

const KEYCLOAK_ISSUER = process.env.KEYCLOAK_ISSUER;
if (!KEYCLOAK_ISSUER) {
  throw new Error("KEYCLOAK_ISSUER is required");
}

// Where to fetch signing keys. Defaults to the issuer; set KEYCLOAK_JWKS_URI when the
// backend must reach the identity provider at a different (internal) address.
const KEYCLOAK_JWKS_URI =
  process.env.KEYCLOAK_JWKS_URI ||
  `${KEYCLOAK_ISSUER}/protocol/openid-connect/certs`;

const client = jwksClient({
  jwksUri: KEYCLOAK_JWKS_URI,
  cache: true,
  cacheMaxAge: 86400000,
  rateLimit: true,
  jwksRequestsPerMinute: 10,
});


// Get signing key from Keycloak
function getKey(header: any, callback: any) {
  client.getSigningKey(header.kid, (err, key) => {
    if (err) {
      callback(err);
      return;
    }
    const signingKey = key?.getPublicKey();
    callback(null, signingKey);
  });
}

/**
 * Main authentication middleware - validates JWT token
 */
export const protect = () => {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      console.log("🔍 JWT Protection Middleware");

      const authHeader =
        req.headers.authorization || (req.headers.Authorization as string);

      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        console.log("❌ No Bearer token found");
        res.status(401).json({
          success: false,
          error: "Unauthorized",
          message: "No access token provided",
        });
        return;
      }

      const token = authHeader.substring(7);
      console.log(
        "Token found (first 30 chars):",
        token.substring(0, 30) + "...",
      );

      console.log("🔐 Verifying as Keycloak token (RS256)");
      jwt.verify(
        token,
        getKey,
        {
          algorithms: ["RS256"],
          issuer: KEYCLOAK_ISSUER,
          // audience removed — causes issues with direct grant tokens
        },
        (err, decoded: any) => {
          if (err) {
            console.error("❌ Token validation failed:", err.message);
            res.status(401).json({
              success: false,
              error: "Unauthorized",
              message: "Invalid or expired token",
            });
            return;
          }

          console.log("✅ Token validated successfully");

          req.user = {
            id: decoded.sub,
            email: decoded.email,
            username: decoded.preferred_username,
            name: decoded.name,
            firstName: decoded.given_name,
            lastName: decoded.family_name,
            roles: decoded.realm_access?.roles || [],
          };

          console.log("✅ User authenticated:", req.user.username);
          console.log("User:", req.user);
          console.log("   Roles:", req.user.roles.join(", "));

          next();
        },
      );
    } catch (error: any) {
      console.error("❌ Authentication error:", error.message);
      res.status(401).json({
        success: false,
        error: "Unauthorized",
        message: error.message || "Authentication failed",
      });
    }
  };
};

/**
 * Role-based protection middleware
 */
export const protectWithRole = (role: string) => {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    // First authenticate
    await protect()(req, res, () => {
      // Then check role
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: "Unauthorized",
          message: "User not authenticated",
        });
        return;
      }

      const hasRole = req.user.roles.includes(role);

      if (!hasRole) {
        console.log(
          `❌ User ${req.user.username} lacks required role: ${role}`,
        );
        console.log("   User roles:", req.user.roles.join(", "));
        res.status(403).json({
          success: false,
          error: "Forbidden",
          message: `Role '${role}' required`,
        });
        return;
      }

      console.log(`✅ Role check passed: ${role}`);
      next();
    });
  };
};

/**
 * Check if user has specific role (use after protect())
 */
export const requireRole = (role: string) => {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: "Unauthorized",
      });
      return;
    }

    const hasRole = req.user.roles.includes(role);

    if (!hasRole) {
      res.status(403).json({
        success: false,
        error: "Forbidden",
        message: `Role '${role}' required`,
      });
      return;
    }

    next();
  };
};

/**
 * Check if user has ANY of the specified roles
 */
export const requireAnyRole = (roles: string[]) => {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: "Unauthorized",
      });
      return;
    }

    const hasAnyRole = roles.some((role) => req.user!.roles.includes(role));

    if (!hasAnyRole) {
      res.status(403).json({
        success: false,
        error: "Forbidden",
        message: `One of these roles required: ${roles.join(", ")}`,
      });
      return;
    }

    next();
  };
};

/**
 * Check if user has ALL of the specified roles
 */
export const requireAllRoles = (roles: string[]) => {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: "Unauthorized",
      });
      return;
    }

    const hasAllRoles = roles.every((role) => req.user!.roles.includes(role));

    if (!hasAllRoles) {
      res.status(403).json({
        success: false,
        error: "Forbidden",
        message: `All these roles required: ${roles.join(", ")}`,
      });
      return;
    }

    next();
  };
};

/**
 * Optional authentication - extracts user if token present, but doesn't require it
 */
export const optionalAuth = () => {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const authHeader =
      req.headers.authorization || (req.headers.Authorization as string);
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      next();
      return;
    }

    const token = authHeader.substring(7);
    jwt.verify(
      token,
      getKey,
      { algorithms: ["RS256"], issuer: KEYCLOAK_ISSUER },
      (err, decoded: any) => {
        if (!err && decoded) {
          req.user = {
            id: decoded.sub,
            email: decoded.email,
            username: decoded.preferred_username,
            name: decoded.name,
            firstName: decoded.given_name,
            lastName: decoded.family_name,
            roles: decoded.realm_access?.roles || [],
          };
        }
        next();
      },
    );
  };
};