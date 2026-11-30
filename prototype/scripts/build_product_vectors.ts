/**
 * MEANING VECTORS for the product-knowledge index — so "supplier cannot change the quote" finds a piece that says
 * "vendor's Revise is disabled" although no word is shared.
 *     npx tsx scripts/build_product_vectors.ts                (the gateway's embedder — a few cents for the whole index)
 *     SPINE_VECTORS=local npx tsx scripts/build_product_vectors.ts   (all-MiniLM-L6-v2 on this machine, no budget)
 * Scored 30 Nov 2026 with `npm run rag:eval`: see prompts/README.md for which one is worth switching on. Writes data/rag/product-vectors.bin (+ .json
 * with the index's build time: vectors of another build are ignored). Run after scripts/build_product_rag.py.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
// SPINE_VECTORS=local → the model on this machine (no budget); otherwise the gateway's embedder when its key is set
if (process.env.SPINE_VECTORS === "local") process.env.EMBEDDINGS_PROVIDER = "local";
const { embedMany, embedderId, ensureEmbedderReady } = await import("../src/rag/embedder.js");
console.log("embedder:", await ensureEmbedderReady());

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "rag");
const idx = JSON.parse(readFileSync(join(dir, "product-index.json"), "utf8"));
const texts: string[] = idx.docs.map((d: any) => `${d.title}. ${String(d.text).replace(/\s+/g, " ").slice(0, 900)}`);
let dims = 0;
let out: Float32Array | null = null;
const t0 = Date.now();
for (let i = 0; i < texts.length; i += 64) {
  const vecs = await embedMany(texts.slice(i, i + 64));
  if (!out) { dims = vecs[0].length; out = new Float32Array(texts.length * dims); }
  vecs.forEach((v, j) => out!.set(v, (i + j) * dims));
  if (i % 1280 === 0) console.log(`${i}/${texts.length}  ${Math.round((Date.now() - t0) / 1000)}s`);
}
writeFileSync(join(dir, "product-vectors.bin"), Buffer.from(out!.buffer));
writeFileSync(join(dir, "product-vectors.json"), JSON.stringify({ n: texts.length, dims, embedder: embedderId(), indexBuiltAt: idx.builtAt }));
console.log(`done: ${texts.length} × ${dims} (${embedderId()}) in ${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(0);
