#!/usr/bin/env python3
"""The statuses Procol's records move through, what the screen calls each one, and what sets it — no model.

  python3 scripts/statuses.py   → knowledge/product/statuses.md + .json

About 160 of the 3,161 record-only cases in the 30 Nov metric sessions recorded "the status after …". The server's
models list each record's statuses (enum status / state / …_status); the screen's English file names many of them
(the event status "buffer" shows "bidding ended"); and the server's code sets them (record.update(status: :x),
record.x!) inside a named method, with the condition it checks. Records that only switch active / inactive are left out.
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard and procol-backend.
"""
import json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
_rc = os.path.join(HERE, "required_checks.py")
_g = {"__file__": _rc, "__name__": "rc"}
_save = sys.argv; sys.argv = [sys.argv[0]]
exec(compile(open(_rc).read().split("# ── server ──")[0], _rc, "exec"), _g)
sys.argv = _save
show, grep, EN = _g["show"], _g["grep"], _g["EN"]
module_of, words, condition_in_words = _g["module_of"], _g["words"], _g["condition_in_words"]
BORING = {"in_active", "inactive", "active", "deleted", "disabled", "hidden", "enabled", "archived"}
SKIP_MODEL = re.compile(r"log|snapshot|tag|sidekiq|notification|automation|audit|version|cache|token|session|webhook|api_client|access_|chat|feedback|ai_|batch", re.I)

recs = []
for path, ln, text in grep("server", r"^[[:space:]]*enum[[:space:]]+:?\w*(status|state)\w*", ["app/models"]):
    if SKIP_MODEL.search(path): continue
    L = show("server", path); seg = " ".join(L[ln - 1:ln + 12])
    m = re.search(r"enum\s+:?(\w+)\s*(?:=>|:)?\s*\{([^}]*)\}", seg) or re.search(r"enum\s+:?(\w+)\s*,\s*\{([^}]*)\}", seg)
    if not m: continue
    col = m.group(1)
    vals = re.findall(r":?['\"]?(\w+)['\"]?\s*(?:=>|:)\s*['\"]?\w+['\"]?", m.group(2))
    vals = [v for v in vals if not v.isdigit()]
    if not vals or set(vals) <= BORING: continue
    model = re.sub(r"\.rb$", "", path.split("/")[-1])
    recs.append({"record": words(model), "model": model, "column": col, "values": vals, "file": path, "module": module_of(path)[1]})

# what the screen calls a status: an English entry under a key that mentions status / state whose last part is the value
labels = collections.defaultdict(list)   # leaf → [(key path, words)]
for k, v in EN.items():
    if not isinstance(v, str) or not re.search(r"status|state|stage", k, re.I) or len(v) > 40 or "{{" in v: continue
    leaf = re.sub(r"(?<=[a-z])(?=[A-Z])", "_", k.split(".")[-1]).lower().replace(" ", "_")
    labels[leaf].append((k.lower(), v))
# the words a record's screen keys use (a label counts only under a key about that record)
KEYWORDS = {"trade_request": ["order", "event", "trade", "auction", "rfq"], "event_group": ["event", "project"], "proposal": ["proposal", "award"],
            "purchase_order": ["po", "purchaseorder", "purchase_order"], "purchase_request": ["pr", "purchaserequest", "requisition"],
            "bid": ["bid", "quote", "response"], "approval_request": ["approval"], "intake_request": ["intake"], "contract": ["contract"],
            "invoice": ["invoice"], "grn": ["grn"], "asn": ["asn"], "counter_offer": ["counter"], "buyer_seller_company_mapping": ["vendor"]}
def shown_for(model, v):
    keys = KEYWORDS.get(model, [model.replace("_", ""), model.split("_")[-1]])
    got = [w for k, w in labels.get(v, []) if any(x in re.sub(r"[^a-z.]", "", k) for x in keys)]
    return sorted(set(got))[:2]

# what sets each status: record.update(status: :x) / record.update_column(:status, :x) / record.x! inside a method
for r in recs:
    var = r["model"]; short = var   # a shorter name ("request", "order") is another record's too
    sets = collections.defaultdict(list)
    pat = r"(" + re.escape(var) + r"|@" + re.escape(var) + r")\.(update!?|update_columns?|update_attribute|assign_attributes)\(?[^)]*" + re.escape(r["column"]) + r"[\"']?[[:space:]]*(:|=>|,)[[:space:]]*[:\"']?(" + "|".join(map(re.escape, r["values"])) + r")\b"
    hits = [h for h in grep("server", pat, ["app", "lib"]) if "spec/" not in h[0]]
    bang = r"(" + re.escape(var) + r"|" + re.escape(short) + r")\.(" + "|".join(map(re.escape, r["values"])) + r")!"
    hits += [h for h in grep("server", bang, ["app", "lib"]) if "spec/" not in h[0]]
    for path, ln, text in hits[:40]:
        v = next((x for x in r["values"] if re.search(r"[:\"'.]" + re.escape(x) + r"\b", text)), None)
        if not v: continue
        L = show("server", path)
        meth = next((re.search(r"def\s+(self\.)?(\w+)", L[j]).group(2) for j in range(ln - 1, max(-1, ln - 80), -1) if re.search(r"^\s*def\s+", L[j])), "")
        by = re.sub(r"\.rb$", "", path.split("/")[-1]).replace("_", " ") + (f" — {words(meth)}" if meth else "")
        if len(sets[v]) < 3 and by not in [s["by"] for s in sets[v]]:
            sets[v].append({"by": by, "when": condition_in_words(L, ln - 1)})
    r["setBy"] = sets
    r["shown"] = {v: shown_for(r["model"], v) for v in r["values"] if shown_for(r["model"], v)}

json.dump(recs, open(os.path.join(ROOT, "knowledge", "product", "statuses.json"), "w"), indent=0, ensure_ascii=False)
by = collections.defaultdict(list)
for r in recs: by[r["module"] or "Other"].append(r)
md = ["# The statuses Procol's records move through", "",
      "Read from Procol's code (no model): each record's statuses as the server stores them, what the screen calls a status where its English file names it (\"shown as\"), and what in the server sets it, with the condition it checks. A case about \"the status after …\" expects the shown word; a status with no setter listed is set elsewhere (a job, a migration) or by a shared method.", ""]
for mod in sorted(by):
    md.append(f"## {mod}")
    for r in sorted(by[mod], key=lambda x: x["record"]):
        md.append(f"### {r['record']} ({r['column'].replace('_', ' ')})")
        for v in r["values"]:
            line = f"- {v.replace('_', ' ')}"
            if r["shown"].get(v): line += " — shown as " + " / ".join(f'"{x}"' for x in r["shown"][v])
            if r["setBy"].get(v): line += " — set by " + "; ".join(s["by"] + (f" when {s['when']}" if s["when"] else "") for s in r["setBy"][v])
            md.append(line)
    md.append("")
open(os.path.join(ROOT, "knowledge", "product", "statuses.md"), "w").write("\n".join(md))
print(len(recs), "records with statuses;", sum(len(r["values"]) for r in recs), "statuses;", sum(len(r["setBy"]) for r in recs), "with a setter;", sum(len(r["shown"]) for r in recs), "with a screen word")
