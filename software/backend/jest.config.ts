import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: [
    "**/__tests__/integration/**/*.test.ts",
    "**/__tests__/unit/**/*.test.ts",
  ],
  reporters: [
    "default",
    [
      "jest-html-reporter",
      {
        pageTitle: "MXAI Backend Test Report",
        outputPath: "./test-report.html",
        includeFailureMsg: true,
        includeConsoleLog: false,
      },
    ],
  ],
  transform: {
    "^.+\\.ts$": "ts-jest",
  },
  setupFiles: ["<rootDir>/src/__tests__/integration/setup.ts"],
  setupFilesAfterEnv: [
    "<rootDir>/src/__tests__/integration/setupAfterFramework.ts",
  ],
  transformIgnorePatterns: ["node_modules/(?!(uuid)/)"],
  globals: {
    "ts-jest": {
      useESM: false,
      tsconfig: {
        esModuleInterop: true,
      },
    },
  },
};

export default config;
