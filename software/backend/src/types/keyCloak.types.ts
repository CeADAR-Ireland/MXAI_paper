import { Request } from "express";

export interface KeycloakConfig {
  realm: string;
  "auth-server-url": string;
  "ssl-required": string;
  resource: string;
  credentials: {
    secret: string;
  };
  "confidential-port": number;
  "policy-enforcer"?: any;
}

export interface KeycloakToken {
  isExpired: () => boolean;
  hasRole: (role: string) => boolean;
  hasRealmRole: (role: string) => boolean;
  hasApplicationRole: (appName: string, role: string) => boolean;
  content: {
    sub: string;
    email?: string;
    name?: string;
    preferred_username?: string;
    realm_access?: {
      roles: string[];
    };
    resource_access?: {
      [key: string]: {
        roles: string[];
      };
    };
    authorization?: {
      permissions: Array<{
        rsid: string;
        rsname: string;
        scopes: string[];
      }>;
    };
  };
}

export interface KeycloakGrant {
  access_token: KeycloakToken;
  refresh_token?: KeycloakToken;
  id_token?: KeycloakToken;
}

export interface UserInfo {
  id: string;
  email?: string;
  username?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  roles: string[];
}

export interface AuthenticatedRequest extends Request {
  kauth?: {
    grant?: KeycloakGrant;
  };
  user?: UserInfo;
  permissions?: Array<{
    rsid: string;
    rsname: string;
    scopes: string[];
  }>;
}
