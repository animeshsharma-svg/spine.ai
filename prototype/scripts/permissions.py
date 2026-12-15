#!/usr/bin/env python3
"""Who may do what in Procol — read from the server's permission policies, no model.

  python3 scripts/permissions.py   → knowledge/product/permissions.md + .json

About 240 of the 3,161 record-only cases in the 30 Nov metric sessions asked "can another buyer / a collaborator /
someone without the right do this?" and recorded what happens. The server's policies say it: each action of a record
is allowed to anyone in the company, to the owner, to a super admin, to a role that has a module · operation
permission, or when a setting is on. A refused action answers with the server's error 455 (its words below).
Procol staff and super admins pass every role check; a company that is not a client skips the role check.
Read-only `git show` / `git grep` on origin/main of procol-backend.
"""
import json, os, re, sys, subprocess, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
_rc = os.path.join(HERE, "required_checks.py")
_g = {"__file__": _rc, "__name__": "rc"}
_save = sys.argv; sys.argv = [sys.argv[0]]
exec(compile(open(_rc).read().split("# ── server ──")[0], _rc, "exec"), _g)
sys.argv = _save
show, grep, REPOS, API_ERR = _g["show"], _g["grep"], _g["REPOS"], _g["API_ERR"]
module_of, words, one_condition = _g["module_of"], _g["words"], _g["one_condition"]
REFUSED = API_ERR.get("455") or API_ERR.get(455) or ""

def who_of(body):
    t = " ".join(l.strip() for l in body)
    got, settings = [], []
    for m in re.finditer(r"is_allowed_to_perform_action\?\(([^)]*)\)", t):
        mod = re.search(r"module_name:\s*['\"]?([\w.]+)", m.group(1)); op = re.search(r"operation:\s*['\"]?([\w.]+)", m.group(1))
        tt = re.search(r"team_type:\s*['\"]?(\w+)", m.group(1))
        if mod and op: got.append(f'a role with the permission "{words(mod.group(1))} · {words(op.group(1))}"' + (f" ({words(tt.group(1))} team)" if tt and tt.group(1) != "nil" else ""))
    if re.search(r"is_super_admin", t): got.append("a super admin")
    if re.search(r"is_procol_employee", t): got.append("Procol staff")
    if re.search(r"\buser_id\s*==\s*Current\.user\.id|Current\.user\.id\s*==\s*\w+\.user_id|created_by\w*\s*==\s*Current\.user|owner\w*\s*==\s*Current\.user", t): got.append("the owner (who created it)")
    if re.search(r"collaborat", t): got.append("a collaborator")
    if re.search(r"approver", t, re.I): got.append("an approver of it")
    if re.search(r"allowed_companies|Current\.workspace|company_id\s*==\s*Current", t): got.append("someone in the same company")
    for m in re.finditer(r"config\[['\"](\w+)['\"]\]|config_key:\s*['\"](\w+)['\"]|cached_all_configs\([^)]*['\"](\w+)['\"]", t):
        settings.append(next(x for x in m.groups() if x))
    if not got and re.fullmatch(r"\s*(return\s+)?true\s*", " ".join(l for l in body if l.strip())): got = ["anyone in the company"]
    if not got and re.fullmatch(r"\s*(return\s+)?false\s*", " ".join(l for l in body if l.strip())): got = ["no one"]
    conds = [c for c in (one_condition(l) for l in body if re.search(r"\b(if|unless)\b", l)) if c][:3]
    return list(dict.fromkeys(got)), list(dict.fromkeys(settings)), conds

pols = subprocess.run(["git", "-C", REPOS["server"], "ls-tree", "-r", "--name-only", "origin/main", "app/policies"], capture_output=True, text=True).stdout.split()
out = []
for path in pols:
    if path.endswith("application_policy.rb"): continue
    L = show("server", path)
    rec = words(re.sub(r"_policy\.rb$", "", path.split("/")[-1]))
    bodies = {}
    for k, l in enumerate(L):
        mm = re.match(r"^(\s*)def\s+(\w+)\?\s*$", l)
        if mm:
            e = k + 1
            while e < len(L) and not re.match(r"^" + mm.group(1) + r"end\b", L[e]): e += 1
            bodies[mm.group(2)] = [re.sub(r"\s#.*$", "", x) for x in L[k + 1:e] if not x.strip().startswith("#")]
    def resolved(name, depth=0):
        """who / settings / checks of a policy action, with the actions it calls (submit? → add_response?) merged in"""
        who, settings, conds = who_of(bodies.get(name, []))
        if depth < 3:
            for other in re.findall(r"\b(\w+)\?", " ".join(bodies.get(name, []))):
                if other != name and other in bodies:
                    w2, s2, c2 = resolved(other, depth + 1)
                    who += [w for w in w2 if w not in who and w != "anyone in the company"] if who else w2
                    settings += [x for x in s2 if x not in settings]; conds += [x for x in c2 if x not in conds]
        return who, settings, conds[:3]
    i = 0
    while i < len(L):
        m = re.match(r"^(\s*)def\s+(\w+)\?\s*$", L[i])
        if not m: i += 1; continue
        ind, name = m.group(1), m.group(2)
        j = i + 1
        while j < len(L) and not re.match(r"^" + ind + r"end\b", L[j]): j += 1
        body = [re.sub(r"\s#.*$", "", l) for l in L[i + 1:j] if not l.strip().startswith("#")]
        who, settings, conds = resolved(name)
        # how many server actions ask this policy (authorize record, :name?) — 0 means the action's own name
        uses = len([x for x in grep("server", r"authorize[[:space:]]*\(?[^,]+,[[:space:]]*:" + re.escape(name) + r"\?", ["app/controllers"]) if "spec/" not in x[0]])
        out.append({"record": rec, "action": words(name), "who": who, "settings": settings, "when": conds, "uses": uses, "module": module_of(path)[1]})
        i = j + 1

json.dump({"refused": REFUSED, "rules": out}, open(os.path.join(ROOT, "knowledge", "product", "permissions.json"), "w"), indent=0, ensure_ascii=False)
by = collections.defaultdict(list)
for o in out: by[o["module"] or "Other"].append(o)
md = ["# Who may do what in Procol", "",
      f"Read from the server's permission policies (no model). Each line: a record, an action on it, and what the server looks at before allowing it (a role permission, Procol staff, a super admin, the owner, the record being in the person's own companies, a setting) — the code may need all of them or any one; a person who meets none is refused. A role permission (\"module · operation\") is given to a role in a team type under Admin → Roles; Procol staff and super admins pass every role check, and a company that is not a client skips it. A refused action answers with the server's message \"{REFUSED}\" (error 455). A case about a person from another company, or a role without the listed permission, expects that refusal.", ""]
for mod in sorted(by):
    md.append(f"## {mod}")
    for o in sorted(by[mod], key=lambda x: (x["record"], x["action"])):
        if o["who"] == ["anyone in the company"] and not o["settings"] and not o["when"]: continue
        line = f"- {o['record']} — {o['action']}: " + (("anyone in the company" if o["who"] == ["anyone in the company"] else "looks at " + "; ".join(o["who"])) if o["who"] else "decided by the checks below")
        if o["settings"]: line += " · settings read: " + ", ".join(f"`{s}`" for s in o["settings"])
        if o["when"]: line += " · checks: " + "; ".join(o["when"])
        md.append(line)
    open_all = sorted({o["record"] for o in by[mod] if o["who"] == ["anyone in the company"] and not o["settings"] and not o["when"]})
    if open_all: md.append(f"- open to anyone in the company (no role check): actions on {', '.join(open_all)}")
    md.append("")
open(os.path.join(ROOT, "knowledge", "product", "permissions.md"), "w").write("\n".join(md))
c = collections.Counter("role" if any("permission" in w for w in o["who"]) else (o["who"][0] if o["who"] else "checks") for o in out)
print(len(out), "policy actions;", dict(c.most_common(8)), "refused:", REFUSED[:80])
