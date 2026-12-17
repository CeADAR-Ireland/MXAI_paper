/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react()],
  assetsInclude: ["**/*.csv", "**/*.pkl"],
  server: {
    port: 3000,
    open: true,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/tests/setup.ts",
    reporters: ["default", "junit"],
    outputFile: {
      junit: "./test-report.xml",
    },
  },
});
