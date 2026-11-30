#!/usr/bin/env python3
"""Which emails Procol sends, to whom, with what subject, and what sends them — read from the code, no model.

  python3 scripts/emails.py   → knowledge/product/emails.md + .json

About 180 of the 3,161 record-only cases in the 30 Nov metric sessions said "the document does not say which emails
are sent or their text". The server's mailers say it: each mail(...) call's recipient and subject (a literal, an
I18n message, or the variable the method builds), and the places in the server that call that mailer, with the
condition the caller checks. A subject built from a company's communication template is said to come from it.
Read-only `git show` / `git grep` on origin/main of procol-backend.
"""
import json, os, re, sys, subprocess, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
_rc = os.path.join(HERE, "required_checks.py")
_g = {"__file__": _rc, "__name__": "rc"}
_save = sys.argv; sys.argv = [sys.argv[0]]
exec(compile(open(_rc).read().split("# ── server ──")[0], _rc, "exec"), _g)
sys.argv = _save
show, YFLAT, grep, REPOS = _g["show"], _g["YFLAT"], _g["grep"], _g["REPOS"]
module_of, words, condition_in_words = _g["module_of"], _g["words"], _g["condition_in_words"]

def interp(s):
    s = re.sub(r"#\{([^}]*)\}", lambda m: "<" + (words(re.sub(r"[^\w.]+", " ", m.group(1)).split(".")[-1].strip()) or "value") + ">", s)
    s = re.sub(r"%\{(\w+)\}", lambda m: "<" + words(m.group(1)) + ">", s)
    return re.sub(r"\s+", " ", s).strip()

def lit(expr, body):
    """a subject expression → words: a string, an I18n message, or what the method assigns to the variable"""
    expr = expr.strip().rstrip(")").strip()
    m = re.match(r"""^(["'])(.*)\1$""", expr)
    if m: return interp(m.group(2))
    m = re.search(r"""I18n\.t\(\s*["']([\w.]+)["']""", expr) or re.search(r"""\bt\(\s*["']([\w.]+)["']""", expr)
    if m:
        k = m.group(1); v = YFLAT.get(k) or next((v for kk, v in YFLAT.items() if kk.endswith("." + k)), None)
        return interp(v) if isinstance(v, str) else ""
    var = re.match(r"^@?(\w+)$", expr)
    if var:
        for l in body:
            a = re.search(r"^\s*@?" + re.escape(var.group(1)) + r"\s*=\s*(.+)$", l)
            if a and not re.match(r"^\s*@?\w+\s*=\s*@?" + re.escape(var.group(1)) + r"\b", l):
                got = lit(a.group(1), [])
                if got: return got
    return ""

def to_words(expr):
    e = re.sub(r"\.email\b|\.emails\b|\.pluck\(:email\)|\.map\(&:email\)|\.compact|\.uniq|\.flatten", "", expr)
    e = re.sub(r"[@:]", "", e).split(".")[-1] if "." in e else re.sub(r"[@:]", "", e)
    return words(re.sub(r"[^\w]+", " ", e).strip()) or "the people the caller passes"

mailers = subprocess.run(["git", "-C", REPOS["server"], "ls-tree", "-r", "--name-only", "origin/main", "app/mailers"], capture_output=True, text=True).stdout.split()
out = []
for path in mailers:
    if path.endswith("application_mailer.rb") or not path.endswith(".rb"): continue
    L = show("server", path)
    cls = next((re.search(r"class\s+(\w+)", l).group(1) for l in L if re.search(r"^\s*class\s+\w+", l)), None)
    if not cls: continue
    # methods
    starts = [(i, re.search(r"^\s*def\s+(self\.)?(\w+)", l).group(2)) for i, l in enumerate(L) if re.search(r"^\s*def\s+(self\.)?\w+", l)]
    for k, (i, name) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(L)
        body = L[i:end]
        calls = [l for l in body if re.search(r"\bmail\(", l)]
        if not calls: continue
        subj, to = "", ""
        for c in calls:
            seg = c
            sm = re.search(r"subject:\s*(.+?)(?:,\s*\w+:|\)\s*(?:\.|$)|$)", seg)
            tm = re.search(r"\bto:\s*(.+?)(?:,\s*\w+:|\)\s*(?:\.|$)|$)", seg)
            if sm and not subj: subj = lit(sm.group(1), body)
            if tm and not to: to = to_words(tm.group(1))
        from_template = any(re.search(r"communication_template|template\.(subject|body)|CommunicationTemplate", l) for l in body)
        # who sends it
        callers = []
        for cp, cl, ct in grep("server", re.escape(cls) + r"(\.with\([^)]*\))?\." + re.escape(name) + r"\b", ["app", "lib"])[:6]:
            if cp == path or "spec/" in cp: continue
            CL = show("server", cp)
            who = re.sub(r"\.rb$", "", cp.split("/")[-1]).replace("_", " ")
            entry = {"by": who, "when": condition_in_words(CL, cl - 1), "module": module_of(cp)[1]}
            # a worker / job sends it: one hop up to what queues that worker (perform_async / perform_in / perform_later)
            if re.search(r"(_worker|_job)\.rb$", cp):
                wcls = next((re.search(r"class\s+(\w+)", l).group(1) for l in CL if re.search(r"^\s*class\s+\w+", l)), None)
                sends = {x for l in CL for x in re.findall(r"\b(\w+Mailer)\.(?:with\([^)]*\)\.)?(\w+)", l)}
                if len(sends) > 2:
                    # a worker that sends many emails: what queues it with this email's name
                    up = [x for x in grep("server", r"['\":]" + re.escape(name) + r"\b", ["app", "lib"])
                          if "spec/" not in x[0] and "mailers/" not in x[0] and x[0] != cp and re.search(r"perform_(async|in|at|later)|deliver|mail", x[2])][:2]
                    if up:
                        up_p, up_l, _ = up[0]; UL = show("server", up_p)
                        entry = {"by": re.sub(r"\.rb$", "", up_p.split("/")[-1]).replace("_", " "), "via": who,
                                 "when": condition_in_words(UL, up_l - 1), "module": module_of(up_p)[1]}
                    wcls = None
                if wcls:
                    up = [x for x in grep("server", re.escape(wcls) + r"\.(perform_async|perform_in|perform_at|perform_later|set\()", ["app", "lib"]) if "spec/" not in x[0]][:3]
                    if up:
                        up_p, up_l, _ = up[0]; UL = show("server", up_p)
                        entry = {"by": re.sub(r"\.rb$", "", up_p.split("/")[-1]).replace("_", " "), "via": who,
                                 "when": " and ".join(x for x in [condition_in_words(UL, up_l - 1), entry["when"]] if x), "module": module_of(up_p)[1]}
            callers.append(entry)
        purpose = words(re.sub(r"_mailer$", "", re.sub(r"(?<=[a-z])(?=[A-Z])", "_", cls).lower())) + (" — " + words(re.sub(r"_?mailer_?", "_", name).strip("_")) if name not in ("perform", "send_mail", "send_email", "notify") else "")
        out.append({"mailer": cls, "method": name, "purpose": purpose, "to": to, "subject": subj, "fromTemplate": from_template,
                    "callers": callers, "module": (callers[0]["module"] if callers else module_of(path)[1])})

json.dump(out, open(os.path.join(ROOT, "knowledge", "product", "emails.json"), "w"), indent=0, ensure_ascii=False)
by = collections.defaultdict(list)
for o in out: by[o["module"] or "Other"].append(o)
md = ["# Which emails Procol sends", "",
      "Read from Procol's server code (no model): each email, who receives it, its subject line as the code builds it (<…> is filled in from the record), and what in the server sends it, with the condition it checks. An email whose company has its own communication template may carry that template's subject and words instead. A case about an email expects this recipient and subject; an email not listed here is not sent by Procol's code.", ""]
for mod in sorted(by):
    md.append(f"## {mod}")
    for o in sorted(by[mod], key=lambda x: x["purpose"]):
        line = f"- {o['purpose'].capitalize()}: to {o['to'] or 'the people the caller passes'}"
        line += f", subject \"{o['subject']}\"" if o["subject"] else ", subject built from the record"
        if o["fromTemplate"]: line += " (or the company's communication template)"
        if o["callers"]:
            c = o["callers"][0]
            line += f" — sent by {c['by']}" + (f" when {c['when']}" if c["when"] else "")
            if len(o["callers"]) > 1: line += f" (and {len(o['callers']) - 1} more place{'s' if len(o['callers']) > 2 else ''})"
        else: line += " — no caller found by name (sent from a job or a template)"
        md.append(line)
    md.append("")
open(os.path.join(ROOT, "knowledge", "product", "emails.md"), "w").write("\n".join(md))
print(len(out), "emails;", sum(1 for o in out if o["subject"]), "with a subject in words;", sum(1 for o in out if o["callers"]), "with a caller")
