/**
 * MinIO Integration Tests
 * ========================
 * Tests file upload, retrieval and proxy via backend API.
 * Requires MinIO running on localhost:9202 with bucket mxai-data.
 *
 * Prerequisites:
 *   - MinIO running: docker ps | grep minio
 *   - Bucket exists: mxai-data
 *   - Credentials: minioadmin / minioadmin123
 */

import request from "supertest";
import nock from "nock";
import { generateKeyPairSync } from "crypto";
import jwt from "jsonwebtoken";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import axios from "axios";
import app from "../../server";
import { initStorage } from "../../utils/initStorage";

// nock.restore();
// nock.cleanAll();

// ─── Auth setup (reuse Keycloak mock for protected routes) ───────────────────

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

function buildJwks() {
  const keyObj = require("crypto").createPublicKey(publicKey);
  const jwk = keyObj.export({ format: "jwk" });
  return {
    keys: [
      { kid: KID, kty: "RSA", alg: "RS256", use: "sig", n: jwk.n, e: jwk.e },
    ],
  };
}

function signToken() {
  return jwt.sign(
    {
      sub: "test-user-minio",
      preferred_username: "testuser",
      email: "testuser@ceadar.ie",
      realm_access: { roles: ["user"] },
      aud: "account",
    },
    privateKey,
    {
      algorithm: "RS256" as const,
      issuer: ISSUER,
      expiresIn: "1h" as any,
      keyid: KID,
    },
  );
}

// ─── MinIO direct client (for test setup/teardown) ───────────────────────────

const MINIO_ENDPOINT = process.env.MINIO_ENDPOINT || "http://localhost:9202";
const BUCKET = "mxai-data";

const s3 = new S3Client({
  endpoint: MINIO_ENDPOINT,
  region: "us-east-1",
  credentials: { accessKeyId: "minioadmin", secretAccessKey: "minioadmin123" },
  forcePathStyle: true,
});

jest.mock("../../utils/initStorage", () => ({
  initStorage: jest.requireActual("../../utils/initStorage").initStorage,
}));

// Track uploaded test files for cleanup
const uploadedKeys: string[] = [];

// Allow all real connections EXCEPT Keycloak JWKS (which we mock)
beforeAll(async () => {
  await initStorage();
  nock.enableNetConnect(); // allow all real connections for MinIO tests
  nock.cleanAll();
});

// ─── Setup / Teardown ────────────────────────────────────────────────────────

// beforeEach(() => {
//     nock(KEYCLOAK_HOST).get(JWKS_PATH).reply(200, buildJwks());
// });

beforeEach(() => {
  // Mock only Keycloak JWKS — allow everything else through
  // Only mock Keycloak JWKS — everything else (MinIO, MongoDB) goes through real
  nock(KEYCLOAK_HOST).get(JWKS_PATH).reply(200, buildJwks()).persist(); // persist so JWKS cache works across multiple requests
});

// afterEach(() => {
//     nock.cleanAll();
// });

afterEach(() => {
  nock.cleanAll();
});

afterAll(async () => {
  // Clean up all test files from MinIO
  for (const key of uploadedKeys) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
    } catch {
      // ignore cleanup errors
    }
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function uploadTestFile(key: string, content: string = "test content") {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: Buffer.from(content),
      ContentType: "text/plain",
    }),
  );
  uploadedKeys.push(key);
  return key;
}

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe("MinIO Integration", () => {
  // ── 1. Presigned URL generation ───────────────────────────────────────────

  it("POST /v0/upload/presigned returns a valid presigned URL", async () => {
    const token = signToken();
    const res = await request(app)
      .post("/v0/upload/presigned")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "test-image.png",
        contentType: "image/png",
        folder: "datasets",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.uploadUrl).toBeDefined();
    expect(res.body.data.key).toContain("datasets/");
    expect(res.body.data.fileUrl).toBeDefined();
  });

  // ── 2. Presigned URL is accessible ────────────────────────────────────────

  it("generated presigned URL can be used to upload a file", async () => {
    const token = signToken();

    // Get presigned URL
    const presignRes = await request(app)
      .post("/v0/upload/presigned")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "test-upload.txt",
        contentType: "text/plain",
        folder: "datasets",
      });

    expect(presignRes.status).toBe(200);
    const { uploadUrl, key } = presignRes.body.data;
    uploadedKeys.push(key);

    // Upload using presigned URL
    const uploadRes = await axios.put(uploadUrl, "hello world", {
      headers: { "Content-Type": "text/plain" },
    });

    expect(uploadRes.status).toBe(200);

    // Verify file exists in MinIO
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: BUCKET, Key: key }),
    );
    expect(head.$metadata.httpStatusCode).toBe(200);
  });

  // ── 3. File retrieval via backend proxy ───────────────────────────────────

  it("GET /v0/upload/file/* returns file content", async () => {
    const key = `test-files/proxy-test-${Date.now()}.txt`;
    const content = "proxy test content";
    await uploadTestFile(key, content);

    const token = signToken();
    const res = await request(app)
      .get(`/v0/upload/file/${key}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.text).toBe(content);
  });

  // ── 4. File proxy returns correct content type ────────────────────────────

  it("GET /v0/upload/file/* returns correct Content-Type", async () => {
    const key = `test-files/content-type-test-${Date.now()}.json`;
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: Buffer.from('{"test": true}'),
        ContentType: "application/json",
      }),
    );
    uploadedKeys.push(key);

    const token = signToken();
    const res = await request(app)
      .get(`/v0/upload/file/${key}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/json");
  });

  // ── 5. File not found returns 404 ─────────────────────────────────────────

  it("GET /v0/upload/file/* returns 404 for non-existent file", async () => {
    const token = signToken();
    const res = await request(app)
      .get("/v0/upload/file/non-existent/file-that-does-not-exist.txt")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  // ── 6. File proxy requires auth ───────────────────────────────────────────

  // it('GET /v0/upload/file/* returns 401 without token', async () => {
  //     const res = await request(app)
  //         .get('/v0/upload/file/test-files/some-file.txt');

  //     expect(res.status).toBe(401);
  // });

  // ── 7. Nested path file retrieval ─────────────────────────────────────────

  it("GET /v0/upload/file/* handles nested paths like XAI-039/shap/result.json", async () => {
    const key = `XAI-test-${Date.now()}/shap/generic.json`;
    const content = JSON.stringify({ predictions: [], model_name: "test" });
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: Buffer.from(content),
        ContentType: "application/json",
      }),
    );
    uploadedKeys.push(key);

    const token = signToken();
    const res = await request(app)
      .get(`/v0/upload/file/${key}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    const body = JSON.parse(res.text);
    expect(body.model_name).toBe("test");
  });

  // // ── 8. Presigned URL without auth returns 401 ─────────────────────────────

  // it('POST /v0/upload/presigned returns 401 without token', async () => {
  //     const res = await request(app)
  //         .post('/v0/upload/presigned')
  //         .send({ fileName: 'test.png', contentType: 'image/png', folder: 'datasets' });

  //     expect(res.status).toBe(401);
  // });

  // it('POST /v0/upload/presigned works without token (public route)', async () => {
  //     const res = await request(app)
  //         .post('/v0/upload/presigned')
  //         .send({ fileName: 'test.png', contentType: 'image/png', folder: 'datasets' });

  //     expect(res.status).toBe(200); // public route — no auth needed
  //     expect(res.body.data.uploadUrl).toBeDefined();
  // });

  // ── 9. Large file presigned URL generation ────────────────────────────────

  it("POST /v0/upload/presigned handles model file type", async () => {
    const token = signToken();
    const res = await request(app)
      .post("/v0/upload/presigned")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fileName: "resnet_model.pkl",
        contentType: "application/octet-stream",
        folder: "models",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.key).toContain("models/");
    expect(res.body.data.uploadUrl).toContain("X-Amz-Signature");
  });

  // ── 10. File list ─────────────────────────────────────────────────────────

  it("GET /v0/upload/files returns list of files", async () => {
    const token = signToken();
    const res = await request(app)
      .get("/v0/upload/files")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
