// One Playwright for the whole suite: the copy spine's plan runner (procol-ui-tests) uses, so a spec that calls
// runPlan does not load @playwright/test twice (14 Dec: 6 spine-plan specs failed with "Requiring @playwright/test second time").
import { createRequire } from "node:module";
// 14 Dec 23:15: ONE copy — the suite's own node_modules (a link to the main checkout's procol-ui-tests/node_modules); run the
// CLI from agents/pw-regression/node_modules/.bin/playwright. Specs run spine plans in a child process, never in-process.
// PW_COPY=wt (the spine-plan pass, run with the CLI of procol-rca-wt/procol-ui-tests): the copy spine's plan runner loads
const pw = createRequire(import.meta.url)(process.env.PW_COPY === "wt" ? "/Users/animesh/Desktop/procol-rca-wt/procol-ui-tests/node_modules/@playwright/test/index.js" : "@playwright/test");
export const test: any = pw.test;
export const expect: any = pw.expect;
