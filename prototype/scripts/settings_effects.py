#!/usr/bin/env python3
"""What each Procol setting really does — the words a person meets because of it, read from the code (no model).

  python3 scripts/settings_effects.py   → data/learned/settings-effects.json

Builds on data/learned/settings-usage.json (where each setting is read). For every place it is read it follows the
value one step (the prop / variable it lands in) and keeps, from the lines around each use:
  screen: the words on the screen there (translations resolved from src/translations/en.json, button and tooltip
          text, labels) and what the code does with it (greys out, hides, blocks typing, makes required…)
  server: the messages the server answers with there (numeric api_errors codes and I18n keys resolved from
          config/locales/en-IN.yml, literal messages) and whether it refuses or changes what is saved.
Read-only `git show` / `git grep` on origin/main of procol-client-dashboard and procol-backend; nothing written there.
"""
import json, os, re, subprocess, collections, functools
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
REPOS = {"screen": "/Users/animesh/Desktop/procol/procol-client-dashboard", "server": "/Users/animesh/Desktop/procol/procol-backend"}
usage = json.load(open(os.path.join(ROOT, "data", "learned", "settings-usage.json")))

@functools.lru_cache(maxsize=4000)
def show(repo, path):
    p = subprocess.run(["git", "-C", REPOS[repo], "show", f"origin/main:{path}"], capture_output=True, text=True)
    return p.stdout.splitlines() if p.returncode == 0 else []

# ── text sources ──────────────────────────────────────────────────────────────
def flatten(d, pre=""):
    out = {}
    for k, v in (d or {}).items():
        kk = f"{pre}.{k}" if pre else str(k)
        if isinstance(v, dict): out.update(flatten(v, kk))
        else: out[kk] = v
    return out
EN = flatten(json.loads("\n".join(show("screen", "src/translations/en.json")) or "{}"))
def tiny_yaml(lines):
    """Enough YAML for Rails locale files: nested `key:` blocks and `key: "value"` leaves (no PyYAML here)."""
    root, stack = {}, [(-1, None)]
    stack[0] = (-1, root)
    for raw in lines:
        if not raw.strip() or raw.lstrip().startswith("#") or raw.lstrip().startswith("- "): continue
        ind = len(raw) - len(raw.lstrip(" "))
        m = re.match(r'\s*("?[^":]+"?)\s*:\s*(.*)$', raw)
        if not m: continue
        k, v = m.group(1).strip('"').strip("'"), m.group(2).strip()
        while stack and stack[-1][0] >= ind: stack.pop()
        parent = stack[-1][1]
        if not isinstance(parent, dict): continue
        if v in ("", "|", ">"):
            parent[k] = {}; stack.append((ind, parent[k]))
        else:
            parent[k] = v.strip('"').strip("'")
    return root
Y = tiny_yaml(show("server", "config/locales/en-IN.yml"))
Y = Y.get("en-IN", Y)
API_ERR = {str(k): (v or {}).get("message") for k, v in (Y.get("api_errors") or {}).items() if isinstance(v, dict)}
YFLAT = flatten(Y)

def camel(key):
    a, *rest = key.split("_")
    return a + "".join(w[:1].upper() + w[1:] for w in rest)

WORDY = re.compile(r"^(?=.*[A-Za-z]{3})(?!.*(?:\.jsx?|\.rb|/|::|=>|\bpx\b|rgba?\(|^[a-z]+[A-Z]\w*$|^[a-z_]+$)).{3,160}$")
def wordy(s):
    s = s.strip().strip(",;")
    return s if s and WORDY.match(s) and not re.fullmatch(r"[\w-]+(\s[\w-]+)?", s) or (s and " " in s and len(s) > 6 and WORDY.match(s)) else ""

def screen_words(lines):
    trusted, loose = [], []
    for l in lines:
        for k in re.findall(r"""\bt\(\s*["'`]([\w.\-]+)["'`]""", l):
            v = EN.get(k)
            if isinstance(v, str): trusted.append(v)          # the app's own English text: always a screen word
        for s in re.findall(r">\s*([A-Z][^<>{}\n]{2,120}?)\s*<", l): trusted.append(s)   # JSX text
        for _, s in re.findall(r"""\b(title|label|message|tooltip|placeholder|content|description|text|okText|cancelText)\s*[=:]\s*["'`]([^"'`]{3,160})["'`]""", l): loose.append(s)
        for s in re.findall(r"""(?:message|notification|toast)\.\w+\(\s*["'`]([^"'`]{3,160})["'`]""", l): trusted.append(s)
    keep = [x.strip() for x in trusted if re.search(r"[A-Za-z]{3}", x) and not re.search(r"[{}$]|\.\w+\(", x)]
    return keep + [w for w in (wordy(x) for x in loose) if w]

ACTS = [("greys it out", r"\bdisabled\s*[=:{]|isDisabled|disable[A-Z]"), ("blocks typing or clicking", r"preventDefault|stopPropagation"),
        ("hides or shows part of the screen", r"&&\s*\(?\s*<|\?\s*\(?\s*<|return null|\bhidden\b|display:\s*['\"]?none|visible\s*[=:]"),
        ("makes a field required", r"required\s*[:=]\s*|isRequired|mandatory"), ("changes what is sent", r"payload|params\.|body\s*[:=]|dispatch\("),
        ("changes a column or list", r"columns?\b|\.filter\(|\.map\(")]
def acts(lines):
    t = "\n".join(lines)
    return [name for name, rx in ACTS if re.search(rx, t)]

def server_messages(lines):
    out = []
    for l in lines:
        for code in re.findall(r"(?:return|error_code\s*[:=]|raise_error\(|render_error\(|api_error\(|code:\s*)\s*(\d{2,4})\b", l):
            if API_ERR.get(code): out.append(API_ERR[code])
        for k in re.findall(r"""I18n\.t\(?\s*["':]([\w.]+)""", l):
            v = YFLAT.get(k)
            if isinstance(v, str): out.append(v)
        if re.search(r"raise|errors\.add|error[s]?\s*[:=]|message\s*[:=]|render\s+json|halt|flash|reason", l):
            for s in re.findall(r"""["']([^"'#{}]{8,200})["']""", l):
                if " " in s and re.search(r"[A-Za-z]{3}", s) and not re.search(r"SELECT|WHERE|::|\.rb|%\{|_id\b", s): out.append(s)
    return out

def server_acts(lines):
    t = "\n".join(lines); r = []
    if re.search(r"raise|errors\.add|return\s+\d{2,4}\b|render_error|api_error|halt|forbidden|unprocessable", t): r.append("refuses the request")
    if re.search(r"\.(update|save|create|assign_attributes)|\[\"?\w+\"?\]\s*=[^=]", t): r.append("changes what is saved")
    if re.search(r"(send|deliver)_?\w*mail|Mailer|notify|whatsapp|sms", t): r.append("changes who is told")
    if re.search(r"approval_(workflow|request|route)|ApprovalWorkflow|workflow_id", t): r.append("changes the approval route")
    return r

BLOCK_ACTS = [("hides it from the person", r"[\"']hidden[\"']|\bhide\w*|hidden\s*[:=]\s*true|visible\s*[:=]\s*false"),
              ("makes it read-only", r"read_?only|editable\s*[:=]\s*false|[\"']disabled[\"']|can_edit\s*[:=]\s*false"),
              ("narrows what is listed", r"\.where(\.not)?\(|\.reject\s*[{(]|\.select\s*[{(]|\.filter\s*[{(]|\.excluding\("),
              ("adds columns, fields or rows", r"(headers?|columns?|fields?|rows?|widgets?)\s*(<<|\+=|\.push|\.concat|\.append|\.insert)|\.merge!?\("),
              ("sends a mail or message", r"(send|deliver)_?\w*mail|Mailer|notif\w*|whatsapp|\bsms\b"),
              ("changes the approval route", r"approval_(workflow|request|route)|ApprovalWorkflow|workflow_id"),
              ("skips a step", r"^\s*(next|return)\s*(nil|true|false)?\s*$|\bskip\w*"),
              ("changes what is saved", r"\.(update|update_columns?|save|create|assign_attributes)[!(\s]"),
              ("changes an amount or limit", r"(price|amount|quantity|limit|tolerance|percent\w*|rate)\s*[*+/-]?=[^=]")]
def block_acts(lines):
    t = "\n".join(lines)
    return [name for name, rx in BLOCK_ACTS if re.search(rx, t, re.M)]

def aliases(key, text, repo):
    names = {key}
    if repo == "screen":
        names.add(camel(key))
        for a in re.findall(r"(\w+)\s*:\s*(?:\w+\.)*\w+\(\s*state\s*\)", text): names.add(a)
        for a in re.findall(r"const\s+(\w+)\s*=\s*useSelector", text): names.add(a)
    else:
        for a in re.findall(r"(@?\w+)\s*=\s*[^=].*", text):
            if not a.startswith("@") or True: names.add(a)
    return {n for n in names if len(n) > 3 and n not in {"self", "item", "config", "value", "params", "true", "false"}}

def dedupe(words):
    seen, keep = set(), []
    for w in words:
        if w.lower() not in seen: seen.add(w.lower()); keep.append(w)
    return keep

def method_bodies(L):
    """Ruby `def name` → its lines (to the next def at the same or lower indent), for one hop from a use to the rule."""
    out, i = {}, 0
    while i < len(L):
        m = re.match(r"(\s*)def\s+(?:self\.)?(\w+[?!]?)", L[i])
        if m:
            ind = len(m.group(1)); j = i + 1
            while j < len(L) and not re.match(r"\s{0,%d}(def |end\s*$)" % ind, L[j]): j += 1
            out[m.group(2)] = L[i: min(j + 1, i + 80)]; i = j
        i += 1
    return out

def effects_in(repo, path, hit_lines, key, extra=()):
    L = show(repo, path)
    if not L: return None
    names = set(extra)
    for h in hit_lines: names |= aliases(key, L[h - 1] if 0 < h <= len(L) else "", repo)
    # a plain name, config["key"], or a method on a record (`request.show_variant_widget?`, `company.flag`) is a use
    rx = re.compile(r"(?<!\w)(" + "|".join(re.escape(n) for n in names) + r")(?:\b|(?<=\?))")
    uses = [i for i, l in enumerate(L) if rx.search(l)][:40]
    near = lambda w: [l for i in uses for l in L[max(0, i - w): i + w + 1]]
    if repo == "screen":
        words = screen_words(near(10)); what = acts(near(2))
    else:
        # only what the setting's own condition controls: the `if` / `unless` block it opens (to its else / end), or the
        # line itself for a modifier (`raise … if flag`), plus one hop into methods called there
        bodies = method_bodies(L); checks = []
        for i in uses:
            l = L[i]
            cond = re.match(r"\s*(if|unless|elsif)\b", l) or re.search(r"\b(if|unless)\b.*$", l)
            if not cond: continue
            ind = len(l) - len(l.lstrip(" "))
            if re.match(r"\s*(if|unless|elsif)\b", l):
                blk = []
                for j in range(i + 1, min(len(L), i + 60)):
                    lj = L[j]; ij = len(lj) - len(lj.lstrip(" "))
                    if lj.strip() and ij <= ind and re.match(r"\s*(end|else|elsif|when|rescue)\b", lj): break
                    blk.append(lj)
            else:
                blk = [l]
            hop = []
            for name in {n for x in blk + [l] for n in re.findall(r"(\w+[?!]?)\s*\(", x) + re.findall(r"=\s*(\w+[?!]?)\b", x)}:
                if name in bodies: hop += bodies[name]
            q = r"\??[\"']?\]?"   # config["key"], a plain variable, or a method `flag?`
            neg = bool(re.search(r"\bunless\b", l)) ^ any(re.search(rf"(!\s*\(?\s*(?:[\w.&]+\.|[\w.]+\[[\"'])?{re.escape(n)}\b|\bnot\s+{re.escape(n)}\b|{re.escape(n)}{q}\s*(==\s*false|!=\s*true)|{re.escape(n)}{q}\.(blank|nil)\?)", l) for n in names)
            msgs = server_messages(blk + hop)
            refuses = bool(re.search(r"raise|errors\.add|return\s+\d{2,4}\b|render_error|api_error|halt|forbidden|unprocessable|error_code", "\n".join(blk + hop[:30])))
            did = [a for a in block_acts(blk + hop[:30]) if not (refuses and a == "skips a step")]
            if msgs or refuses or did: checks.append({"when": "off" if neg else "on", "messages": dedupe(msgs)[:6], "refuses": refuses, "acts": did})
        what = server_acts(near(3))
        words = [m for c in checks for m in c["messages"]]
        what = dedupe(what + [a for c in checks for a in c.get("acts", [])])
        return {"file": path, "uses": len(uses), "words": dedupe(words)[:12], "acts": what, "checks": checks}
    return {"file": path, "uses": len(uses), "words": dedupe(words)[:12], "acts": what}

def screen_name(path):
    m = re.search(r"src/views/([^/]+)", path) or re.search(r"src/components/([^/]+)", path)
    return re.sub(r"(?<!^)([A-Z])", r" \1", m.group(1)).replace("_", " ").strip().capitalize() + (" screen" if "/views/" in path else " (shared part)") if m else path

STORE_NAMES = {}
def git_grep_screen(name):
    p = subprocess.run(["git", "-C", REPOS["screen"], "grep", "-I", "-n", "-F", name, "origin/main", "--", "src/views", "src/components"], capture_output=True, text=True)
    out = collections.defaultdict(list)
    for l in p.stdout.splitlines():
        m = re.match(r"origin/main:([^:]+):(\d+):(.*)$", l)
        if m and re.search(rf"(?<![\w]){re.escape(name)}(?![\w])", m.group(3)) and not re.search(r"__tests__|\.test\.", m.group(1)): out[m.group(1)].append(int(m.group(2)))
    return out
@functools.lru_cache(maxsize=4000)
def _store_hop(path, line):
    """A setting read in the app's store (src/redux/…): the exported selector it sits in (when small) or the field it
    fills (`const canCloseBid = … .is_allowed_to_close_bid`), and the screens that use that name."""
    L = show("screen", path); i = line - 1
    if not (0 <= i < len(L)): return {}, ()
    names = []
    for j in range(i, max(-1, i - 4), -1):
        m = re.match(r"\s*export\s+const\s+(\w+)\s*=", L[j])
        if m: names.append(m.group(1)); break
    for j in range(i, max(-1, i - 3), -1):
        m = re.match(r"\s*(?:const|let)\s+(\w+)\s*=", L[j]) or re.match(r"\s*(\w+)\s*:\s*[^:]", L[j])
        if m and m.group(1) not in ("state", "item", "value", "config", "data", "return"): names.append(m.group(1)); break
    names = [n for n in dict.fromkeys(names) if len(n) > 5]
    files = collections.defaultdict(list)
    for n in names[:2]:
        for f, ls in list(git_grep_screen(n).items())[:6]: files[f] += ls
    return dict(files), tuple(names)
def store_hop(path, line, key):
    files, names = _store_hop(path, line)
    for f in files: STORE_NAMES[(key, f)] = tuple(set(STORE_NAMES.get((key, f), ())) | set(names))
    return files

out = {}
for key, u in usage.items():
    rec = {"screen": [], "server": []}
    for repo in ("screen", "server"):
        by_file = collections.defaultdict(list)
        for h in u.get(repo, []):
            p = h["file"]
            if repo == "screen" and re.search(r"src/redux/(user|auth)/", p): continue
            by_file[p].append(h["line"])
        hop = {}
        if repo == "screen":
            for h in u.get("screen", []):
                if re.search(r"src/redux/", h["file"]): hop.update(store_hop(h["file"], h["line"], key))
        for p, lines in list(by_file.items())[:12] + [(f, ls) for f, ls in hop.items() if f not in by_file][:8]:
            e = effects_in(repo, p, lines, key, extra=STORE_NAMES.get((key, p), ()))
            if e and (e["words"] or e["acts"]):
                if repo == "screen": e["where"] = screen_name(p)
                rec[repo].append(e)
    if rec["screen"] or rec["server"]: out[key] = rec

dst = os.path.join(ROOT, "data", "learned", "settings-effects.json")
json.dump(out, open(dst, "w"), indent=1, ensure_ascii=False)
n_s = sum(1 for r in out.values() if r["screen"]); n_v = sum(1 for r in out.values() if r["server"])
n_msg = sum(1 for r in out.values() if any(e["words"] for e in r["server"]))
print(f"{len(out)} of {len(usage)} settings: screen effects {n_s}, server effects {n_v}, server messages {n_msg} → {dst}")
