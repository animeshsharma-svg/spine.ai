#!/usr/bin/env python3
"""Drive a Home guide session from the terminal: one sentence (or a file) in, the plan and the questions out.

    python3 scripts/guide-try.py "In-Principle Approval on an RFQ"            start a session, print what it asks
    python3 scripts/guide-try.py @path/to/requirement.md                       the same from a document
    python3 scripts/guide-try.py --answer <session> 1 "o2"                     answer open question 1 with a choice
    python3 scripts/guide-try.py --answer <session> 1 "only test users"        …or in your own words
    python3 scripts/guide-try.py --show <session>

Options: --place <saved place id> (default PROCOL DEMO on UAT), --port <n> (default 4340).
"""
import json, sys, time, urllib.request

args = sys.argv[1:]
def opt(name, default):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
PORT = opt("--port", "4340"); PLACE = opt("--place", "env-uat-cpanel-ag-ri-in-198678")
BASE = f"http://localhost:{PORT}/api/session"

def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None, headers={"content-type": "application/json"}, method=method)
    return urllib.request.urlopen(req, timeout=1800)

def stream(path, body):
    t0 = time.time(); view = None
    with call("POST", path, body) as r:
        for raw in r:
            line = raw.decode("utf-8", "replace").strip()
            if not line.startswith("data:"): continue
            e = json.loads(line[5:]); ty = e.get("type")
            if ty in ("phase", "note"): print(f"[{int(time.time() - t0):3d}s]", ty, e.get("text"), flush=True)
            elif ty == "error": print(f"[{int(time.time() - t0):3d}s] ERROR", e.get("why"), flush=True)
            elif ty in ("done", "view"): view = e.get("view")
    return view

def show(v):
    w = v.get("where") or {}
    print("AT", v["at"], "| on", w.get("company"), "|", (v.get("what") or {}).get("title"), "| asked as:", (v.get("what") or {}).get("brief"))
    if v.get("what"): print(v["what"]["summary"])
    for m in (v.get("plan") or {}).get("modules", []):
        print(" MODULE", m["name"])
        for f in m["flows"]: print(f"   [{'x' if f['on'] else ' '}] {f['name']} | {f['who']} | {len(f['steps'])} steps")
    if v.get("plan"): print(" rules:", len(v["plan"]["rules"]), "| depth:", v["plan"]["depth"])
    for x in v.get("talk", []): print(" SAID:", x["q"], "→", x["a"], "|", x["did"])
    for n, q in enumerate(v.get("questions", []), 1):
        print(f" ASK {n} [{q['source']}] {q['text']}"); print("     why:", q["why"])
        for o in q["options"]: print("     ", "*" if o["value"] == q["suggested"] else " ", o["value"], "·", o["label"], "→", o["means"])

if args and args[0] == "--show":
    show(json.load(call("GET", f"/{args[1]}/guide")))
elif args and args[0] == "--answer":
    sid, n, said = args[1], int(args[2]), args[3]
    v = json.load(call("GET", f"/{sid}/guide")); q = v["questions"][n - 1]
    is_option = any(o["value"] == said for o in q["options"])
    print(json.load(call("POST", f"/{sid}/questions/answer", {"qid": q["qid"], "answer": said, "option": is_option})).get("question", {}).get("outcome"))
    v = json.load(call("GET", f"/{sid}/guide"))
    if not is_option and not any(x["source"] == "interview" for x in v["questions"]):
        more = json.load(call("POST", f"/{sid}/interview/more", {})); print("follow-up questions:", more.get("asked")); v = more.get("view") or v
    show(v)
else:
    text = args[0]
    sid = json.load(call("POST", "/start", {"name": "Untitled session"}))["id"]
    print("session", sid)
    stream(f"/{sid}/where", {"profileId": PLACE})
    v = stream(f"/{sid}/read", {"prd": {"text": open(text[1:]).read() if text.startswith("@") else text}})
    if v and v.get("plan"): show(v)
    else: print("no plan; at:", v and v.get("at"))
