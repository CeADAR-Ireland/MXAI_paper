/**
 * Failure-Path Integration Tests
 * ================================
 * Dependency outages, bad credentials, timeouts, partial failures,
 * and unauthenticated mutations — none of this is covered elsewhere.
 */

import request from "supertest";
import nock from "nock";
import mongoose from "mongoose";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { generateKeyPairSync } from "crypto";
import jwt from "jsonwebtoken";
import app from "../../server";
import Explanation from "../../models/explanation.model";

beforeAll(async () => {
  await Explanation.deleteOne({ explanation_id: "XAI-001" });
});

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
      sub: "test-user-fail",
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

const XAI_SERVICE_URL = process.env.XAI_SERVICE_URL!;

beforeAll(() => {
  nock.disableNetConnect();
  nock.enableNetConnect(/127\.0\.0\.1|localhost/);
});

beforeEach(() => {
  nock(KEYCLOAK_HOST).get(JWKS_PATH).reply(200, buildJwks()).persist();
});

afterEach(() => {
  nock.cleanAll();
});

afterAll(() => {
  nock.enableNetConnect();
});

async function seedExplanation(explanationId: string) {
  await Explanation.create({
    explanation_id: explanationId,
    user_id: "test-user-fail",
    context: {
      purpose: "test",
      task_type: "classification",
      predict_type: "binary",
    },
    resources: {
      dataset: { key: "k", url: "u" },
      model: {
        key: "models/test.pkl",
        url: "http://localhost:9302/uploads/models/test.pkl",
      },
      output_dir: explanationId,
      results: {},
    },
    xai_config: { methods: ["shap"], method: "shap", modality: "Tabular" },
    execution: { status: "processing" },
  });
  await (Explanation as any).updateMethodStatus(
    explanationId,
    "shap",
    "processing",
    { started_at: new Date() },
  );
}

// ─── Dependency outage ──────────────────────────────────────────────────────

describe("MongoDB outage", () => {
  it("a connection attempt to an unreachable Mongo rejects instead of hanging", async () => {
    await expect(
      mongoose
        .createConnection("mongodb://127.0.0.1:1/nonexistent", {
          serverSelectionTimeoutMS: 1000,
        })
        .asPromise(),
    ).rejects.toThrow();
  });
});

describe("MinIO outage", () => {
  it("rejects when MinIO is unreachable", async () => {
    const client = new S3Client({
      endpoint: "http://127.0.0.1:1",
      region: "us-east-1",
      credentials: { accessKeyId: "x", secretAccessKey: "y" },
      forcePathStyle: true,
    });
    await expect(
      client.send(
        new ListObjectsV2Command({ Bucket: process.env.MINIO_BUCKET! }),
      ),
    ).rejects.toThrow();
  });
});

describe("MinIO bad credentials", () => {
  it("rejects with an auth error for wrong credentials against the real endpoint", async () => {
    const client = new S3Client({
      endpoint: process.env.MINIO_ENDPOINT!,
      region: "us-east-1",
      credentials: {
        accessKeyId: "wrong-key",
        secretAccessKey: "wrong-secret",
      },
      forcePathStyle: true,
    });
    await expect(
      client.send(
        new ListObjectsV2Command({ Bucket: process.env.MINIO_BUCKET! }),
      ),
    ).rejects.toThrow();
  });
});

// ─── Timeouts / partial failures ────────────────────────────────────────────

describe("xai-services timeout", () => {
  it("marks the method failed instead of crashing when xai-services times out", async () => {
    nock(XAI_SERVICE_URL)
      .post("/api/xai/explain")
      .replyWithError({
        code: "ECONNABORTED",
        message: "timeout of 300000ms exceeded",
      });

    const token = signToken();
    const res = await request(app)
      .post("/v0/explanation")
      .set("Authorization", `Bearer ${token}`)
      .send({
        mxai_purpose: "test-timeout",
        modality: "Tabular",
        mxai_method: ["shap"],
        task_type: "classification",
        predict_type: "binary",
        dataset_file_key: "datasets/test.csv",
        dataset_file_url: "http://localhost:9302/mxai-data/datasets/test.csv",
        model_file_key: "models/test.pkl",
        model_file_url: "http://localhost:9302/mxai-data/models/test.pkl",
      });

    expect([200, 201, 202]).toContain(res.status);
    const explanationId = res.body.data.explanation_id;

    await new Promise((r) => setTimeout(r, 300));

    const doc: any = await Explanation.findOne({
      explanation_id: explanationId,
    });
    expect(doc.getMethodStatus("shap").status).toBe("failed");
  }, 10000);
});

// ─── Bad callback payloads ──────────────────────────────────────────────────

describe("bad callback payloads", () => {
  it("does not 500 on a callback for an unknown explanation", async () => {
    const res = await request(app).post("/v0/explanation/get-job-status").send({
      explanation_id: "XAI-does-not-exist_shap",
      parent_explanation_id: "XAI-does-not-exist",
      method: "shap",
      status: "success",
      result: [],
    });
    expect(res.status).toBeLessThan(500);
  });

  it("does not 500 on an empty/malformed callback body", async () => {
    const res = await request(app)
      .post("/v0/explanation/get-job-status")
      .send({});
    expect(res.status).toBeLessThan(500);
  });
});

// ─── Unauthenticated mutations ──────────────────────────────────────────────

describe("unauthenticated mutations", () => {
  it("POST /v0/explanation requires auth", async () => {
    const res = await request(app).post("/v0/explanation").send({});
    expect(res.status).toBe(401);
  });

  it("POST /v0/upload/presigned requires auth", async () => {
    const res = await request(app).post("/v0/upload/presigned").send({});
    expect(res.status).toBe(401);
  });
});
