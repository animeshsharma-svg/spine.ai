import { defineConfig } from "@playwright/test";
// Regression suite for cases that passed with the executor agent. Signed in as the company's buyer through the saved
// browser session (made by procol-ui-tests/scripts/poa/browser-session.ts — never a typed code).
export default defineConfig({
  testDir: "./tests",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "report" }]],
  use: {
    baseURL: "https://cpanel.ag-ri.in",
    storageState: "/Users/animesh/Desktop/procol/procol-ui-tests/.auth/browser-session.json",
    viewport: { width: 1440, height: 900 },
    channel: "chrome",
    navigationTimeout: 90_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
