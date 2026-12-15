#!/usr/bin/env python3
"""Which buttons and fields Procol's screens grey out, and while what — read from the screen code, no model.

  python3 scripts/greyed_out.py  → knowledge/product/greyed-out.md (+ data/learned/greyed-out.json)

For every `disabled={…}` in src/views and src/components: the label of the control (the app's own English text from
src/translations/en.json, JSX text, title / label props), and the condition in plain words — followed one step when it
is a variable of the same file (`const disableX = …`) or a prop given by the screen that renders it (`disableX={…}`).
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard.
"""
import json, os, re, subprocess, collections, functools, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
src = open(os.path.join(HERE, "settings_effects.py")).read()
head = src.split("out = {}\nfor key, u in usage.items():")[0].replace(
    'usage = json.load(open(os.path.join(ROOT, "data", "learned", "settings-usage.json")))', "usage = {}")
g = {"__file__": os.path.join(HERE, "settings_effects.py"), "__name__": "se"}
exec(compile(head, "settings_effects.py", "exec"), g)
show, EN, screen_name = g["show"], g["EN"], g["screen_name"]
DASH = "/Users/animesh/Desktop/procol/procol-client-dashboard"

def grep(pattern, paths):
    p = subprocess.run(["git", "-C", DASH, "grep", "-I", "-n", "-E", pattern, "origin/main", "--"] + paths, capture_output=True, text=True)
    out = []
    for l in p.stdout.splitlines():
        m = re.match(r"origin/main:([^:]+):(\d+):(.*)$", l)
        if m: out.append((m.group(1), int(m.group(2)), m.group(3)))
    return out

def human(ident):
    ident = re.sub(r"^(is|has|should|can|show|enable|disable|allow)(?=[A-Z])", lambda m: {"disable": "disable "}.get(m.group(1), ""), ident)
    w = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", ident).replace("_", " ").lower().strip()
    return re.sub(r"\s+", " ", w)

ATOM_NEG = re.compile(r"^!+\s*\(?\s*(.+?)\)?$")
def atom_words(a, L=None, depth=0):
    a = a.strip().strip("()").strip()
    if not a or a in ("true", "false"): return ""
    neg = False
    m = ATOM_NEG.match(a)
    if m: neg, a = True, m.group(1)
    m = re.match(r"(?:isEmpty|_\.isEmpty|lodash\.isEmpty)\((.+)\)$", a)
    if m: return f"no {human(m.group(1).split('.')[-1])}" if not neg else f"{human(m.group(1).split('.')[-1])} given"
    m = re.match(r"(.+?)\??\.length\s*(===?|<=?|>)\s*(\d+)$", a) or re.match(r"(.+?)\??\.length$", a)
    if m:
        what = human(m.group(1).split(".")[-1])
        if len(m.groups()) == 1: return f"no {what}" if neg else f"some {what}"
        op, n = m.group(2), m.group(3)
        if (op in ("==", "===") and n == "0") or (op == "<" and n == "1"): return f"no {what}"
        return f"{what} count {op} {n}"
    m = re.match(r"(.+?)\s*(===?|!==?)\s*['\"`]?([\w .-]+)['\"`]?$", a)
    if m:
        eq = m.group(2).startswith("=") ^ neg
        return f"{human(m.group(1).split('.')[-1])} {'is' if eq else 'is not'} {m.group(3).split('.')[-1]}"
    if re.fullmatch(r"[\w.?]+", a):
        if L is not None and depth < 2 and "." not in a:
            d = definition(L, a)
            if d and not re.match(r"\s*(use\w+|\(|async|function|\{|\[)", d):
                inner = cond_words(d, L, depth + 1)
                if inner: return f"not ({inner})" if neg else (f"({inner})" if (" or " in inner or " and " in inner or ";" in inner) else inner)
        raw = a.replace("?", "").split(".")[-1]
        w = human(raw)
        return (f"no {w}" if re.match(r"has[A-Z]", raw) else f"not {w}") if neg else w
    if re.fullmatch(r"[\w.?]+\(.*\)", a):
        w = human(a.split("(")[0].split(".")[-1])
        return f"not {w}" if neg else w
    return ""

def cond_words(expr, L=None, depth=0):
    expr = re.sub(r"\s+", " ", expr).strip().rstrip(";")
    t = re.fullmatch(r"([!\w.]+)\s*\?\s*([^?:]+?)\s*:\s*([^?:]+)", expr)
    if t:   # a simple ternary: "for <c>: <a>; otherwise: <b>"
        c, a, b = (cond_words(x, L, depth + 1) for x in t.groups())
        return f"for {c}: {a}; otherwise: {b}" if c and a and b else ""
    if re.search(r"(?<!\?)\?(?![.?])", expr): return ""   # a nested ternary: too twisted for plain words
    parts = [atom_words(p, L, depth) for p in re.split(r"\|\||&&", expr)]
    joiner = " or " if "||" in expr and "&&" not in expr else (" and " if "&&" in expr and "||" not in expr else "; ")
    parts = [p for p in parts if p]
    return joiner.join(dict.fromkeys(parts))[:220]

def definition(L, name):
    for i, l in enumerate(L):
        m = re.match(rf"\s*(?:const|let|var)\s+{re.escape(name)}\s*=\s*(.*)$", l)
        if m:
            expr = m.group(1)
            j = i
            while not re.search(r";\s*$", expr) and j + 1 < len(L) and j - i < 8: j += 1; expr += " " + L[j].strip()
            if re.match(r"\s*use(Memo|Callback)\(", expr):
                m2 = re.search(r"=>\s*\(?(.+?)\)?\s*,\s*\[", expr) or re.search(r"return\s+(.+?);", expr)
                return m2.group(1) if m2 else ""
            return expr
    return ""

@functools.lru_cache(maxsize=2000)
def prop_values(name):
    vals = []
    for path, ln, text in [x for x in grep(rf"{re.escape(name)}=\{{", ["src"]) if re.search(rf"(?<![\w]){re.escape(name)}=\{{", x[2])][:3]:
        m = re.search(rf"\b{re.escape(name)}=\{{(.+?)\}}\s*(/?>|\w+=|$)", text)
        if m: vals.append((path, m.group(1)))
    return vals

def label_near(L, i):
    seg = L[max(0, i - 6): i + 14]
    for l in seg[6:] + seg[:6][::-1]:
        for k in re.findall(r"""\bt\(\s*["'`]([\w.\-]+)["'`]""", l):
            v = EN.get(k)
            if isinstance(v, str) and 2 < len(v) < 60: return v
        m = re.search(r">\s*([A-Z][A-Za-z &'/-]{2,40}?)\s*<", l)
        if m: return m.group(1).strip()
        m = re.search(r"""\b(title|label|okText|placeholder)\s*=\s*["']([^"'{}]{3,50})["']""", l)
        if m: return m.group(2)
    return ""

rows = []
for path, ln, text in grep(r"disabled=\{", ["src/views", "src/components"]):
    if re.search(r"__tests__|\.test\.|\.stories\.", path): continue
    m = re.search(r"disabled=\{(.+?)\}\s*(/?>|\w+=|$)", text) or re.search(r"disabled=\{(.+)$", text)
    if not m: continue
    expr = m.group(1).strip()
    L = show("screen", path)
    words, via = "", ""
    if re.fullmatch(r"[\w.]+", expr) and not expr.startswith("!"):
        name = expr.split(".")[-1]
        d = definition(L, name)
        if d: words, via = cond_words(d, L), "same screen"
        else:
            for p, v in prop_values(name):
                words = cond_words(v, show("screen", p))
                if words: via = screen_name(p); break
        if not words: words = cond_words(expr, L)
    else:
        words = cond_words(expr, L)
    label = label_near(L, ln - 1)
    if not words or not label: continue
    if not re.search(r"[A-Za-z]{3}", label) or re.fullmatch(r"[DMYHhms ,/:-]+|Do MMM YYYY", label) or re.match(r"(?i)(please )?enter (value|here)", label): continue
    if words in ("assigned", "disabled", "disable", "is disabled", "not enabled", "readonly", "read only", "view only"): continue  # passed through, says nothing
    tip = ""
    for l in L[max(0, ln - 16): ln + 4]:
        for k in re.findall(r"""\bt\(\s*["'`]([\w.\-]+)["'`]""", l):
            v = EN.get(k)
            if isinstance(v, str) and re.search(r"(?i)tool ?tip", k) and len(v) > 8: tip = v.strip()
    rows.append({"where": screen_name(path), "file": path, "line": ln, "label": label, "while": words, "via": via, "says": tip})

os.makedirs(os.path.join(ROOT, "data", "learned"), exist_ok=True)
json.dump(rows, open(os.path.join(ROOT, "data", "learned", "greyed-out.json"), "w"), indent=1, ensure_ascii=False)
by = collections.defaultdict(list)
for r in rows: by[r["where"]].append(r)
out = ["# What Procol's screens grey out, and while what", "",
       "Read from the screen code (no model): each control that can be greyed out, its own label, and the condition in",
       "plain words (the names in the code, made readable). A greyed-out control is a gate: a positive case must make the",
       "condition false first; a negative case can check the control stays greyed out while it holds.", ""]
for where in sorted(by):
    out.append(f"## {where}")
    seen = set()
    for r in by[where]:
        k = (r["label"], r["while"])
        if k in seen: continue
        seen.add(k)
        out.append(f"- \"{r['label']}\" is greyed out while: {r['while']}" + (f" — the screen says \"{r['says']}\"" if r.get("says") else ""))
    out.append("")
open(os.path.join(ROOT, "knowledge", "product", "greyed-out.md"), "w").write("\n".join(out))
print(f"{len(rows)} greyed-out controls with a label and a condition, on {len(by)} screens")
# compact list for the case writer (src/session/moduleWriter.ts requiredText reads it with the mandatory fields)
compact, seen_c = [], set()
for r in rows:
    k = (r["where"], r["label"], r["while"])
    if k in seen_c: continue
    seen_c.add(k); compact.append({"where": r["where"], "label": r["label"], "while": r["while"], "says": r.get("says", "")})
json.dump(compact, open(os.path.join(ROOT, "knowledge", "product", "greyed-out.json"), "w"), indent=0, ensure_ascii=False)

