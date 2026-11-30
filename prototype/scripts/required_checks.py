#!/usr/bin/env python3
"""What Procol makes a person fill in — read from the code, no model.

  python3 scripts/required_checks.py   → data/learned/required-checks.json + knowledge/product/required-fields.md

Screen: form rules that refuse an empty field (yup .required(…), rules [{ required: true, message }], config
  `required: true`) and warnings shown when something is missing (message/toast/notification with "required",
  "mandatory", "Please enter/select/add/fill…", "at least one"), with translation keys resolved from en.json.
Server: numbered errors (render_error_json / error codes) and I18n messages whose English says something is missing,
  with the condition the code checks just before (in words), and presence validations on the business records.
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard and procol-backend.
"""
import json, os, re, subprocess, collections, functools, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.argv = [sys.argv[0]]
# reuse the text sources and helpers of settings_effects.py without running its main part
src = open(os.path.join(HERE, "settings_effects.py")).read()
head = src.split("out = {}\nfor key, u in usage.items():")[0].replace(
    'usage = json.load(open(os.path.join(ROOT, "data", "learned", "settings-usage.json")))', "usage = {}")
g = {"__file__": os.path.join(HERE, "settings_effects.py"), "__name__": "se"}
exec(compile(head, "settings_effects.py", "exec"), g)
show, EN, API_ERR, YFLAT, REPOS, screen_name = g["show"], g["EN"], g["API_ERR"], g["YFLAT"], g["REPOS"], g["screen_name"]

NEED = re.compile(r"\b(required|mandatory|compulsory|can'?t be (blank|empty)|cannot be (blank|empty)|is (missing|blank|empty)|"
                  r"please (enter|select|choose|add|fill|provide|upload|attach|mention|specify)|fill (in )?all|"
                  r"at ?least one|must (be )?(fill|enter|select|add|provide|upload|have)|should not be (blank|empty))\b", re.I)
NOT_NEED = re.compile(r"invalid section|access will be granted|after logging in|approval (is )?required|action required|required to place|approval_required|your approval|"
                      r"reminder|subject|mail|email body|ensure that all required details", re.I)
def needy(t): return bool(t) and isinstance(t, str) and bool(NEED.search(t)) and not NOT_NEED.search(t) and len(t) < 200

def grep(repo, pattern, paths):
    pattern = pattern.replace(r"\s", "[[:space:]]").replace(r"\b", "")  # git grep's ERE has no \s / \b (re-checked in Python)
    excl = [":(exclude)app/views", ":(exclude)app/assets", ":(exclude)public", ":(exclude)*.svg"]
    p = subprocess.run(["git", "-C", REPOS[repo], "grep", "-I", "-n", "-E", pattern, "origin/main", "--"] + paths + excl, capture_output=True, text=True)
    out = []
    for l in p.stdout.splitlines():
        m = re.match(r"origin/main:([^:]+):(\d+):(.*)$", l)
        if m: out.append((m.group(1), int(m.group(2)), m.group(3)))
    return out

# ── module from a path ────────────────────────────────────────────────────────
MODS = [  # first match wins; words are matched in the lower-cased path
    ("MOD-10", "Admin & Configuration", r"login|verify_?email|sso|password|header/"),
    ("MOD-02", "Purchase Requisition", r"reorder"),
    ("MOD-13", "Intake Management", r"intake"),
    ("MOD-11", "Integration Hub", r"integration|fx_|/fx|report_template|datasource"),
    ("MOD-02", "Purchase Requisition", r"purchase_?requisition|/prs?/|pr_|/pr\b|requisition"),
    ("MOD-22", "Contract Module", r"contract"),
    ("MOD-15", "PO Management", r"purchase_?order|custompo|custom_po|/po_|/pos?/|po_|amendment"),
    ("MOD-18", "ASN (Advance Shipment Notice)", r"\basn|shipment"),
    ("MOD-19", "GRN (Goods Receipt Note)", r"grn|goods_?receipt"),
    ("MOD-17", "Invoice Module", r"invoice"),
    ("MOD-21", "Credit / Debit Note", r"credit|debit_?note"),
    ("MOD-20", "Quality Check (incl. MDCC, FAT, PDI)", r"quality|mdcc|inspection"),
    ("MOD-23", "Budget Module", r"budget|wbs"),
    ("MOD-09", "Approval Engine", r"approval|workflow|delegat"),
    ("MOD-05", "Reverse Auction", r"auction|live_?bid|knockout|dutch"),
    ("MOD-04", "RFP / Technical", r"technical|rfp|evaluat|questionnaire|survey"),
    ("MOD-14", "Sourcing Events (RFX)", r"event|trade|rfq|rfx|bid|award|create_?order|order_?(details|recreation)|/orders?/|project|proposal|counter_?offer|negotiat|qcs|sheet|stage|template"),
    ("MOD-01", "Vendor Management", r"vendor|supplier|onboard|seller|participant"),
    ("MOD-12", "Master Data Management", r"product|unit|categor|location|plant|tariff|tds|tax|hsn|master|item"),
    ("MOD-08", "Analytics & Reporting", r"report|analytic|dashboard"),
    ("MOD-11", "Integration Hub", r"integration|erp|sap|connector|webhook"),
    ("MOD-10", "Admin & Configuration", r"user|team|role|company|config|setting|access|sso|profile|entit"),
]
def module_of(path):
    s = re.sub(r"(?<=[a-z])(?=[A-Z])", "_", path).lower()
    for mid, name, rx in MODS:
        if re.search(rx, s): return mid, name
    return "MOD-00", "Other"

def words(ident):
    """`params[:delivery_location_id].blank?` → 'delivery location'."""
    ident = re.sub(r"_ids?\b|\bid\b", "", ident)
    return re.sub(r"\s+", " ", re.sub(r"[_\[\]:'\"@.]+", " ", ident)).strip()
def one_condition(l):
    m = re.search(r"\b(if|unless)\s+(.+?)\s*$", l.split("&& return")[-1]) or re.search(r"\b(if|unless)\b\s*(.+)$", l)
    if not m: return ""
    kw, cond = m.group(1), m.group(2)
    joiner = " and " if re.search(r"&&|\band\b", cond) and not re.search(r"\|\||\bor\b", cond) else " or "
    if kw == "unless": joiner = " or " if joiner == " and " else " and "   # unless (a && b) = not a or not b
    parts = []
    for c in re.split(r"\s*(?:\|\||&&|\bor\b|\band\b)\s*", cond)[:3]:
        neg = (kw == "unless") ^ c.strip().startswith("!")
        c = c.strip().lstrip("!").strip("()")
        mm = re.match(r"(.+?)\.(blank\?|nil\?|empty\?|present\?|any\?|none\?)", c)
        if mm:
            what, op = words(mm.group(1).split(".")[-1] if "params" not in mm.group(1) else mm.group(1).replace("params", "")), mm.group(2)
            empty = op in ("blank?", "nil?", "empty?", "none?")
            if neg: empty = not empty
            parts.append(f"{what} is {'empty' if empty else 'given'}")
        else:
            w = words(re.sub(r"\(.*", "", c))
            if w and len(w) < 60: parts.append(("not " if neg else "") + w)
    return joiner.join(parts)

def condition_in_words(lines, i):
    """The checks that decide an error line, in plain words: the line's own modifier (`… if x.blank?`) and the block
    that encloses it (the nearest less indented `if` / `unless`), joined with "and"."""
    if not (0 <= i < len(lines)): return ""
    ind0 = len(lines[i]) - len(lines[i].lstrip(" "))
    got = []
    own = one_condition(re.sub(r"\s#.*$", "", lines[i]))
    if own: got.append(own)
    for j in range(i - 1, max(-1, i - 12), -1):
        l = re.sub(r"\s#.*$", "", lines[j])
        if not l.strip(): continue
        ind = len(l) - len(l.lstrip(" "))
        if ind < ind0:
            if re.match(r"\s*(if|unless|elsif)\b", l):
                c = one_condition(l)
                if c: got.append(c)
            break   # the enclosing line, whatever it is: no further
    return " and ".join(f"({g})" if " or " in g and len(got) > 1 else g for g in got)

# ── server ────────────────────────────────────────────────────────────────────
need_codes = {c: m for c, m in API_ERR.items() if needy(m)}
need_keys = {k: v for k, v in YFLAT.items() if needy(v) and not k.startswith("api_errors.") and not k.startswith("activerecord.")}
server = []
code_rx = r"(render_error_json\(|error_code\s*[:=]\s*|\[:code\]\s*=\s*|\bcode:\s*|errors?\s*<<\s*|raise_error\(|api_error\(|ApiError\.new\(|api_errors\.)\s*['\"]?(" + "|".join(sorted(need_codes, key=len, reverse=True)) + r")\b"
for path, ln, text in grep("server", code_rx, ["app", "lib"]):
    m = re.search(code_rx.replace("[[:space:]]", r"\s"), text)
    if not m: continue
    code = m.group(2)
    L = show("server", path)
    server.append({"kind": "code", "code": code, "message": need_codes[code], "file": path, "line": ln,
                   "when": condition_in_words(L, ln - 1), "module": module_of(path)})
for key, msg in need_keys.items():
    leaf = key.split(".", 1)[-1] if key.count(".") > 1 else key
    if key.startswith(("mcp.", "mailer.")): continue
    for path, ln, text in grep("server", r"I18n\.t\(['\"]" + re.escape(key) + r"['\"]", ["app", "lib"])[:6]:
        L = show("server", path)
        server.append({"kind": "i18n", "code": key, "message": msg, "file": path, "line": ln,
                       "when": condition_in_words(L, ln - 1), "module": module_of(path)})
# presence validations on business records (not logs, tags, jobs)
SKIP_MODEL = re.compile(r"log|snapshot|tag|sidekiq|notification|automation|audit|version|cache|token|session|webhook", re.I)
for path, ln, text in grep("server", r"validates(_presence_of)?\s+:.*(presence:\s*true|_presence_of)", ["app/models"]):
    if SKIP_MODEL.search(path): continue
    if re.search(r"\bif:|unless:", text): cond = words(re.search(r"(?:if|unless):\s*(.+)$", text).group(1))
    else: cond = ""
    fields = [words(f) for f in re.findall(r":(\w+)", text.split("presence")[0]) if f not in ("presence",)]
    rec = re.sub(r"\.rb$", "", path.split("/")[-1]).replace("_", " ")
    for f in fields:
        if not f: continue
        server.append({"kind": "record", "code": "", "message": f"{f.capitalize()} can't be blank", "record": rec, "field": f,
                       "file": path, "line": ln, "when": cond, "module": module_of(path)})

# ── screen ────────────────────────────────────────────────────────────────────
need_tr = {k: v for k, v in EN.items() if needy(v)}
screen = []
def resolve(arg):
    m = re.search(r"t\(\s*['\"`]([\w.]+)['\"`]", arg) or re.search(r"^['\"`]([\w.]+)['\"`]$", arg.strip())
    if m and m.group(1) in EN: return EN[m.group(1)]
    if m and "." in m.group(1):
        hit = [v for k, v in EN.items() if k.endswith("." + m.group(1)) or k.endswith(m.group(1))]
        if hit: return hit[0]
    m = re.search(r"['\"`]([^'\"`]{3,160})['\"`]", arg)
    return m.group(1) if m else ""
def field_near(L, i):
    for j in range(i, max(-1, i - 4), -1):
        m = re.search(r"^\s*['\"]?(\w+)['\"]?\s*:\s*(yup|Yup|string|number|array|object|mixed)", L[j]) or re.search(r"name:\s*['\"](\w+)['\"]", L[j])
        if m: return words(re.sub(r"(?<=[a-z])(?=[A-Z])", "_", m.group(1)).lower())
    return ""
for path, ln, text in grep("screen", r"\.required\(|required:\s*true|(message|toast|notification|notify)\.(error|warn|warning|info)\(|showError|setError", ["src"]):
    if re.search(r"__tests__|\.test\.|\.stories\.|/mocks?/", path): continue
    L = show("screen", path); i = ln - 1
    seg = " ".join(L[i:i + 3])
    if ".required(" in text:
        msg = resolve(text.split(".required(", 1)[1]) or "required"
        kind = "form"
    elif re.search(r"required:\s*true", text):
        mm = re.search(r"message:\s*(.+?)[,}]", seg); msg = resolve(mm.group(1)) if mm else ""
        kind = "form"
        if not msg and not re.search(r"name:", " ".join(L[max(0, i - 3):i + 1])): continue
    else:
        msg = resolve(seg.split("(", 1)[1] if "(" in seg else seg)
        if not needy(msg): continue
        kind = "warning"
    if msg in ("required", "") and kind == "form": msg = msg or "required"
    screen.append({"kind": kind, "field": field_near(L, i) if kind == "form" else "", "message": msg, "file": path, "line": ln,
                   "where": screen_name(path), "module": module_of(path)})
# translation keys that say something is needed, wherever the screen uses them
seen = {(s["file"], s["line"]) for s in screen}
for key, msg in need_tr.items():
    for path, ln, text in grep("screen", re.escape(key) + r"['\"`]", ["src"])[:4]:
        if (path, ln) in seen or re.search(r"translations/", path): continue
        screen.append({"kind": "text", "field": "", "message": msg, "file": path, "line": ln, "where": screen_name(path), "module": module_of(path)})
        seen.add((path, ln))

os.makedirs(os.path.join(ROOT, "data", "learned"), exist_ok=True)
json.dump({"screen": screen, "server": server}, open(os.path.join(ROOT, "data", "learned", "required-checks.json"), "w"), indent=1, ensure_ascii=False)

DOING = {"MOD-01": "add or invite a vendor (supplier) and save its details", "MOD-02": "raise, reorder or close a purchase requisition (PR)",
         "MOD-13": "raise an intake request", "MOD-14": "create and publish an event (RFQ / auction), bid, send a counter offer, reject or award",
         "MOD-15": "create a purchase order (PO)", "MOD-22": "make a contract or a PO from it", "MOD-09": "set up or act on an approval",
         "MOD-10": "add users, teams and roles or sign in", "MOD-12": "add products, units, locations, tax codes",
         "MOD-04": "build a technical (RFP) evaluation", "MOD-05": "set up a reverse auction", "MOD-11": "set up an integration"}
# ── knowledge page ────────────────────────────────────────────────────────────
by = collections.defaultdict(lambda: {"screen": collections.defaultdict(list), "server": [], "records": collections.defaultdict(set)})
for s in screen:
    by[s["module"]]["screen"][s["where"]].append(s)
for s in server:
    if s["kind"] == "record": by[s["module"]]["records"][s["record"]].add(s["field"] + (f" (when {s['when']})" if s["when"] else ""))
    else: by[s["module"]]["server"].append(s)
out = ["# What Procol makes a person fill in (mandatory fields), by module",
       "",
       "Read from Procol's code (screen forms and server checks), no model. Use it to know which fields a flow cannot",
       "go past empty, the exact words the person sees when something is missing, and therefore which negative cases",
       "(leave it empty → the message) and which steps a positive case must not skip. A setting can add more",
       "(see settings/mandatory-settings.json); this page is what the code asks for whatever the settings.",
       ""]
for (mid, name) in sorted(by, key=lambda x: x[0]):
    b = by[(mid, name)]
    out.append(f"## {mid} — {name}")
    if mid in DOING: out.append(f"Fields that must be filled to {DOING[mid]}, and what Procol says when one is left empty.")
    if b["screen"]:
        out.append("**On the screen** (the form will not go on, or this message shows):")
        for where, items in sorted(b["screen"].items()):
            msgs = []
            for it in items:
                t = (f"{it['field']}: " if it["field"] else "") + f"\"{it['message']}\""
                if t not in msgs: msgs.append(t)
            out.append(f"- {where}: " + "; ".join(msgs[:30]) + (f"; …{len(msgs) - 30} more" if len(msgs) > 30 else ""))
    if b["server"]:
        out.append("**The server refuses with**:")
        seen_m = {}
        for it in b["server"]:
            k = it["message"]
            seen_m.setdefault(k, set())
            if it["when"]: seen_m[k].add(it["when"])
        for k, whens in sorted(seen_m.items()):
            w = sorted(whens)[:3]
            out.append(f"- \"{k}\"" + (f" — when {'; '.join(w)}" if w else ""))
    if b["records"]:
        out.append("**A record is not saved without**:")
        for rec, fields in sorted(b["records"].items()):
            out.append(f"- {rec}: " + ", ".join(sorted(fields)))
    out.append("")
open(os.path.join(ROOT, "knowledge", "product", "required-fields.md"), "w").write("\n".join(out))
print(f"screen {len(screen)} ({sum(1 for s in screen if s['kind']=='form')} form rules), server {len(server)} "
      f"({sum(1 for s in server if s['kind']!='record')} refusals, {sum(1 for s in server if s['kind']=='record')} record fields), "
      f"modules {len(by)}; need-codes {len(need_codes)}, need-keys {len(need_keys)}, need-translations {len(need_tr)}")

# ── compact list for the case writer (src/session/moduleWriter.ts requiredText) ───────────────────────────────
VAGUE = re.compile(r"^(required|please (enter|select) here|is a required field|this is (a )?required field\.?|please enter a valid (number|time)|please fill this field first)$", re.I)
compact, seen_c = [], set()
for s_ in screen:
    msg = s_["message"].strip()
    if VAGUE.match(msg) and not s_["field"]: continue
    if VAGUE.match(msg): msg = f"{s_['field'].capitalize()} is required"
    k = (s_["where"], msg)
    if re.fullmatch(r"[\w.]+", msg) and "." in msg: continue  # an unresolved translation key, not words
    if k in seen_c or "${" in msg or "{{" in msg and len(msg) < 25: continue
    seen_c.add(k); compact.append({"side": "screen", "module": s_["module"][1], "where": s_["where"], "field": s_["field"], "message": msg})
for s_ in server:
    if s_["kind"] == "record": continue
    k = ("server", s_["message"])
    if k in seen_c: continue
    seen_c.add(k); compact.append({"side": "server", "module": s_["module"][1], "where": "server", "field": "", "message": s_["message"], "when": s_["when"]})
json.dump(compact, open(os.path.join(ROOT, "knowledge", "product", "required-fields.json"), "w"), indent=0, ensure_ascii=False)
print(len(compact), "entries for the case writer")
