import "dotenv/config";
import { sheetCases, sheetCaseProse } from "../src/checks/sheetCases.js";
const all = sheetCases();
for (const id of process.argv.slice(2)) { const c = all.find((x) => x.id === id); console.log(`== ${id}\n${c ? sheetCaseProse(c, 47053) : "not found"}\n`); }
