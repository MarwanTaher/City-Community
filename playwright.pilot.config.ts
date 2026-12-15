import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/pilot",
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:3219" },
  webServer: {
    command: "npm run start -- --port 3219",
    url: "http://127.0.0.1:3219/account",
    timeout: 45000,
  },
});
