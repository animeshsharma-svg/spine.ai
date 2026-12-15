// With the run's exclusions set, does spine's knowledge still hand the writer anything from the original sheets,
// testing chats, notes or bug lessons for a feature? Prints every source a writer-like query reaches.
import "dotenv/config";
import { productSearch, houseExamples, productBrief } from "../src/rag/productRag.js";
import { lessonsFor } from "../src/learn/bugLessons.js";
const qs = process.argv.slice(2);
const bad = /In_Principle_Approval_Test_Cases|Tie_Ranking_Test_Cases|In-Principle Approval testing|Tie bid testing|Test cases creation|notes: in principle approval|notes: tie ranking|knowledge\/in-principle-approval\.md|knowledge\/tie-ranking\.md/i;
let leaks = 0;
for (const q of qs) {
  const hits = productSearch(q, { k: 40, shelves: ["product", "chat", "answer", "bug-hunt", "house"] as any });
  const srcs = [...new Set(hits.map((h) => `${h.shelf}:${h.source}`))];
  const ex = houseExamples(q, 6).map((h: any) => h.feature ?? h.title);
  const brief = productBrief(q);
  const lr = lessonsFor(q); const les = JSON.stringify(lr);
  const l = srcs.filter((x) => bad.test(x)).length + (bad.test(brief) ? 1 : 0) + (/TIE-B\d|In-Principle Approval - Bugs|Tie Ranking - Bugs/.test(les) ? 1 : 0);
  leaks += l;
  console.log(`== "${q}" → ${srcs.length} sources, leaks ${l}`);
  console.log("   sources:", srcs.slice(0, 12).join(" | "));
  console.log("   team examples:", ex.join(" | ") || "(none)");
  console.log("   lessons:", lr.lessons.map((x: any) => x.key).join(", ") || "(none)", "| patterns:", lr.patterns.map((x: any) => x.id).join(", "));
}
console.log(leaks ? `LEAKS: ${leaks}` : "NO LEAKS");
