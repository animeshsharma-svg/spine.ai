#!/usr/bin/env python3
"""Build spine's PRODUCT KNOWLEDGE index (RAG) — what Procol is, how its screens work, and how the team writes cases.

    python3 -P scripts/build_product_rag.py            → data/rag/product-index.json (local only, never committed)

What goes in, one chunk per piece, each on a SHELF:
  house      every case of the team's own hand-written sheets (the "Test cases creation" chat's output: In-Principle
             Approval, Serial bidding, Tie ranking, Template validations, PO Amendment, Approval routing, …). They are
             the examples of depth and voice the case writer copies, and they carry real product behaviour.
  product    the Notion knowledge base and the product notes (prototype/knowledge/**.md), and the product test-case
             documents derived from Notion (test-cases/product-*.md).
  chat       what the tester said about the product, and the summaries written back, in the team's working chats
             (In-Principle Approval, Serial bidding, Tie ranking, test-case creation, the master reference …).
  bug-hunt   the same from the platform bug-hunt chat (17–26 Nov 2026). It is useful knowledge, but it names the bugs
             the "spine bug-finding metric" measures — so it is on its own shelf, and SPINE_METRIC_MODE=1 leaves it out.
Bug sheets (any file with "bug" in its name) are never read. Secrets are masked before anything is stored.

Retrieval is BM25 over words (src/rag/productRag.ts) — it needs no model and no budget.
"""
import glob, json, math, os, re, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
SPINE = os.path.dirname(HERE)
OUT = os.path.join(SPINE, "data", "rag", "product-index.json")
TC_DIRS = [os.environ.get("SPINE_TEST_CASES", "/Users/animesh/Desktop/procol/test-cases")]
CHATS_DIR = os.path.expanduser("~/.claude/projects/-Users-animesh-Desktop-procol")
# the team's working chats (transcript file → shelf). The bug-hunt chat is kept apart (see above).
CHATS = {
    "5d27f71c-17d6-443c-be8a-d576f68bf0e2": ("chat", "Test cases creation"),
    "244b864c-ea86-4f90-91db-2e15fd5c68a1": ("chat", "In-Principle Approval testing"),
    "0243e723-2813-4c64-bf62-0159bfd60047": ("chat", "Tie bid testing (DLF)"),
    "98020602-dfce-4606-b082-ab4a2eea5d7d": ("chat", "Serial bidding RFQ to auction testing"),
    "3ce94989-8ba2-455c-815e-eb3dba7241d8": ("chat", "Procol test automation master reference"),
    "f9cb15d1-0780-4694-8954-a5a5bc10390e": ("bug-hunt", "I'm building an autonomous QA platform (bug hunt)"),
}

# ── secrets never stored ─────────────────────────────────────────────────────────────────────────────────────
SECRET = [
    (re.compile(r"eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}(\.[A-Za-z0-9_\-]+)?"), "[token]"),
    (re.compile(r"\b[A-Za-z0-9+/]{40,}={0,2}"), "[token]"),
    (re.compile(r"(?i)(otp|code|password|passwd|pwd|pin)\s*[:=]?\s*\d{4,8}\b"), r"\1 [masked]"),
    (re.compile(r"\b\d{10}\b\s+\d{6}\b"), "[login masked]"),
    (re.compile(r"\b[6-9]\d{9}\b"), "[phone]"),
    (re.compile(r"(?i)(access[-_ ]?token|authorization|api[-_ ]?key|secret)\s*[:=]\s*\S+"), r"\1: [masked]"),
    (re.compile(r"\b[\w.+-]+@(?!example\.com)[\w-]+\.[\w.]+\b"), "[email]"),
]
def mask(t):
    for rx, to in SECRET: t = rx.sub(to, t)
    return t

STOP = set("""a an the and or of to in on at for by with from is are was were be been it its this that these those as if then than
so not no yes do does did can could should would will shall may might must has have had i you we they he she them our your their
my me us what which who whom when where why how all any each every some more most other such only own same too very just also
into out up down over under again once here there about after before while during per via""".split())
def tokens(t):
    out = []
    for w in re.findall(r"[a-z0-9]+", t.lower()):
        if len(w) < 2 or w in STOP: continue
        for suf in ("ings", "ing", "ies", "es", "ed", "s"):
            if len(w) > len(suf) + 3 and w.endswith(suf): w = w[: -len(suf)] + ("y" if suf == "ies" else ""); break
        out.append(w)
    return out

docs = []
def add(shelf, kind, source, title, text, meta=None):
    text = mask(re.sub(r"[ \t]+", " ", text).strip())
    if len(text) < 60: return
    docs.append({"shelf": shelf, "kind": kind, "source": source, "title": mask(title)[:200], "text": text[:2400], **({"meta": meta} if meta else {})})

# ── 1. the team's own case sheets (house) ────────────────────────────────────────────────────────────────────
def house_sheets():
    try: import openpyxl
    except ImportError: print("openpyxl missing — house sheets skipped"); return
    for d in TC_DIRS:
        for f in sorted(glob.glob(os.path.join(d, "*.xlsx"))):
            name = os.path.basename(f)
            if re.search(r"bug|report|catalog|results|execution|suite|summary", name, re.I): continue
            try: wb = openpyxl.load_workbook(f, read_only=True)
            except Exception: continue
            n = 0
            for ws in wb.worksheets:
              head = None
              for r in ws.iter_rows(values_only=True):
                  if head is None:
                      if r and sum(1 for c in r if c) >= 5: head = [str(c or "").strip() for c in r]
                      continue
                  if not r or not r[0]: continue
                  row = {h: ("" if v is None else str(v)) for h, v in zip(head, r)}
                  def g(*ks, _row=row):
                      for x in ks:  # an exact header first, then one that starts with it (never an ID column for a text field)
                          for k in _row:
                              if k.lower() == x.lower() and _row[k]: return _row[k]
                      for x in ks:
                          for k in _row:
                              if k.lower().startswith(x.lower()) and _row[k] and ("id" not in k.lower().split() or "id" in x.lower()): return _row[k]
                      return ""
                  title, steps, exp = g("Test Case Title", "Test Scenario", "Test Case", "Test"), g("Test Steps", "Steps", "Test Case Description"), g("Expected")
                  if not (title and steps and exp): continue
                  meta = {"id": g("Test Case ID", "Test ID", "TC ID", "ID", "Scenario ID"), "module": g("Module", "Area"), "scenario": g("Scenario"), "title": title,
                          "role": g("User Role", "Role"), "portal": g("Portal"), "pre": g("Pre-condition", "Precondition"), "configs": g("Configs"),
                          "data": g("Test Data"), "steps": steps, "expected": exp, "priority": g("Priority"), "type": g("Test Type", "Type")}
                  feature = re.sub(r"(_Test_Cases.*|\.xlsx)$", "", name).replace("_", " ")
                  text = f"{feature} | {meta['module']} | {meta['scenario']} | {title}\nPre-conditions: {meta['pre']}\nSteps: {steps}\nExpected: {exp}"
                  add("house", "case", name, title, text, {**meta, "feature": feature})
                  n += 1
            print(f"house  {n:4d}  {name}")

# ── 2. product knowledge (Notion KB + notes + Notion-derived product docs) ───────────────────────────────────
def split_md(path, shelf, kind, max_chars=1800):
    t = open(path, encoding="utf-8", errors="ignore").read()
    if re.search(r"PB-\d{2}|Platform_Bug_Hunt", t): print("skip (names hunt bugs):", path); return 0
    parts = re.split(r"\n(?=#{2,4} )", t)
    title0 = (re.search(r"^# (.+)$", t, re.M) or [None, os.path.basename(path)])[1]
    n = 0
    for p in parts:
        head = (re.match(r"#{2,4} (.+)", p) or [None, title0])[1]
        for i in range(0, len(p), max_chars):
            add(shelf, kind, os.path.relpath(path, SPINE) if path.startswith(SPINE) else os.path.basename(path), f"{title0} › {head}", p[i:i + max_chars]); n += 1
    return n
def product_docs():
    n = 0
    for f in glob.glob(os.path.join(SPINE, "knowledge", "**", "*.md"), recursive=True):
        if os.path.basename(f) in ("product-questions.md", "product-questionnaire.md"): continue  # questions, not knowledge (the answers are read live)
        n += split_md(f, "product", "note")
    for d in TC_DIRS:
        for f in glob.glob(os.path.join(d, "product-*.md")): n += split_md(f, "product", "product-case")
    print(f"product {n} chunks")

# ── 3. the team's working chats: what the tester said, and what was found and written back ──────────────────
def chats():
    for fid, (shelf, label) in CHATS.items():
        p = os.path.join(CHATS_DIR, fid + ".jsonl")
        if not os.path.exists(p): print("chat missing:", label); continue
        n = 0
        for line in open(p, errors="ignore"):
            try: d = json.loads(line)
            except Exception: continue
            m = d.get("message", {}); c = m.get("content"); role = m.get("role")
            texts = [c] if isinstance(c, str) else [x.get("text", "") for x in c if isinstance(x, dict) and x.get("type") == "text"] if isinstance(c, list) else []
            for t in texts:
                if not t or t.startswith("<") or t.startswith("This session is being") or t.startswith("Base directory") or t == "Tool loaded.": continue
                if role == "assistant" and len(t) < 300: continue
                if role == "user" and len(t) < 40: continue
                who = "The tester said" if role == "user" else "Summary written back"
                for i in range(0, len(t), 1800):
                    add(shelf, "chat-user" if role == "user" else "chat-summary", label, f"{label} — {who}", t[i:i + 1800]); n += 1
        print(f"{shelf:8s} {n:4d}  {label}")

# ── 4. the feature notes the prompts use (prompts/knowledge/*.md) ────────────────────────────────────────────
def feature_notes():
    n = 0
    for f in sorted(glob.glob(os.path.join(SPINE, "prompts", "knowledge", "*.md"))):
        t = open(f, encoding="utf-8", errors="ignore").read()
        fm = re.match(r"^---\n(.*?)\n---\n?", t, re.S)
        title = (re.search(r"^title:\s*(.+)$", fm.group(1), re.M).group(1) if fm and re.search(r"^title:", fm.group(1), re.M) else os.path.basename(f)[:-3].replace("-", " "))
        body = t[fm.end():] if fm else t
        for para in re.split(r"\n\s*\n", body):
            shelf = "bug-hunt" if re.search(r"tends to go wrong|\bbugs?\b", para, re.I) else "product"
            add(shelf, "feature-note", "prompts/knowledge/" + os.path.basename(f), f"{title} — what the team learnt", para); n += 1
    print(f"product {n:4d}  feature notes")

# ── 5. cited product facts and the app's own messages (scripts/export-structured-knowledge.ts → data/rag/structured.json)
def structured():
    p = os.path.join(SPINE, "data", "rag", "structured.json")
    if not os.path.exists(p): print("structured.json missing — run: npx tsx scripts/export-structured-knowledge.ts"); return
    n = collections.Counter()
    for c in json.load(open(p)):
        if c["kind"] == "product-fact":
            add("product", "product-fact", c["source"], re.sub(r"^fact:", "", c["title"]).replace(".", " › ").replace("_", " "), c["text"]); n["fact"] += 1
        elif c["kind"] == "error-code":
            m = re.search(r'"(.+?)"\.', c["text"])
            if not m or len(m.group(1)) < 12: continue
            # the message a person sees, in words; the code and the file stay out of the words that are searched
            add("product", "message", "the app's own messages", f"Message the app shows: {m.group(1)[:120]}", f'The app refuses with the message "{m.group(1)}". {c["text"][:500]}'); n["message"] += 1
    print("product", dict(n))

# ── 6. the notes kept between working chats (hard-won facts about screens, rules and traps) ──────────────────
BUGGY = re.compile(r"\bPB-\d+|\b[A-Z]{2,4}-?\d{2}\b.{0,40}\b(bug|fail)|\bbugs?\b|\bdefects?\b|\bB\d{2}\b", re.I)
def team_notes():
    n = collections.Counter()
    for f in sorted(glob.glob(os.path.join(CHATS_DIR, "memory", "procol-*.md"))):
        t = open(f, encoding="utf-8", errors="ignore").read()
        t = re.sub(r"^---\n.*?\n---\n", "", t, flags=re.S)
        name = os.path.basename(f)[:-3].replace("procol-", "").replace("-", " ")
        for para in re.split(r"\n\s*\n|\n(?=- )", t):
            if re.search(r"artifact/|commit [0-9a-f]{7}|scripts?/|\.xlsx|\.ts\b|npm run", para) and len(para) < 400: continue  # where files are, not what the product does
            shelf = "bug-hunt" if BUGGY.search(para) else "chat"
            add(shelf, "team-note", "notes: " + name, f"Team notes — {name}", para); n[shelf] += 1
    print("notes ", dict(n))

house_sheets(); product_docs(); chats(); feature_notes(); structured(); team_notes()

# ── BM25 postings ──────────────────────────────────────────────────────────────────────────────────────────
post = collections.defaultdict(list); lens = []
for i, d in enumerate(docs):
    tf = collections.Counter(tokens(d["text"]))
    for w in tokens(d["title"]): tf[w] += 3
    m = d.get("meta") or {}
    for w in tokens(" ".join(str(m.get(k, "")) for k in ("feature", "module", "scenario"))): tf[w] += 2
    lens.append(sum(tf.values()))
    for w, k in tf.items(): post[w].append([i, k])
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({"v": 2, "builtAt": __import__("datetime").datetime.now().astimezone().isoformat(timespec="seconds"), "n": len(docs), "avgdl": sum(lens) / max(1, len(lens)),
           "lens": lens, "docs": docs, "post": post}, open(OUT, "w"), ensure_ascii=False)
print(f"{len(docs)} chunks, {len(post)} terms → {OUT} ({os.path.getsize(OUT) // 1024} KB)",
      dict(collections.Counter(d["shelf"] for d in docs)))
