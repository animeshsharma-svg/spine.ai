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
def grep(repo, key):
    p = subprocess.run(["git", "-C", REPOS[repo], "grep", "-n", "-I", "-w", "-F", key, "origin/main", "--", *PATHS[repo]], capture_output=True, text=True)
    hits = []
    for l in p.stdout.splitlines():
        try: _, path, line, text = l.split(":", 3)
        except ValueError: continue
        if re.search(r"(spec|test|__tests__|\.test\.|stories)", path): continue
        hits.append({"file": path, "line": int(line), "text": text.strip()[:220]})
    return hits
out = {}
for i, k in enumerate(keys):
    s, b = grep("screen", k), grep("server", k)
    out[k] = {"screen": s[:25], "server": b[:25], "screenFiles": len({h["file"] for h in s}), "serverFiles": len({h["file"] for h in b})}
    if i % 100 == 0: print(f"{i}/{len(keys)}", flush=True)
json.dump(out, open(os.path.join(ROOT, "data", "learned", "settings-usage.json"), "w"), indent=1)
c = collections.Counter(("screen" if v["screenFiles"] else "") + ("+server" if v["serverFiles"] else "") or "unused" for v in out.values())
print(len(out), "keys;", dict(c))
