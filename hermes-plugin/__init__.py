"""Living Plans plugin — one tool bridging Hermes to the local Living Plans server.

The server (lp_server.py) holds the plans in SQLite, reads this profile's sessions and calls
DeepSeek for the Challenger and session drafts. This plugin only talks HTTP to it.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

DEFAULT_URL = os.environ.get("LIVING_PLANS_URL", "http://127.0.0.1:8790").rstrip("/")
PUBLIC_URL = os.environ.get("LIVING_PLANS_PUBLIC_URL", "http://100.127.94.46:8790").rstrip("/")


def _call(method, path, body=None, timeout=30):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(DEFAULT_URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8", "replace") or "{}")
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode("utf-8", "replace") or "{}")
        except Exception:
            return {"ok": False, "error": "Living Plans server answered HTTP %s" % e.code}
    except Exception as e:
        return {"ok": False, "error": "Living Plans server unreachable at %s (%s). Is livingplans.service running?" % (DEFAULT_URL, e)}


def _plan_summary(p):
    decs = sum(len(b.get("decisions") or []) for b in p.get("branches") or [])
    open_f = sum(1 for f in p.get("findings") or [] if f.get("state") == "open")
    return {
        "id": p.get("id"), "title": p.get("title"), "goal": (p.get("intent") or {}).get("need", ""),
        "decisions": decs, "branches": max(0, len(p.get("branches") or []) - 1),
        "openFindings": open_f, "lastCheckedAt": p.get("lastCheckedAt"),
        "url": PUBLIC_URL + "/#/plan/" + str(p.get("id")),
    }


def living_plans(args, **kwargs):
    """Handle the single `living_plans` tool. Returns a JSON string, always."""
    try:
        if isinstance(args, str):
            args = json.loads(args or "{}")
        args = args or {}
        action = str(args.get("action") or "").strip().lower()
        pid = args.get("plan_id") or args.get("planId") or ""

        if action == "health":
            return json.dumps(_call("GET", "/api/health"))

        if action == "list":
            res = _call("GET", "/api/plans")
            plans = res.get("plans") if isinstance(res, dict) else None
            if plans is None:
                return json.dumps(res)
            return json.dumps({"plans": [_plan_summary(p) for p in plans], "publicUrl": PUBLIC_URL})

        if action == "get":
            if not pid:
                return json.dumps({"error": "plan_id is required for action=get"})
            res = _call("GET", "/api/plans")
            for p in (res.get("plans") or []):
                if p.get("id") == pid:
                    return json.dumps({"plan": p, "url": PUBLIC_URL + "/#/plan/" + pid})
            return json.dumps({"error": "plan not found: %s" % pid})

        if action == "save":
            plan = args.get("plan")
            if isinstance(plan, str):
                plan = json.loads(plan)
            if not isinstance(plan, dict) or not plan.get("id"):
                return json.dumps({"error": "plan (an object with an id) is required for action=save"})
            r = _call("POST", "/api/plans", {"plan": plan})
            return json.dumps({"ok": bool(r.get("ok")), "id": plan.get("id"), "url": PUBLIC_URL + "/#/plan/" + str(plan.get("id")), "error": r.get("error")})

        if action == "delete":
            if not pid:
                return json.dumps({"error": "plan_id is required for action=delete"})
            return json.dumps(_call("POST", "/api/plans/delete", {"id": pid}))

        if action == "recheck":
            ids = [pid] if pid else []
            if not ids:
                res = _call("GET", "/api/plans")
                ids = [p.get("id") for p in (res.get("plans") or []) if p.get("id")]
            if not ids:
                return json.dumps({"error": "no plans to recheck"})
            out = []
            for i in ids:
                r = _call("POST", "/api/plans/recheck", {"id": i, "model": args.get("model")}, timeout=120)
                if r.get("ok"):
                    out.append({
                        "planId": i, "title": (r.get("plan") or {}).get("title"),
                        "added": [{"id": f.get("id"), "target": f.get("targetType"), "targetId": f.get("targetId"),
                                   "optionIndex": f.get("optionIndex"), "short": f.get("short"), "text": f.get("text")}
                                  for f in (r.get("added") or [])],
                        "aiError": r.get("aiError"),
                        "url": PUBLIC_URL + "/#/plan/" + i,
                    })
                else:
                    out.append({"planId": i, "error": r.get("error")})
            return json.dumps({"results": out})

        if action == "sessions":
            r = _call("POST", "/api/sessions/list", {"query": args.get("query") or "", "limit": int(args.get("limit") or 40)})
            return json.dumps({"sessions": r.get("sessions") or [], "error": r.get("error")})

        if action == "scan":
            r = _call("POST", "/api/sessions/scan", {"refresh": bool(args.get("refresh")), "query": args.get("query") or ""}, timeout=330)
            return json.dumps({"topics": r.get("topics") or [], "scannedAt": r.get("scannedAt"), "sessionCount": r.get("sessionCount"), "cached": r.get("cached"), "error": r.get("error")})

        if action == "candidates":
            r = _call("POST", "/api/sessions/candidates", {"query": args.get("query") or "", "refresh": bool(args.get("refresh")), "model": args.get("model")}, timeout=90)
            return json.dumps({"clusters": r.get("clusters") or [], "error": r.get("error")})

        if action == "draft":
            ids = args.get("session_ids") or args.get("sessionIds") or []
            if isinstance(ids, str):
                ids = [s.strip() for s in ids.split(",") if s.strip()]
            if not ids:
                return json.dumps({"error": "session_ids is required for action=draft"})
            r = _call("POST", "/api/ai/draft", {
                "sessionIds": ids,
                "language": args.get("language") or "English",
                "length": args.get("length") or "short",
            }, timeout=240)
            p = r.get("plan")
            if not p:
                return json.dumps({"ok": False, "error": r.get("error") or "draft failed"})
            return json.dumps({
                "ok": True, "url": PUBLIC_URL + "/#/plan/" + str(p.get("id")),
                "plan": {
                    "id": p.get("id"), "title": p.get("title"), "goal": (p.get("intent") or {}).get("need"),
                    "limits": [l.get("text") for l in (p.get("intent") or {}).get("limits") or []],
                    "decisions": [d.get("title") for d in (p.get("branches") or [{}])[0].get("decisions") or []],
                    "branches": [{"name": b.get("name"), "status": b.get("status"), "reason": b.get("closedReason")}
                                 for b in (p.get("branches") or [])[1:]],
                },
            })

        if action == "url":
            return json.dumps({"url": PUBLIC_URL + ("/#/plan/" + pid if pid else ""), "app": PUBLIC_URL})

        return json.dumps({"error": "unknown action '%s'. Use one of: health, list, get, save, delete, recheck, sessions, scan, candidates, draft, url" % action})
    except Exception as e:  # never raise from a tool handler
        return json.dumps({"error": "living_plans failed: %s" % str(e)[:200]})


SCHEMA = {
    "name": "living_plans",
    "description": (
        "Living Plans — the owner's living decision plans (a goal, its limits, a tree of choices, rejected options and a Challenger). "
        "Use it to: list plans (action=list); read one plan (action=get); save an edited plan (action=save); delete (action=delete); "
        "run the DeepSeek Challenger on one plan or all (action=recheck); list the owner's Hermes sessions (action=sessions); "
        "deep-scan ALL sessions at high reasoning for topics worth a plan, across sessions (action=scan — first choice); quick clusters (action=candidates); draft a plan from one or several "
        "sessions (action=draft — merges them and saves a new plan); get the app/preview URL (action=url)."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["health", "list", "get", "save", "delete", "recheck", "sessions", "scan", "candidates", "draft", "url"],
                       "description": "What to do."},
            "plan_id": {"type": "string", "description": "Plan id for get / save / delete / recheck / url."},
            "plan": {"type": "object", "description": "Full plan object for action=save (keep the shape returned by get; edit fields and send it back unchanged otherwise)."},
            "session_ids": {"type": "array", "items": {"type": "string"}, "description": "Session ids for action=draft (from action=candidates or action=sessions). Several sessions are fine and normal."},
            "language": {"type": "string", "description": "Draft language: English or Français (default English)."},
            "length": {"type": "string", "enum": ["short", "detailed"], "description": "Draft length: short (3–5 decisions) or detailed (6–9)."},
            "query": {"type": "string", "description": "Optional filter for sessions / focus hint for candidates."},
            "refresh": {"type": "boolean", "description": "For candidates: ignore the cache and look again."},
            "limit": {"type": "integer", "description": "For sessions: max rows (default 40)."},
        },
        "required": ["action"],
        "additionalProperties": False,
    },
}


def register(ctx):
    ctx.register_tool(name="living_plans", toolset="living_plans", schema=SCHEMA, handler=living_plans)
