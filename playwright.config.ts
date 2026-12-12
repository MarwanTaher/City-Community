import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: "http://127.0.0.1:3218",
    launchOptions: { executablePath: process.env.DEMO_CHROMIUM },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- --port 3218",
    url: "http://127.0.0.1:3218",
    timeout: 45000,
    env: { DEMO_TEST_DB: "1" },
  },
});
