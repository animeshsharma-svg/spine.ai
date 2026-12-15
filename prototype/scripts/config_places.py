"""
WHERE EACH PROCOL SETTING LIVES — company or event template, who may switch it, and its choices. No model.

  python3 scripts/config_places.py   → knowledge/settings/config-places.json

Until 1 Dec 2026 spine knew only the settings of a COMPANY (Manage configurations). Procol keeps a second set on the
EVENT TEMPLATE (the Buy / Sell template an event is created from): Allow tie bid, Allow to add price cap, closed
envelope, masking, price increase approval … A case that needed one of these named it in plain words with no key, and
the run answered "no setting in Procol's settings catalogue clearly means that" (the bug-finding run of 1 Dec).

Read from data/learned/settings-catalog.json (the master list as last read from the database, SELECT only). Kept:
active rows that are Procol's own default (not one company's copy). Left out: one company's own rows, switched-off
rows, and anything that carries a sign-in code.
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cat = json.load(open(os.path.join(ROOT, "data", "learned", "settings-catalog.json")))
idx_path = os.path.join(ROOT, "data", "learned", "settings-index.json")
idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {}

SECRET = re.compile(r"otp|password|secret|token|api_key|apikey", re.I)
LIVES = {0: "Template", 1: "Company"}

def plain(v):
    if isinstance(v, bool): return "On" if v else "Off"
    if v is None: return "empty"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, str): return v[:60]
    if isinstance(v, list): return "a list (%d)" % len(v) if v else "an empty list"
    return "a set of values"

out = {}
for c in sorted(cat, key=lambda c: (c.get("company_id") is not None, -(c.get("id") or 0))):
    key = c.get("config_key") or ""
    if c.get("status") != 1 or c.get("company_id") is not None or c.get("item_type") not in LIVES: continue
    if len(key) < 3 or SECRET.search(key): continue
    lives = LIVES[c["item_type"]]
    slot = out.setdefault(key, {})
    if lives in slot: continue
    name = (c.get("name") or "").strip() or key.replace("_", " ").capitalize()
    _w = lambda x: {w[:5] for w in re.split(r"[^a-z0-9]+", x.lower()) if len(w) > 2 and w not in ("can", "add", "the", "for", "allow", "allowed", "enable", "enabled")}
    if _w(name) and _w(key.replace("_", " ")) and not (_w(name) & _w(key.replace("_", " "))): name = key.replace("_", " ").capitalize()
    d = (c.get("defaults") or {}).get("value") if isinstance(c.get("defaults"), dict) else None
    choices = [str(x.get("key")) for x in (c.get("data_set") or []) if isinstance(x, dict) and x.get("key") is not None][:8]
    eff = (idx.get(key) or {}).get("effects") or {}
    slot[lives] = {
        "name": name, "lives": lives,
        # visibility 0: only a Procol employee can change it (it is not on the company's own settings page)
        "staffOnly": c.get("visibility") == 0,
        "default": plain(d), "onOff": isinstance(d, bool),
        **({"choices": choices} if choices and not isinstance(d, bool) else {}),
        "does": re.sub(r"\s+", " ", (c.get("description") or "")).strip()[:220],
        **({"refuses": True} if eff.get("refuses") else {}),
        **({"screenWords": eff.get("screen", [])[:4]} if eff.get("screen") else {}),
    }

# What the screen itself shows, where the catalogue row says something else (seen 4 Dec 2026 on rfx-qa-main, DLF Hospitality,
# Configurations → Template configurations). A list setting's data_set holds a hidden on/off pair, not its choices.
SEEN_ON_SCREEN = {
    ("lock_quote_after_submission", "Template"): {"name": "Lock quote after submission", "historyName": "Lock Quote After Submission"},
    ("increase_auction_time", "Template"): {
        "choices": [], "value": "a list of time blocks shown as tags (default 15 minutes, 30 minutes, an hour); '+ Add' adds one, × removes one",
        "stored": "seconds (900, 1800, 3600)"},
    ("user_intent_trade_reasons", "Template"): {
        "choices": [], "value": "a list of reasons shown as tags; '+ Add' adds one, × removes one"},
}
for (key, lives), fix in SEEN_ON_SCREEN.items():
    if lives in out.get(key, {}):
        slot = out[key][lives]
        slot.update({k: v for k, v in fix.items() if k != "choices"})
        if "choices" in fix and not fix["choices"]: slot.pop("choices", None)
        slot["seenOnScreen"] = "4 Dec 2026, rfx-qa-main"

rows = []
for key in sorted(out):
    for lives in ("Company", "Template"):
        if lives in out[key]: rows.append({"key": key, **out[key][lives]})
dst = os.path.join(ROOT, "knowledge", "settings", "config-places.json")
json.dump(rows, open(dst, "w"), indent=1, ensure_ascii=False)
n = lambda f: sum(1 for r in rows if f(r))
print("settings:", len(rows), "| company:", n(lambda r: r["lives"] == "Company"), "| template:", n(lambda r: r["lives"] == "Template"),
      "| only Procol staff can switch:", n(lambda r: r["staffOnly"]), "| on both:", sum(1 for k in out if len(out[k]) == 2))
