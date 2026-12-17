/**
 * Internal Integration Tests
 * ===========================
 * Tests internal service connections:
 *   - MongoDB connection and basic operations
 *   - Server health endpoint
 *   - API routes availability
 *   - MinIO internal connectivity
 *
 * These run against real services spun up in CI
 * (mongodb + minio as GitLab services).
 */

import request from "supertest";
import mongoose from "mongoose";
import app from "../../server";
import { waitForMongoConnection } from "./waitForMongo";

// ─── MongoDB Connection Tests ─────────────────────────────────────────────────
beforeAll(waitForMongoConnection, 20000);

describe("Internal — MongoDB Connection", () => {
  it("connects to MongoDB successfully", async () => {
    // Poll until connected, up to 10s (Atlas takes longer than local Mongo)
    expect(mongoose.connection.readyState).toBe(1);
  });

  it("connects to the correct test database", async () => {
    expect(mongoose.connection.name).toBe("xai_management_test");
  });

  it("can write and read a document", async () => {
    const TestSchema = new mongoose.Schema({ name: String, ts: Date });
    const TestModel =
      mongoose.models.InternalTest ||
      mongoose.model("InternalTest", TestSchema);

    const doc = await TestModel.create({
      name: "internal-test",
      ts: new Date(),
    });

    expect(doc._id).toBeDefined();
    expect(doc.name).toBe("internal-test");

    // Cleanup
    await TestModel.deleteOne({ _id: doc._id });
  });

  it("can query an empty collection without error", async () => {
    const TestSchema = new mongoose.Schema({ name: String });
    const TestModel =
      mongoose.models.InternalTestQuery ||
      mongoose.model("InternalTestQuery", TestSchema);

    const docs = await TestModel.find({});
    expect(Array.isArray(docs)).toBe(true);
  });
});

// ─── Health Endpoint Tests ────────────────────────────────────────────────────

describe("Internal — Health Endpoint", () => {
  it("GET /health returns 200", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
  });

  it("GET /health returns valid JSON", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["content-type"]).toMatch(/json/);
    expect(res.body).toBeDefined();
  });

  it("GET / returns API info", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("XAI Management API");
    expect(res.body.version).toBeDefined();
  });
});

// ─── API Routes Availability Tests ───────────────────────────────────────────

describe("Internal — API Routes", () => {
  it("GET /v0/explanation returns 401 without auth (route exists)", async () => {
    const res = await request(app).get("/v0/explanation");
    // 401 means route exists and is protected — not 404
    expect(res.status).toBe(401);
  });

  it("GET /v0/upload/files route exists", async () => {
    const res = await request(app).get("/v0/upload/files");
    expect(res.status).not.toBe(404);
  });

  it("GET /unknown-route returns 404", async () => {
    const res = await request(app).get("/this-route-does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

// ─── MinIO Internal Connectivity ─────────────────────────────────────────────

describe("Internal — MinIO Connectivity", () => {
  it("MinIO endpoint env var is set", () => {
    expect(process.env.MINIO_ENDPOINT).toBeDefined();
    expect(process.env.MINIO_ENDPOINT).not.toBe("");
  });

  it("MinIO credentials env vars are set", () => {
    expect(process.env.MINIO_ACCESS_KEY).toBeDefined();
    expect(process.env.MINIO_SECRET_KEY).toBeDefined();
  });

  it("MinIO bucket env var is set", () => {
    expect(process.env.MINIO_BUCKET).toBeDefined();
    expect(process.env.MINIO_BUCKET).toBe("mxai-data");
  });
});

// ─── Environment Configuration Tests ─────────────────────────────────────────

describe("Internal — Environment Configuration", () => {
  it("NODE_ENV is set to test", () => {
    expect(process.env.NODE_ENV).toBe("test");
  });

  it("KEYCLOAK_ISSUER is configured", () => {
    expect(process.env.KEYCLOAK_ISSUER).toBeDefined();
    expect(process.env.KEYCLOAK_ISSUER).toContain("uself-keycloak");
  });

  it("MONGODB_URI is configured", () => {
    expect(process.env.MONGODB_URI).toBeDefined();
    expect(process.env.MONGODB_URI).toContain("mongodb");
  });
});
