// PROCOL DEMO (198678): the executor's saved Procol Support session in procol-rca-wt (never a typed code).
// Run with procol-ui-tests' own CLI: ../../procol-ui-tests/node_modules/.bin/playwright test -c playwright.demo.config.ts
process.env.COMPANY_ID = process.env.COMPANY_ID ?? "198678";
export default ({
  testDir: "./tests",
  timeout: 900_000,
  expect: { timeout: 20_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "spec-results.json" }], ["html", { open: "never", outputFolder: "report" }]],
  use: {
    baseURL: "https://cpanel.ag-ri.in",
    storageState: "/Users/animesh/Desktop/procol-rca-wt/procol-ui-tests/.auth/browser-session.json",
    viewport: { width: 1440, height: 900 },
    channel: "chrome",
    navigationTimeout: 90_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
