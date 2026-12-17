import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../../.env.test") });

process.env.NODE_ENV = "test";
process.env.KEYCLOAK_PATH = process.env.KEYCLOAK_PATH || "";
