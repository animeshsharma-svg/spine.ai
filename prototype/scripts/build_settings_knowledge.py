#!/usr/bin/env python3
"""Company settings as product knowledge: one section per product module, one entry per setting — its name, what
Procol's own description says, default, what it depends on / requires, and WHERE it acts (screens and server rules,
from scripts/settings_usage.py). No model: every line comes from Procol's database (SELECT) or code (git grep).

  python3 scripts/build_settings_knowledge.py  → knowledge/settings/settings-by-module.md (+ settings-index.json)

The knowledge builder (scripts/build_product_rag.py) indexes knowledge/**.md, so the case writer finds a setting when a
requirement talks about what it changes, and can name it under "Configs Needed".
"""
import json, os, re, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
cat = json.load(open(os.path.join(ROOT, "data", "learned", "settings-catalog.json")))
use = json.load(open(os.path.join(ROOT, "data", "learned", "settings-usage.json")))
_eff = os.path.join(ROOT, "data", "learned", "settings-effects.json")   # scripts/settings_effects.py: words and messages near each use
eff = json.load(open(_eff)) if os.path.exists(_eff) else {}
reg = open(os.path.join(ROOT, "knowledge", "product", "00-module-registry.md")).read()
mod_names = dict(re.findall(r"### (MOD-\d+) — ([^\n]+)", reg))
feat_names = {}
for f in os.listdir(os.path.join(ROOT, "knowledge", "product")):
    for fid, name in re.findall(r"### (FEAT-[A-Z]+-\d+) — ([^\n]+)", open(os.path.join(ROOT, "knowledge", "product", f)).read()): feat_names[fid] = name
ITEM = {0: "Template", 1: "Company", 2: "User", None: "?"}  # SUPPORTED_CONFIG_TYPES = ["Template", "Company", "User"] (backend utils.rb)
# one entry per key: the active global row first, else any row
rows = {}
for r in sorted(cat, key=lambda r: (r["status"] != 1, r["company_id"] is not None)):
    rows.setdefault((r["config_key"], r["item_type"]), r)
def val(d):
    if d in (None, {}, []): return ""
    if isinstance(d, dict) and set(d) == {"value"}: return json.dumps(d["value"])
    return json.dumps(d)[:120]
def human(w):
    w = re.sub(r"[_\-]+", " ", re.sub(r"(?<=[a-z])(?=[A-Z])", " ", w)).strip()
    return w[:1].upper() + w[1:].lower() if w else w
def screen_place(path):
    """the app file → where a person meets it: a screen (views/…), a shared part (components/…), or the whole app"""
    m = re.match(r"(?:src/)?views/([^/]+)", path)
    if m: return f"{human(m.group(1))} screen"
    m = re.match(r"(?:src/)?components/([^/]+)", path)
    if m: return f"{human(m.group(1))} (shared part)"
    if re.match(r"(?:src/)?redux/", path): return "read at sign-in for the whole app"
    return path
def server_place(path):
    m = re.match(r"app/controllers/(?:api/)?(?:v\d/)?(.+?)_controller\.rb", path)
    if m: return f"{human(m.group(1).split('/')[-1])} API"
    m = re.match(r"app/services/([^/]+)", path)
    if m: return f"{human(m.group(1).replace('.rb', ''))} service"
    m = re.match(r"app/models/(?:[^/]+/)*([^/]+)\.rb", path)
    if m: return f"{human(m.group(1))} rules"
    m = re.match(r"app/controllers/concerns/(.+?)(?:_controller)?_helper\.rb", path)
    if m: return f"{human(m.group(1))} rules"
    m = re.match(r"app/forms/([^/]+)", path)
    if m: return f"{human(m.group(1))} form checks"
    m = re.match(r"app/(jobs|workers|sidekiq)/(?:[^/]+/)*([^/]+)\.rb", path)
    if m: return f"{human(m.group(2))} background job"
    return path
def screens(k):
    u = use.get(k) or {}
    files = collections.OrderedDict()
    for h in u.get("screen", []):
        files.setdefault(re.sub(r"^src/", "", h["file"]), h["text"])
    return list(files.items())[:3]
def server(k):
    u = use.get(k) or {}
    files = collections.OrderedDict()
    for h in u.get("server", []):
        files.setdefault(h["file"], h["text"])
    return list(files.items())[:3]
by_mod = collections.defaultdict(list)
index = {}
for (k, it), r in rows.items():
    if r["status"] != 1: continue
    m = r.get("category") or "NONE"
    by_mod[m].append(r)
    u = use.get(k) or {}
    index[k] = {"name": r["name"], "kind": ITEM.get(it, it), "module": m, "feature": r.get("sub_category"), "default": val(r["defaults"]),
                "description": (r["description"] or "").strip(), "dependsOn": r["depends_on"], "requires": r["requires"],
                "visibleToSuperAdmin": r["visibility"] == 1, "screenFiles": u.get("screenFiles", 0), "serverFiles": u.get("serverFiles", 0)}
out = ["# Procol company and template settings — what each one is, and where it acts",
       "",
       "Every active setting in Procol's settings table (master_configurations), grouped by product module. "
       "A setting is read per company (or per template) and overrides Procol's default. "
       "\"Acts on screens\" lists the web app files that read it; \"acts on the server\" lists the backend rules that read it. "
       "A setting used only by the server changes what is saved or refused, not what is shown. "
       "A case that depends on a setting names it under \"Configs Needed\" with the value it needs. "
       "Template settings (e.g. Allow tie bid, Lock quote after submission, Increase auction time) are changed in "
       "Configurations → Template configurations → the template, where each switch saves on the click "
       "(seen 4 Dec 2026; knowledge/product/25-templates.md).",
       ""]
for m in sorted(by_mod, key=lambda x: (x == "NONE", int(re.sub(r"\D", "", x) or 999))):
    title = f"{m} — {mod_names.get(m, 'no module given')}" if m != "NONE" else "Settings with no module given"
    out.append(f"## {title}")
    for r in sorted(by_mod[m], key=lambda r: (r.get("sub_category") or "", r["name"] or r["config_key"])):
        k = r["config_key"]
        feat = r.get("sub_category")
        head = f"### {r['name'] or k} (`{k}`)"
        out.append(head)
        bits = [f"Kind: {ITEM.get(r['item_type'], r['item_type'])} setting" + (f" · feature {feat} {feat_names.get(feat, '')}".rstrip() if feat else ""),
                f"Default: {val(r['defaults']) or 'none'}" + (" · only Procol staff can change it" if r["visibility"] == 0 else " · a super admin can change it")]
        if r["description"]: bits.append(f"What it does (Procol's words): {r['description'].strip()}")
        if r["depends_on"]: bits.append(f"Depends on: {val(r['depends_on'])}")
        if r["requires"]: bits.append(f"Requires: {val(r['requires'])}")
        sc, sv = screens(k), server(k)
        uniq = lambda xs: list(dict.fromkeys(xs))
        bits.append("Acts on screens: " + ("; ".join(uniq(screen_place(f) for f, _ in sc)) if sc else "none found by name"))
        bits.append("Acts on the server: " + ("; ".join(uniq(server_place(f) for f, _ in sv)) if sv else "none found by name"))
        e = eff.get(k) or {}
        seen_s = [x for x in e.get("screen", []) if x["acts"] or x["words"]]
        if seen_s:
            parts = []
            for x in seen_s[:4]:
                where = x.get("where") or screen_place(x["file"])
                what = " and ".join(x["acts"]) if x["acts"] else "changes what is shown"
                near = ", ".join(f'"{w}"' for w in x["words"][:5])
                parts.append(f"{where}: {what}" + (f" (near {near})" if near else ""))
            bits.append("What a person sees change: " + "; ".join(uniq(parts)))
        checks = [c for x in e.get("server", []) for c in x.get("checks", []) if c["refuses"] or c["messages"]]
        msgs = uniq(m for c in checks for m in c["messages"])
        refuses = any(c["refuses"] for c in checks)
        for when in ("on", "off"):
            cm = uniq(m for c in checks if c["when"] == when and c["refuses"] for m in c["messages"])
            names = uniq(m for c in checks if c["when"] == when and not c["refuses"] for m in c["messages"] if m not in cm)
            if cm:
                bits.append(f"With it {when.upper()}, the server refuses with: " + "; ".join(f'"{m}"' for m in cm[:4]))
            if names:
                bits.append(f"With it {when.upper()}, these words appear (a column, field or label it adds): " + "; ".join(f'"{m}"' for m in names[:4]))
            if not cm and any(c["refuses"] and c["when"] == when for c in checks):
                bits.append(f"With it {when.upper()}, the server refuses a request (no message text found next to the check)")
            # what the server does in the block the setting's own check controls (scripts/settings_effects.py BLOCK_ACTS)
            did = uniq(a for x in e.get("server", []) for c in x.get("checks", []) if c["when"] == when for a in c.get("acts", []))
            if did:
                areas = uniq(server_place(x["file"]) for x in e.get("server", []) if any(c["when"] == when and c.get("acts") for c in x.get("checks", [])))
                bits.append(f"With it {when.upper()}, the server " + "; ".join(did[:5]) + (f" (in {', '.join(areas[:3])})" if areas else ""))
        index[k]["effects"] = {"screen": seen_s[:4], "messages": msgs[:8], "refuses": refuses}
        out.append("\n".join(f"- {b}" for b in bits))
        out.append("")
os.makedirs(os.path.join(ROOT, "knowledge", "settings"), exist_ok=True)
open(os.path.join(ROOT, "knowledge", "settings", "settings-by-module.md"), "w").write("\n".join(out))
json.dump(index, open(os.path.join(ROOT, "data", "learned", "settings-index.json"), "w"), indent=1)
# the settings that make something mandatory (or block until something is given): read per company in the Where step
mand = {k: {"name": v["name"], "module": v["module"], "description": v["description"]} for k, v in index.items()
        if re.search(r"mandatory|required|requires|must be (filled|given)", (k + " " + (v["name"] or "") + " " + v["description"]).lower())
        and not re.search(r"not required|optional", v["description"].lower())}
json.dump(mand, open(os.path.join(ROOT, "knowledge", "settings", "mandatory-settings.json"), "w"), indent=1)
# the settings whose own check makes the server refuse something, with the message and the value that triggers it:
# read per company in the Where step and given to the writer as refusals to test (src/session/environment.ts)
refusing = {}
for k, v in index.items():
    ch = [c for x in (eff.get(k) or {}).get("server", []) for c in x.get("checks", []) if c["refuses"] and c["messages"]]
    if not ch: continue
    by_when = {}
    for c in ch: by_when.setdefault(c["when"], []).extend(m for m in c["messages"] if m not in by_when.get(c["when"], []))
    refusing[k] = {"name": v["name"], "module": v["module"], "feature": (feat_names.get(v["feature"] or "", "") or ""), "kind": v["kind"],
                   "default": v["default"], "refusesWhen": {w: ms[:4] for w, ms in by_when.items()}}
json.dump(refusing, open(os.path.join(ROOT, "knowledge", "settings", "refusing-settings.json"), "w"), indent=1, ensure_ascii=False)
print(len(refusing), "settings make the server refuse something, with the message")
print(len(mand), "settings make something mandatory")
print(len(index), "active settings in", len(by_mod), "modules;", sum(1 for v in index.values() if v["screenFiles"] or v["serverFiles"]), "found in code")
