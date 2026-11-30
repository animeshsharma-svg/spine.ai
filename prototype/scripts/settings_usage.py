#!/usr/bin/env python3
"""Where each Procol setting is really used — read-only `git grep` on origin/main of the two code repos.

  python3 scripts/settings_usage.py   → data/learned/settings-usage.json

For every key of data/learned/settings-catalog.json (master_configurations, read with SELECT only) it lists the
dashboard files (screens) and backend files (rules) that read it, with the line, so a later pass can say in plain
words what the setting changes and how a tester sees it. No model, nothing written to the repos.
"""
import json, os, re, subprocess, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
REPOS = {"screen": "/Users/animesh/Desktop/procol/procol-client-dashboard", "server": "/Users/animesh/Desktop/procol/procol-backend"}
PATHS = {"screen": ["src"], "server": ["app", "lib"]}
cat = json.load(open(os.path.join(ROOT, "data", "learned", "settings-catalog.json")))
keys = sorted({r["config_key"] for r in cat if r.get("config_key")})
def camel(key):
    a, *rest = key.split("_")
    return a + "".join(w[:1].upper() + w[1:] for w in rest)
def grep(repo, key):
    # the app copies settings into its store at sign-in and its screens read them in camelCase (lockVendorsAddition…)
    names = [key] + ([camel(key)] if repo == "screen" and "_" in key else [])
    args = ["git", "-C", REPOS[repo], "grep", "-n", "-I", "-w"]
    for n in names: args += ["-e", n]
    p = subprocess.run(args + ["origin/main", "--", *PATHS[repo]], capture_output=True, text=True)
    hits = []
    for l in p.stdout.splitlines():
        try: _, path, line, text = l.split(":", 3)
        except ValueError: continue
        if re.search(r"(spec|test|__tests__|\.test\.|stories)", path): continue
        hits.append({"file": path, "line": int(line), "text": text.strip()[:220]})
    return hits
# the app's selectors: state.user.<camelName> → the selector function screens import (one more hop)
SEL = subprocess.run(["git", "-C", REPOS["screen"], "show", "origin/main:src/redux/user/selectors.js"], capture_output=True, text=True).stdout.splitlines()
def selectors_of(name):
    out = []
    for i, l in enumerate(SEL):
        if re.search(rf"state\.user\.{re.escape(name)}\b", l):
            for back in range(i, max(-1, i - 4), -1):
                m = re.search(r"export const (\w+)\s*=", SEL[back])
                if m: out.append(m.group(1)); break
    return out
def via_selectors(key):
    names = selectors_of(camel(key)) if "_" in key else []
    if not names: return []
    args = ["git", "-C", REPOS["screen"], "grep", "-n", "-I", "-w"]
    for n in names: args += ["-e", n]
    p = subprocess.run(args + ["origin/main", "--", "src/views", "src/components"], capture_output=True, text=True)
    hits = []
    for l in p.stdout.splitlines():
        try: _, path, line, text = l.split(":", 3)
        except ValueError: continue
        hits.append({"file": path, "line": int(line), "text": text.strip()[:220]})
    return hits
out = {}
for i, k in enumerate(keys):
    s, b = grep("screen", k), grep("server", k)
    s = via_selectors(k) + s  # the screens that read it through a selector come first
    out[k] = {"screen": s[:25], "server": b[:25], "screenFiles": len({h["file"] for h in s}), "serverFiles": len({h["file"] for h in b})}
    if i % 100 == 0: print(f"{i}/{len(keys)}", flush=True)
json.dump(out, open(os.path.join(ROOT, "data", "learned", "settings-usage.json"), "w"), indent=1)
c = collections.Counter(("screen" if v["screenFiles"] else "") + ("+server" if v["serverFiles"] else "") or "unused" for v in out.values())
print(len(out), "keys;", dict(c))
