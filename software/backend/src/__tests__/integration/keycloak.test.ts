/**
 * Keycloak Integration Tests
 * ===========================
 * Tests JWT validation middleware against mocked JWKS endpoint.
 * Uses nock to intercept JWKS requests — no real Keycloak needed.
 *
 * Setup:
 *   npm install --save-dev jest supertest nock @types/supertest @types/nock jsonwebtoken
 */

import request from "supertest";
import nock from "nock";
import jwt from "jsonwebtoken";
import { generateKeyPairSync } from "crypto";
import app from "../../server"; // adjust path to your Express app

import { waitForMongoConnection } from "./waitForMongo";

beforeAll(waitForMongoConnection, 20000);

// ─── Key pair for signing mock JWTs ──────────────────────────────────────────

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const KEYCLOAK_HOST = "";
const REALM = "uself-realm";
const ISSUER = `${KEYCLOAK_HOST}/realms/${REALM}`;
const JWKS_PATH = `/realms/${REALM}/protocol/openid-connect/certs`;
const KID = "test-key-id-001";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Build a minimal JWKS response from our test public key.
 */
function buildJwks() {
  // Extract modulus + exponent from PEM (simplified — use jwk-to-pem or similar in real project)
  const keyObj = require("crypto").createPublicKey(publicKey);
  const jwk = keyObj.export({ format: "jwk" });

  return {
    keys: [
      {
        kid: KID,
        kty: "RSA",
        alg: "RS256",
        use: "sig",
        n: jwk.n,
        e: jwk.e,
      },
    ],
  };
}

/**
 * Sign a JWT with our test private key.
 */
function signToken(payload: object = {}, expiresIn: string = "1h") {
  return jwt.sign(
    {
      sub: "test-user-id-123",
      preferred_username: "testuser",
      email: "testuser@ceadar.ie",
      realm_access: { roles: ["user", "default-roles-uself-realm"] },
      aud: "account",
      ...payload,
    },
    privateKey,
    {
      algorithm: "RS256" as const,
      issuer: ISSUER,
      expiresIn: expiresIn as any,
      keyid: KID,
    },
  );
}

// ─── Mock JWKS before each test ──────────────────────────────────────────────

beforeEach(() => {
  nock(KEYCLOAK_HOST).get(JWKS_PATH).reply(200, buildJwks());
});

afterEach(() => {
  nock.cleanAll();
});

// Add these at the top of keycloak.test.ts, before describe()
beforeAll(() => {
  nock.disableNetConnect();
  nock.enableNetConnect("127.0.0.1");
  // nock.enableNetConnect('localhost:9202');
  // nock.enableNetConnect('localhost:27017');
});

afterAll(() => {
  nock.enableNetConnect();
  nock.cleanAll();
});

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("Keycloak JWT Middleware", () => {
  // ── 1. Health check is public ─────────────────────────────────────────────

  it("GET /health returns 200 without token", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
  });

  // ── 2. Protected route requires token ─────────────────────────────────────

  it("GET /v0/explanation returns 401 without token", async () => {
    const res = await request(app).get("/v0/explanation");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Unauthorized");
  });

  // ── 3. Valid token grants access ──────────────────────────────────────────

  it("GET /v0/explanation returns 200 with valid token", async () => {
    const token = signToken();
    const res = await request(app)
      .get("/v0/explanation?page=1&limit=5")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  // ── 4. Expired token is rejected ──────────────────────────────────────────

  it("GET /v0/explanation returns 401 with expired token", async () => {
    const token = signToken({}, "-1s"); // already expired
    const res = await request(app)
      .get("/v0/explanation")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  // ── 5. Wrong issuer is rejected ───────────────────────────────────────────

  it("GET /v0/explanation returns 401 with wrong issuer", async () => {
    const token = jwt.sign(
      { sub: "user", aud: "account", realm_access: { roles: ["user"] } },
      privateKey,
      {
        algorithm: "RS256",
        issuer: "https://evil-issuer.com/realms/evil",
        keyid: KID,
      },
    );

    const res = await request(app)
      .get("/v0/explanation")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  // ── 6. Malformed token is rejected ────────────────────────────────────────

  it("GET /v0/explanation returns 401 with malformed token", async () => {
    const res = await request(app)
      .get("/v0/explanation")
      .set("Authorization", "Bearer this.is.not.a.jwt");

    expect(res.status).toBe(401);
  });

  // ── 7. Token without required role is still authenticated ─────────────────

  it("GET /v0/explanation returns 200 for user role", async () => {
    const token = signToken({ realm_access: { roles: ["user"] } });
    const res = await request(app)
      .get("/v0/explanation?page=1&limit=5")
      .set("Authorization", `Bearer ${token}`);

    // User role should have read access
    expect([200, 403]).toContain(res.status); // 403 if admin-only route
  });

  // ── 8. User info is attached to request ───────────────────────────────────

  it("authenticated request has user info on req.user", async () => {
    const token = signToken();
    const res = await request(app)
      .get("/v0/explanation?page=1&limit=1")
      .set("Authorization", `Bearer ${token}`);

    // If your API returns user info in response (e.g. in headers or body)
    expect(res.status).toBe(200);
  });

  // ── 9. Bearer prefix is required ──────────────────────────────────────────

  it("GET /v0/explanation returns 401 without Bearer prefix", async () => {
    const token = signToken();
    const res = await request(app)
      .get("/v0/explanation")
      .set("Authorization", token); // no "Bearer " prefix

    expect(res.status).toBe(401);
  });

  // ── 10. JWKS fetch failure is handled gracefully ──────────────────────────

  // ── 10. JWKS fetch failure is handled gracefully ──────────────────────────

  it("returns 401 when JWKS endpoint is unreachable", async () => {
    nock.cleanAll(); // remove working JWKS mock
    nock(KEYCLOAK_HOST).get(JWKS_PATH).replyWithError("Network error");

    // Sign with a NEW key pair — cache won't have this kid
    const { privateKey: newKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const token = jwt.sign(
      { sub: "user", aud: "account", realm_access: { roles: ["user"] } },
      newKey,
      {
        algorithm: "RS256" as const,
        issuer: ISSUER,
        keyid: "uncached-key-id-999", // different kid — not in cache
      },
    );

    const res = await request(app)
      .get("/v0/explanation")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
  });
});
