#!/usr/bin/env python3
"""What Procol says when something is done twice, or while it is already happening — read from the code, no model.

  python3 scripts/repeat_refusals.py   → knowledge/product/repeat-refusals.md + .json

About 260 of the 3,161 record-only cases in the 30 Nov metric sessions were double clicks, second attempts and
"at the same time" cases that recorded what happens. The server answers many of them with a numbered error whose
words say so ("Bid already placed for this order", "A bid at this price already exists, please quote a different
price."). This reads each such error (already / duplicate / in progress / another … pending), where the server
raises it and the condition it checks; and the screen's own messages of that kind.
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard and procol-backend.
"""
import json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
_rc = os.path.join(HERE, "required_checks.py")
_g = {"__file__": _rc, "__name__": "rc"}
_save = sys.argv; sys.argv = [sys.argv[0]]
exec(compile(open(_rc).read().split("# ── server ──")[0], _rc, "exec"), _g)
sys.argv = _save
show, grep, API_ERR, YFLAT, EN, screen_name = _g["show"], _g["grep"], _g["API_ERR"], _g["YFLAT"], _g["EN"], _g["screen_name"]
module_of, words, condition_in_words = _g["module_of"], _g["words"], _g["condition_in_words"]
RX = re.compile(r"\b(already|duplicate|in progress|is being (processed|updated|created)|another .{0,30} (is|are) (pending|active|in progress|open)|more than once|at the same time|simultaneous|concurrent)\b", re.I)
NOT = re.compile(r"maintenance|try again after|tryAgain|tooltip|placeholder", re.I)

def interp(s):
    s = re.sub(r"#\{([^}]*)\}", lambda m: "<" + (words(re.sub(r"[^\w.]+", " ", m.group(1)).split(".")[-1].strip()) or "value") + ">", s)
    s = re.sub(r"%\{(\w+)\}", lambda m: "<" + words(m.group(1)) + ">", s)
    return re.sub(r"\{\{\s*(\w+)\s*\}\}", lambda m: "<" + words(m.group(1)) + ">", s).strip()

out = []
codes = {str(c): m for c, m in API_ERR.items() if isinstance(m, str) and RX.search(m) and not NOT.search(m)}
code_rx = r"(render_error_json\(|error_code\s*[:=]\s*|\[:code\]\s*=\s*|\bcode:\s*|errors?\s*<<\s*|raise_error\(|api_error\(|ApiError\.new\()\s*['\"]?(" + "|".join(sorted(codes, key=len, reverse=True)) + r")\b"
used = set()
for path, ln, text in grep("server", code_rx, ["app", "lib"]):
    if "spec/" in path: continue
    m = re.search(code_rx.replace("[[:space:]]", r"\s"), text)
    if not m: continue
    c = m.group(2); used.add(c)
    L = show("server", path)
    out.append({"side": "server", "module": module_of(path)[1], "where": "server", "field": "", "message": interp(codes[c]), "when": condition_in_words(L, ln - 1), "code": c})
for key, msg in YFLAT.items():
    if not isinstance(msg, str) or not RX.search(msg) or NOT.search(msg) or key.startswith(("mailer.", "mcp.", "activerecord.")): continue
    for path, ln, text in grep("server", r"I18n\.t\(['\"]" + re.escape(key) + r"['\"]", ["app", "lib"])[:4]:
        L = show("server", path)
        out.append({"side": "server", "module": module_of(path)[1], "where": "server", "field": "", "message": interp(msg), "when": condition_in_words(L, ln - 1)})
for key, msg in EN.items():
    if not isinstance(msg, str) or not RX.search(msg) or NOT.search(msg) or NOT.search(key): continue
    for path, ln, text in grep("screen", re.escape(key.split(".")[-1]) + r"['\"`]", ["src"])[:3]:
        if re.search(r"__tests__|\.test\.|translations/", path): continue
        out.append({"side": "screen", "module": module_of(path)[1], "where": screen_name(path), "field": "", "message": interp(msg)})
seen, compact = set(), []
for o in out:
    k = (o["side"], o["where"], o["message"])
    if k in seen: continue
    seen.add(k); compact.append({x: o[x] for x in ("side", "module", "where", "field", "message") } | ({"when": o["when"]} if o.get("when") else {}) | {"kind": "repeat"})
json.dump(compact, open(os.path.join(ROOT, "knowledge", "product", "repeat-refusals.json"), "w"), indent=0, ensure_ascii=False)
by = collections.defaultdict(list)
for o in compact: by[o["module"] or "Other"].append(o)
md = ["# What Procol says when something is done twice or is already happening", "",
      "Read from Procol's code (no model): the server's numbered errors and the screen's messages that say something already exists, was already done, or is in progress, with the condition the server checks. A double-click, a second attempt or an at-the-same-time case expects these exact words; where none is listed, the code has no guard of its own and the case records what happens.", ""]
for mod in sorted(by):
    md.append(f"## {mod}")
    for o in by[mod]:
        md.append(f"- the server refuses with \"{o['message']}\"" + (f" when {o['when']}" if o.get("when") else "") if o["side"] == "server" else f"- {o['where']}: \"{o['message']}\"")
    md.append("")
open(os.path.join(ROOT, "knowledge", "product", "repeat-refusals.md"), "w").write("\n".join(md))
print(len(compact), "messages;", collections.Counter(o["side"] for o in compact), f"{len(used)} of {len(codes)} numbered errors raised somewhere")
