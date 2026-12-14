/** npx tsx scripts/asset-cache-unit-tests.ts — which Procol files are kept on disk between runs (13 Dec 2026) */
import { HASHED_ASSET, assetFile } from "../src/support/assetCache.js";
let failed = 0;
const ok = (n: string, c: boolean) => { console.log(`${c ? "✓" : "✗"} ${n}`); if (!c) failed++; };
ok("the main bundle is kept", HASHED_ASSET.test("https://cpanel.ag-ri.in/assets/index-MzWtoA7m.js"));
ok("the vendor bundle is kept", HASHED_ASSET.test("https://cpanel.ag-ri.in/assets/vendor-WKMJt0GD.js"));
ok("a stylesheet is kept", HASHED_ASSET.test("https://cpanel.ag-ri.in/assets/index-ZT03wOBF.css"));
ok("the vendor portal's chunk is kept", HASHED_ASSET.test("https://quotes.ag-ri.in/static/js/2.0e40a207.chunk.js"));
ok("the vendor portal's main file is kept", HASHED_ASSET.test("https://quotes.ag-ri.in/static/js/main.ccb5ed04.chunk.js"));
ok("a file with no hash is not", !HASHED_ASSET.test("https://cpanel.ag-ri.in/assets/logo.png"));
ok("the page itself is not", !HASHED_ASSET.test("https://cpanel.ag-ri.in/home"));
ok("an API call is not", !HASHED_ASSET.test("https://rfx-uat-api.ag-ri.in/v1/dashboard_configuration"));
ok("each host keeps its own copy", assetFile("https://a.example/assets/x-12345678.js") !== assetFile("https://b.example/assets/x-12345678.js"));
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
