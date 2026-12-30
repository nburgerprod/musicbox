import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:4173",
    // Set CHROMIUM to use a browser that's already installed instead of Playwright's own.
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: true },
});
