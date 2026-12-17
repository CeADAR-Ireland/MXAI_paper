/**
 * External Services Integration Tests
 * =====================================
 * Mocks xai-services (Flask), which is not mocked or provisioned anywhere
 * else, so nothing here should ever reach a real host.
 */

import request from "supertest";
import nock from "nock";
import { generateKeyPairSync } from "crypto";
import jwt from "jsonwebtoken";
import app from "../../server";
import Explanation from "../../models/explanation.model";
import { waitForMongoConnection } from "./waitForMongo";

beforeAll(waitForMongoConnection, 20000);

beforeAll(async () => {
  await Explanation.deleteOne({ explanation_id: "XAI-001" });
});

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

// The mocked Keycloak is derived from KEYCLOAK_ISSUER (e.g. https://host/realms/my-realm),
// the same variable the backend validates tokens against.
const ISSUER = (process.env.KEYCLOAK_ISSUER || "").replace(/\/+$/, "");
if (!ISSUER) {
  throw new Error("KEYCLOAK_ISSUER must be set to run the external tests");
}
const KEYCLOAK_HOST = new URL(ISSUER).origin;
const JWKS_PATH = `${new URL(ISSUER).pathname}/protocol/openid-connect/certs`;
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
      sub: "test-user-ext",
      preferred_username: "testuser",
      email: "testuser@example.com",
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

// Seeds a minimal explanation with one method already in-flight, the way
// createExplanation leaves it before Flask calls back.
async function seedExplanation(explanationId: string) {
  await Explanation.create({
    explanation_id: explanationId,
    user_id: "test-user-ext",
    context: {
      purpose: "test",
      task_type: "classification",
      predict_type: "binary",
    },
    resources: {
      dataset: {
        key: "datasets/test.csv",
        url: "http://localhost:9302/uploads/datasets/test.csv",
      },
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

describe("xai-services call", () => {
  it("POST create-explanation flow reaches xai-services with the payload", async () => {
    const scope = nock(XAI_SERVICE_URL)
      .post("/api/xai/explain")
      .reply(200, { status: "accepted" });

    const token = signToken();
    const res = await request(app)
      .post("/v0/explanation")
      .set("Authorization", `Bearer ${token}`)
      .send({
        mxai_purpose: "test",
        modality: "Tabular",
        mxai_method: ["shap"],
        task_type: "classification",
        predict_type: "binary",
        dataset_file_key: "datasets/test.csv",
        dataset_file_url: "http://localhost:9302/mxai-data/datasets/test.csv",
        model_file_key: "models/test.pkl",
        model_file_url: "http://localhost:9302/mxai-data/models/test.pkl",
      });
    if (![200, 201, 202].includes(res.status)) {
      console.log(
        "CREATE EXPLANATION FAILED:",
        res.status,
        JSON.stringify(res.body),
      );
    }

    expect([200, 201, 202]).toContain(res.status);

    // processExplanationMethods runs in setImmediate — give it a tick

    const start = Date.now();
    while (!scope.isDone() && Date.now() - start < 5000) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    expect(scope.isDone()).toBe(true);
  });
});

describe("job status callback", () => {
  it("accepts a successful job-status callback", async () => {
    const explanationId = `XAI-test-job-status-${Date.now()}`;
    await seedExplanation(explanationId);

    const res = await request(app)
      .post("/v0/explanation/get-job-status")
      .send({
        explanation_id: `${explanationId}_shap`,
        parent_explanation_id: explanationId,
        method: "shap",
        status: "success",
        result: [
          {
            file_name: "out.json",
            file_path: "x",
            url: "x",
            extension: "json",
          },
        ],
      });

    expect(res.status).toBe(200);
  });
});
