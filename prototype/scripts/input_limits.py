#!/usr/bin/env python3
"""What Procol's code limits on what a person types — read from the code, no model.

  python3 scripts/input_limits.py   → knowledge/product/input-limits.md + .json

The case writer used to write "Record what happens — the document does not say" for most decimal / negative / zero /
too-long / more-than-allowed cases (about 490 of the 3,161 record-only cases in the 30 Nov metric sessions). Procol's
code often says exactly what happens. This reads:
  server  error messages with a limit in their words (greater / less than, exceeds, cannot be negative, maximum,
          decimal, characters …) raised by controllers, services and the sheet-column checks of templates, with the
          condition the code checks (in words); numericality / length validations on business records
  screen  form rules with a limit (yup .min / .max / .positive / .integer / .matches / .typeError with a message),
          translation messages with a limit wherever a screen uses them, and fixed limits on inputs (maxLength,
          min / max, no negatives, decimals)
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard and procol-backend.
"""
import json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
_rc = os.path.join(HERE, "required_checks.py")
_g = {"__file__": _rc, "__name__": "rc"}
_save = sys.argv; sys.argv = [sys.argv[0]]
exec(compile(open(_rc).read().split("# ── server ──")[0], _rc, "exec"), _g)
sys.argv = _save
show, EN, YFLAT, grep, screen_name = _g["show"], _g["EN"], _g["YFLAT"], _g["grep"], _g["screen_name"]
module_of, words, condition_in_words = _g["module_of"], _g["words"], _g["condition_in_words"]

LIM = re.compile(r"(greater than|less than|more than|cannot exceed|can ?not be (more|less|greater|negative|zero)|should not exceed|must not exceed|"
                 r"exceed|maximum|minimum|at most|at least \d|up to \d|decimal|negative|characters|whole number|only numbers|numeric|"
                 r"positive|between \d|valid (number|amount|quantity|price|value|percentage|rate)|too (long|short|large|small|many|few)|"
                 r"cannot be 0|can'?t be 0|must be 0|zero)", re.I)
NOT_LIM = re.compile(r"description:|metadata|placeholder|tooltip|strategyText|visible to|subtract|log|debug|sidekiq|warn\(|Rails\.logger", re.I)
def says_limit(t): return bool(t) and bool(LIM.search(t)) and len(t) < 220

def interp(s):
    """`#{floor_quantity} #{unit_value}` → `<floor quantity> <unit>`; `{{maxMb}}` → `<max mb>`"""
    s = re.sub(r"#\{([^}]*)\}", lambda m: "<" + (words(re.sub(r"[^\w.]+", " ", m.group(1)).split(".")[-1].strip()) or "value") + ">", s)
    s = re.sub(r"%\{(\w+)\}", lambda m: "<" + words(m.group(1)) + ">", s)
    s = re.sub(r"\$([A-Z_]+)\$", lambda m: "<" + words(m.group(1).lower()) + ">", s)
    s = re.sub(r"\{\{\s*(\w+)\s*\}\}", lambda m: "<" + words(re.sub(r"(?<=[a-z])(?=[A-Z])", "_", m.group(1)).lower()) + ">", s)
    return re.sub(r"\s+", " ", s).strip()

out = []
def add(**k):
    k["message"] = interp(k.get("message", ""))
    out.append(k)

# ── server: error messages with a limit ─────────────────────────────────────────
ERR_CTX = re.compile(r"render_error_json|errors?\s*<<|error_message|errors\.add|raise\b|\berror:|message:|api_error|ApiError|flash")
for path, ln, text in grep("server", r"(greater than|less than|cannot exceed|should not exceed|must not exceed|exceeds|maximum|minimum|decimal|negative|characters|cannot be (zero|0|more|less))", ["app", "lib"]):
    if re.search(r"spec/|integration_builder/metadata|/mcp/|mailer|views/", path): continue
    if not ERR_CTX.search(text) or NOT_LIM.search(text): continue
    m = re.search(r"""(["'])((?:(?!\1).)*(greater than|less than|exceed|maximum|minimum|decimal|negative|characters|cannot be)(?:(?!\1).)*)\1""", text, re.I)
    if not m: continue
    L = show("server", path)
    add(side="server", module=module_of(path)[1], where="server", field="", message=m.group(2), when=condition_in_words(L, ln - 1), file=f"{path}:{ln}")
# messages kept in the server's English file
for key, msg in YFLAT.items():
    if not isinstance(msg, str) or not says_limit(msg) or key.startswith(("mcp.", "mailer.", "activerecord.")): continue
    for path, ln, text in grep("server", r"I18n\.t\(['\"]" + re.escape(key) + r"['\"]", ["app", "lib"])[:4]:
        L = show("server", path)
        add(side="server", module=module_of(path)[1], where="server", field="", message=msg, when=condition_in_words(L, ln - 1), file=f"{path}:{ln}")
# numericality / length validations on business records (Rails' own words)
SKIP_MODEL = re.compile(r"log|snapshot|tag|sidekiq|notification|automation|audit|version|cache|token|session|webhook", re.I)
RAILS = {"greater_than": "must be greater than {}", "greater_than_or_equal_to": "must be greater than or equal to {}",
         "less_than": "must be less than {}", "less_than_or_equal_to": "must be less than or equal to {}",
         "only_integer": "must be an integer", "maximum": "is too long (maximum is {} characters)", "minimum": "is too short (minimum is {} characters)"}
for path, ln, text in grep("server", r"validates.*(numericality|length):", ["app/models"]):
    if SKIP_MODEL.search(path): continue
    fields = [words(f) for f in re.findall(r":(\w+)", text.split("numericality")[0].split("length")[0])]
    rec = re.sub(r"\.rb$", "", path.split("/")[-1]).replace("_", " ")
    cond = words(re.search(r"(?:if|unless):\s*(.+)$", text).group(1)) if re.search(r"\b(if|unless):", text) else ""
    for opt, val in re.findall(r"(greater_than_or_equal_to|greater_than|less_than_or_equal_to|less_than|only_integer|maximum|minimum):\s*([\w.]+)", text):
        for f in fields:
            if f: add(side="server", module=module_of(path)[1], where="server", field=f"{rec} — {f}", message=f"{f.capitalize()} " + RAILS[opt].format(words(val) if not val[0].isdigit() else val),
                      when=cond, file=f"{path}:{ln}")

# ── screen ───────────────────────────────────────────────────────────────────
def resolve(arg):
    m = re.search(r"t\(\s*['\"`]([\w.]+)['\"`]", arg) or re.search(r"^\s*['\"`]([\w.]+)['\"`]", arg)
    if m and m.group(1) in EN: return EN[m.group(1)]
    if m and "." in m.group(1):
        hit = [v for k, v in EN.items() if k.endswith("." + m.group(1))]
        if hit: return hit[0]
    m = re.search(r"['\"`]([^'\"`]{3,180})['\"`]", arg)
    return m.group(1) if m else ""
def field_near(L, i):
    for j in range(i, max(-1, i - 6), -1):
        m = (re.search(r"^\s*['\"]?(\w+)['\"]?\s*:\s*(yup|Yup|string|number|array|object|mixed)", L[j]) or re.search(r"\bname[:=]\s*\{?['\"](\w+)['\"]", L[j])
             or re.search(r"\b(?:label|placeholder)[:=]\s*\{?\s*(?:t\()?['\"]([\w .]+)['\"]", L[j]))
        if m:
            v = m.group(1)
            if "." in v: v = resolve(f"'{v}'") or v.split(".")[-1]
            return words(re.sub(r"(?<=[a-z])(?=[A-Z])", "_", v).replace(" ", "_").lower())
    return ""
def skip(path): return bool(re.search(r"__tests__|\.test\.|\.stories\.|/mocks?/|translations/", path))
# form rules with a limit
for path, ln, text in grep("screen", r"\.(min|max|positive|negative|integer|moreThan|lessThan|matches|typeError|length)\(", ["src"]):
    if skip(path) or re.search(r"Math\.(min|max)|\.length\(\)|lodash|_\.(min|max)", text): continue
    L = show("screen", path); i = ln - 1; seg = " ".join(L[i:i + 3])
    m = re.search(r"\.(min|max|positive|negative|integer|moreThan|lessThan|matches|typeError|length)\(([^;]*)", seg)
    if not m or not re.search(r"yup|Yup|schema|\.number\(|\.string\(", " ".join(L[max(0, i - 6):i + 1])): continue
    args = m.group(2)
    num = re.match(r"\s*([\d.]+)\s*,", args)
    msg = resolve(args.split(",", 1)[1] if num else args)
    rule = {"min": "at least {}", "max": "at most {}", "positive": "above 0", "negative": "below 0", "integer": "a whole number",
            "moreThan": "more than {}", "lessThan": "less than {}", "matches": "in the expected format", "typeError": "a number", "length": "exactly {} long"}[m.group(1)]
    add(side="screen", module=module_of(path)[1], where=screen_name(path), field=field_near(L, i), message=msg if says_limit(msg) or msg else "",
        rule=rule.format(num.group(1) if num else "the limit"), file=f"{path}:{ln}")
# translation messages with a limit, wherever a screen uses them
lim_tr = {k: v for k, v in EN.items() if isinstance(v, str) and says_limit(v) and not NOT_LIM.search(k)}
for key, msg in lim_tr.items():
    for path, ln, text in grep("screen", re.escape(key.split(".")[-1]) + r"['\"`]", ["src"])[:4]:
        if skip(path) or key.split(".")[0] not in " ".join(show("screen", path)[max(0, ln - 40):ln + 2]) and "." in key and not re.search(re.escape(key), text): continue
        add(side="screen", module=module_of(path)[1], where=screen_name(path), field=field_near(show("screen", path), ln - 1), message=msg, file=f"{path}:{ln}")
# fixed limits on inputs (no message)
for path, ln, text in grep("screen", r"(maxLength=\{?[0-9]+|[^a-zA-Z](min|max)=\{-?[0-9.]+\}|allowNegative=\{false\}|decimalScale=\{[0-9]+\})", ["src"]):
    if skip(path): continue
    L = show("screen", path); i = ln - 1
    rules = []
    for a, v in re.findall(r"(maxLength|min|max|decimalScale)=\{?(-?[0-9.]+)", text):
        rules.append({"maxLength": f"at most {v} characters", "min": f"at least {v}", "max": f"at most {v}", "decimalScale": f"at most {v} decimals"}[a])
    if "allowNegative={false}" in text: rules.append("no negative numbers")
    for r in rules:
        add(side="limit", module=module_of(path)[1], where=screen_name(path), field=field_near(L, i), message="", rule=r, file=f"{path}:{ln}")

# ── one line per (where, field, message, rule) ───────────────────────────────
seen, compact = set(), []
for o in out:
    if o["message"] and re.fullmatch(r"[\w.]+", o["message"]) and "." in o["message"]: continue
    if o["side"] != "limit" and not o["message"]: continue
    if o["message"] and re.match(r"^\^|\$$|^/", o["message"]): continue   # a pattern, not words a person sees
    if o["message"] and re.search(r"\b[a-z]+_[a-z_]+\b", o["message"]): continue   # names an API parameter (min_records): not on a screen
    if o["side"] == "screen" and not re.search(r"cannot|can'?t|should|must|exceed|valid|not allowed|too |only|at ?least|at most|greater|less|more than|negative|decimal|zero", o["message"], re.I): continue
    k = (o["where"], o["field"], o["message"], o.get("rule", ""))
    if k in seen: continue
    seen.add(k); compact.append({k2: v for k2, v in o.items() if k2 != "file" and v != ""} | {"field": o["field"], "message": o["message"], "where": o["where"]})
json.dump(compact, open(os.path.join(ROOT, "knowledge", "product", "input-limits.json"), "w"), indent=0, ensure_ascii=False)
by = collections.defaultdict(list)
for o in compact: by[o["module"] or "Other"].append(o)
md = ["# What Procol's code limits on what a person types", "",
      "Read from Procol's own code (no model): the messages a person sees when a number, amount, date or text is outside what the code allows, the condition the server checks, and fixed limits on inputs. A case about a decimal, negative, zero, too-long or more-than-allowed value expects these exact words; where nothing is listed, the code has no limit of its own and the case records what happens.", ""]
for mod in sorted(by):
    md.append(f"## {mod}")
    for o in by[mod]:
        if o["side"] == "server": md.append(f"- the server refuses with \"{o['message']}\"" + (f" when {o['when']}" if o.get("when") else "") + (f" ({o['field']})" if o["field"] else ""))
        elif o["side"] == "screen": md.append(f"- {o['where']}" + (f" — {o['field']}" if o["field"] else "") + f": \"{o['message']}\"" + (f" (must be {o['rule']})" if o.get("rule") else ""))
        else: md.append(f"- {o['where']}" + (f" — {o['field']}" if o["field"] else "") + f": takes {o['rule']}")
    md.append("")
open(os.path.join(ROOT, "knowledge", "product", "input-limits.md"), "w").write("\n".join(md))
c = collections.Counter(o["side"] for o in compact)
print(len(compact), "limits:", dict(c))
