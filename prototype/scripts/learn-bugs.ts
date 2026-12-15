// Learn every bug in the team's bug sheets (only the new or changed ones): `npm run learn:bugs`
//   --dir <folder>[,<folder>]   other bug folders (default SPINE_BUG_DIRS, or the team's test-cases folder)
//   --force                     read every workbook again even when its file time has not changed (still learns only new bugs)
//   --show "<requirement text>" print what the case writer would be told for this text, then stop
import "dotenv/config";
import { learnFromSheets, lessonsSummary, lessonsText } from "../src/learn/bugLessons.js";

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
if (opt("--show")) {
  console.log(lessonsText(opt("--show")!, 8) || "(nothing fits, or lessons are off)");
  process.exit(0);
}
const dirs = opt("--dir")?.split(",");
const r = await learnFromSheets({ dirs, force: args.includes("--force"), say: (l) => console.log(l) });
console.log(JSON.stringify({ ...r, now: lessonsSummary() }, null, 1));
process.exit(0);
