/**
 * The memory's file store (no SPINE_DB_URL): chunks in a JSON file, vectors in a
 * Float32 .bin beside it, and the old single-file layout still readable.
 *
 *   node --import tsx --test scripts/rag-store-unit-tests.ts
 *
 * Written to a temporary folder — never data/vector-store.json. No network.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { fileStoreExists, readFileStore, saveFileStore, vectorsPathFor, type Chunk } from "../src/rag/knowledgeBase.js";
import { similarity } from "../src/rag/embedder.js";

const chunk = (id: string, text: string): Chunk => ({ id, source: "lessons/x.md", kind: "lesson", module: "events", labels: [id], text });
// Values Float32 holds exactly, so equality is exact after the round trip.
const VECTORS = [
  [0.5, -0.25, 0, 1],
  [0.125, 0.75, -1, 0.5],
  [-0.5, 0.25, 0.5, -0.125],
];

function tempStore(): { dir: string; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "spine-store-"));
  return { dir, path: join(dir, "vector-store.json") };
}

describe("rag file store", () => {
  test("split layout: chunks JSON + Float32 vectors round-trip, no vector inside the JSON", () => {
    const { dir, path } = tempStore();
    try {
      const chunks = VECTORS.map((_, i) => chunk(`c${i}`, `text ${i} — “quoted” ünïcode`));
      saveFileStore(chunks, VECTORS, "slingring:test@4", path);
      assert.equal(vectorsPathFor(path), join(dir, "vector-store.vectors.bin"));
      assert.equal(statSync(vectorsPathFor(path)).size, 3 * 4 * 4);
      const json = readFileSync(path, "utf8");
      assert.match(json, /^\{"format":2,/);
      assert.doesNotMatch(json, /"embedding"/);
      assert.ok(fileStoreExists(path));

      const back = readFileStore(path);
      assert.equal(back.embedder, "slingring:test@4");
      assert.equal(back.chunks.length, 3);
      back.chunks.forEach((c, i) => {
        assert.equal(c.id, `c${i}`);
        assert.equal(c.text, `text ${i} — “quoted” ünïcode`);
        assert.deepEqual(c.labels, [`c${i}`]);
        assert.ok(c.embedding instanceof Float32Array);
        assert.deepEqual(Array.from(c.embedding!), VECTORS[i]);
      });
      // Retrieval scores a Float32Array view against a number[] query.
      assert.equal(similarity(VECTORS[0], back.chunks[0].embedding!), 0.25 + 0.0625 + 1);
      // Nothing left behind but the two files.
      assert.deepEqual(readdirSync(dir).sort(), ["vector-store.json", "vector-store.vectors.bin"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("the single-file layout written before 11 Dec 2026 still loads", () => {
    const { dir, path } = tempStore();
    try {
      const chunks = VECTORS.map((v, i) => ({ ...chunk(`c${i}`, `old ${i}`), embedding: v }));
      writeFileSync(path, JSON.stringify({ builtAt: "2026-11-01T00:00:00.000Z", embedder: "local:Xenova/all-MiniLM-L6-v2", chunks }));
      assert.ok(fileStoreExists(path));
      const back = readFileStore(path);
      assert.equal(back.embedder, "local:Xenova/all-MiniLM-L6-v2");
      assert.deepEqual(back.chunks.map((c) => c.embedding), VECTORS);
      // A store from before the embedder was recorded is assumed local.
      writeFileSync(path, JSON.stringify({ builtAt: "2026-09-01T00:00:00.000Z", chunks }));
      assert.equal(readFileStore(path).embedder, "local:Xenova/all-MiniLM-L6-v2");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a split store with its vectors missing or cut short is refused, not half-read", () => {
    const { dir, path } = tempStore();
    try {
      saveFileStore(VECTORS.map((_, i) => chunk(`c${i}`, `t${i}`)), VECTORS, "slingring:test@4", path);
      truncateSync(vectorsPathFor(path), 20);
      assert.throws(() => readFileStore(path), /disagree/);
      rmSync(vectorsPathFor(path));
      assert.equal(fileStoreExists(path), false);
      assert.throws(() => readFileStore(path), /missing vector-store\.vectors\.bin/);
      assert.equal(fileStoreExists(join(dir, "absent.json")), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("vectors that do not match the chunks are refused before anything is written", () => {
    const { dir, path } = tempStore();
    try {
      const chunks = VECTORS.map((_, i) => chunk(`c${i}`, `t${i}`));
      assert.throws(() => saveFileStore(chunks, VECTORS.slice(0, 2), "x", path), /2 vectors for 3 chunks/);
      assert.throws(() => saveFileStore(chunks, [VECTORS[0], VECTORS[1], [1, 2]], "x", path), /vector 2 has 2 numbers/);
      assert.equal(existsSync(path), false);
      assert.deepEqual(readdirSync(dir), []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an empty build saves and loads as an empty store", () => {
    const { dir, path } = tempStore();
    try {
      saveFileStore([], [], "local:Xenova/all-MiniLM-L6-v2", path);
      assert.deepEqual(readFileStore(path).chunks, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
