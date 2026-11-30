/**
 * Writes spine's STRUCTURED knowledge (cited product facts, backend messages by code, which app may call what) to
 * data/rag/structured.json, for scripts/build_product_rag.py to put on the product shelf.
 *     npx tsx scripts/export-structured-knowledge.ts
 * Known bugs, customer tickets and run experience are left out: they are not product knowledge.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { structuredChunks } from "../src/rag/sources.js";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "rag", "structured.json");
const { chunks, counts, notes } = await structuredChunks();
const keep = chunks.filter((c: any) => ["product-fact", "error-code", "access-rule", "lesson"].includes(c.kind));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(keep.map((c: any) => ({ kind: c.kind, source: c.source, title: c.title ?? c.id ?? "", text: c.text, module: c.module ?? "" }))));
console.log(counts, notes.slice(0, 5), `→ kept ${keep.length} → ${out}`);
process.exit(0);
