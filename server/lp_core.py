#!/usr/bin/env python3
"""Living Plans — core: store, Hermes sessions, DeepSeek Challenger and session drafting.

Stdlib only. Used by lp_server.py (HTTP) and importable directly by the Hermes plugin.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

PROFILE_DIR = Path(os.environ.get("LP_PROFILE_DIR", "/home/ubuntu/.hermes/profiles/projects"))
DATA_DIR = Path(os.environ.get("LP_DATA_DIR", str(PROFILE_DIR / "workspace" / "livingplans")))
DB_PATH = DATA_DIR / "plans.db"
STATE_DB = PROFILE_DIR / "state.db"
ENV_FILE = PROFILE_DIR / ".env"
DEEPSEEK_BASE = os.environ.get("LP_DEEPSEEK_BASE", "https://api.deepseek.com").rstrip("/")
DEFAULT_MODEL = os.environ.get("LP_MODEL", "deepseek-flash")
APP_VERSION = "3.0.0"

# ───────────────────────── time & ids ─────────────────────────

def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{datetime.now(timezone.utc).microsecond // 1000:03d}Z"


def today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def uid(prefix: str) -> str:
    return prefix + "-" + uuid.uuid4().hex[:10]


def _parse_iso(iso):
    if not iso:
        return None
    try:
        s = str(iso).replace("Z", "+00:00")
        d = datetime.fromisoformat(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d
    except Exception:
        return None


def _is_overdue(iso) -> bool:
    d = _parse_iso(iso)
    if not d:
        return False
    return d.date() < datetime.now().date()


def _days_since(iso) -> float:
    d = _parse_iso(iso)
    if not d:
        return 0
    return (datetime.now(timezone.utc) - d.astimezone(timezone.utc)).total_seconds() / 86400.0


def _fmt_date(iso) -> str:
    d = _parse_iso(iso)
    if not d:
        return ""
    return d.strftime("%-d %b") if d.year == datetime.now().year else d.strftime("%-d %b %Y")


def _rel(iso) -> str:
    d = _parse_iso(iso)
    if not d:
        return ""
    n = (d.date() - datetime.now().date()).days
    if n == 0:
        return "today"
    if n == -1:
        return "yesterday"
    if n == 1:
        return "tomorrow"
    if n < 0:
        a = -n
        if a < 14:
            return f"{a} days ago"
        if a < 60:
            return f"{round(a / 7)} weeks ago"
        return _fmt_date(iso)
    if n < 14:
        return f"in {n} days"
    if n < 60:
        return f"in {round(n / 7)} weeks"
    return "on " + _fmt_date(iso)


def clean(v, maxlen=None) -> str:
    s = re.sub(r"\s+", " ", "" if v is None else str(v)).strip()
    return s[:maxlen].strip() if maxlen else s


# ───────────────────────── DeepSeek key ─────────────────────────

def _env_value(name: str):
    if os.environ.get(name):
        return os.environ[name]
    try:
        for line in ENV_FILE.read_text(errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == name:
                v = v.strip().strip('"').strip("'")
                return v or None
    except Exception:
        pass
    return None


def has_key() -> bool:
    return bool(_env_value("DEEPSEEK_API_KEY"))


def _try_json(text):
    try:
        return json.loads(text)
    except Exception:
        pass
    try:
        return json.loads(text, strict=False)  # raw newlines / tabs inside strings
    except Exception:
        pass
    fixed = re.sub(r",\s*([}\]])", r"\1", text)  # trailing commas
    try:
        return json.loads(fixed, strict=False)
    except Exception:
        return None


def parse_json_loose(text):
    t = (text or "").strip()
    t = re.sub(r"^```(?:json)?\s*", "", t, flags=re.I)
    t = re.sub(r"```\s*$", "", t).strip()
    out = _try_json(t)
    if out is not None:
        return out
    i = t.find("{")
    if i >= 0:
        depth, in_str, esc, start = 0, False, False, -1
        for k in range(i, len(t)):
            ch = t[k]
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
            else:
                if ch == '"':
                    in_str = True
                elif ch == "{":
                    if depth == 0:
                        start = k
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth == 0 and start >= 0:
                        out = _try_json(t[start:k + 1])
                        if out is not None:
                            return out
                        start = -1
        j = t.rfind("}")
        if j > i:
            out = _try_json(t[i:j + 1])
            if out is not None:
                return out
    raise ValueError("The answer was not valid JSON.")


def deepseek(messages, json_mode=True, temperature=0.3, max_tokens=1500, timeout=90, model=None, thinking=False):
    key = _env_value("DEEPSEEK_API_KEY")
    if not key:
        raise RuntimeError("No DeepSeek key on the server.")

    def _post(b):
        req = urllib.request.Request(
            DEEPSEEK_BASE + "/chat/completions",
            data=json.dumps(b).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            msg = "DeepSeek error " + str(e.code)
            try:
                err = json.loads(e.read().decode("utf-8", "replace"))
                msg = (err.get("error") or {}).get("message") or msg
            except Exception:
                pass
            raise RuntimeError(msg[:160])
        except Exception as e:
            raise RuntimeError("Could not reach DeepSeek: " + str(e)[:120])

    body = {
        "model": model or DEFAULT_MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    if thinking:
        body["thinking"] = {"type": "enabled"}
        body["reasoning_effort"] = "high"
    else:
        body["thinking"] = {"type": "disabled"}
    data = _post(body)
    content = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
    if not json_mode:
        return content
    try:
        return parse_json_loose(content)
    except Exception:
        # Deep thinking occasionally returns malformed or cut JSON. One clean retry without it is reliable.
        b2 = dict(body)
        b2["thinking"] = {"type": "disabled"}
        b2.pop("reasoning_effort", None)
        data2 = _post(b2)
        content2 = ((data2.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        try:
            return parse_json_loose(content2)
        except Exception:
            raise ValueError("The answer was not valid JSON.")


def test_key() -> dict:
    try:
        deepseek([{"role": "user", "content": "Reply with the single word: ok"}],
                 json_mode=False, temperature=0, max_tokens=5, timeout=25, thinking=False)
        return {"ok": True, "msg": "DeepSeek answered."}
    except Exception as e:
        return {"ok": False, "msg": str(e)[:160]}


# ───────────────────────── store (SQLite) ─────────────────────────

def _db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH), timeout=10)
    con.execute("PRAGMA journal_mode=WAL")
    return con


def init_db():
    with _db() as con:
        con.execute("CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at REAL NOT NULL)")
        con.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at REAL NOT NULL)")


def list_plans():
    init_db()
    with _db() as con:
        rows = con.execute("SELECT data FROM plans ORDER BY updated_at DESC").fetchall()
    out = []
    for (data,) in rows:
        try:
            out.append(json.loads(data))
        except Exception:
            pass
    return out


def get_plan(pid):
    init_db()
    with _db() as con:
        row = con.execute("SELECT data FROM plans WHERE id=?", (pid,)).fetchone()
    return json.loads(row[0]) if row else None


def upsert_plan(plan) -> dict:
    if not isinstance(plan, dict) or not plan.get("id"):
        raise ValueError("plan must be an object with an id")
    init_db()
    with _db() as con:
        con.execute(
            "INSERT INTO plans (id, data, updated_at) VALUES (?,?,?) "
            "ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at",
            (plan["id"], json.dumps(plan, ensure_ascii=False), time.time()))
    return plan


def delete_plan(pid):
    init_db()
    with _db() as con:
        con.execute("DELETE FROM plans WHERE id=?", (pid,))
    return {"ok": True}


def kv_get(k):
    init_db()
    with _db() as con:
        row = con.execute("SELECT v, updated_at FROM kv WHERE k=?", (k,)).fetchone()
    return (json.loads(row[0]), row[1]) if row else (None, 0)


def kv_set(k, v):
    init_db()
    with _db() as con:
        con.execute(
            "INSERT INTO kv (k, v, updated_at) VALUES (?,?,?) "
            "ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated_at=excluded.updated_at",
            (k, json.dumps(v, ensure_ascii=False), time.time()))


# ───────────────────────── Hermes sessions (read-only) ─────────────────────────

_SKIP_SOURCES = ("subagent", "tool", "cron")


def _sessions_conn():
    return sqlite3.connect(f"file:{STATE_DB}?mode=ro", uri=True, timeout=5)


def _table_has(con, table):
    try:
        con.execute(f"SELECT 1 FROM {table} LIMIT 1")
        return True
    except Exception:
        return False


def list_sessions(query="", limit=60):
    """Recent decision-sized sessions from this profile's state.db (read-only)."""
    if not STATE_DB.exists():
        return []
    try:
        con = _sessions_conn()
    except Exception:
        return []
    try:
        if not _table_has(con, "sessions"):
            return []
        q = (query or "").strip().lower()
        rows = con.execute(
            "SELECT id, title, source, message_count, started_at, last_activity_at, project_id "
            "FROM sessions WHERE title IS NOT NULL AND TRIM(title)<>'' AND message_count>=2 "
            "AND COALESCE(hidden,0)=0 AND COALESCE(archived,0)=0 "
            "AND COALESCE(parent_session_id,'')='' "
            "ORDER BY COALESCE(last_activity_at, started_at) DESC LIMIT 160"
        ).fetchall()
        out = []
        for (sid, title, source, mcnt, started, last, proj) in rows:
            if source in _SKIP_SOURCES:
                continue
            if q and q not in (title or "").lower():
                continue
            try:
                snip = con.execute(
                    "SELECT content FROM messages WHERE session_id=? AND role='user' AND content<>'' "
                    "AND content IS NOT NULL ORDER BY id ASC LIMIT 1", (sid,)).fetchone()
            except Exception:
                snip = None
            snippet = clean(re.sub(r"[#*_>`]+", " ", snip[0]) if snip else "", 160)
            out.append({
                "id": sid, "title": title, "source": source or "",
                "messageCount": int(mcnt or 0),
                "startedAt": _epoch_iso(started), "lastActivityAt": _epoch_iso(last),
                "projectId": proj, "snippet": snippet,
            })
            if len(out) >= max(1, min(int(limit or 60), 200)):
                break
        return out
    except Exception:
        return []
    finally:
        con.close()


def _epoch_iso(v):
    try:
        return datetime.fromtimestamp(float(v), timezone.utc).isoformat().replace("+00:00", "Z")
    except Exception:
        return None


def read_session_text(sid, max_chars=45000):
    """USER/ASSISTANT transcript of one session, whitespace collapsed, bounded."""
    if not STATE_DB.exists():
        return None
    try:
        con = _sessions_conn()
    except Exception:
        return None
    try:
        row = con.execute("SELECT title, started_at FROM sessions WHERE id=?", (sid,)).fetchone()
        if not row:
            return None
        title, started = row
        msgs = con.execute(
            "SELECT role, content FROM messages WHERE session_id=? AND role IN ('user','assistant') "
            "AND content IS NOT NULL AND TRIM(content)<>'' ORDER BY id ASC", (sid,)).fetchall()
        parts = []
        used = 0
        for role, content in msgs:
            c = re.sub(r"\s+", " ", str(content)).strip()
            if not c:
                continue
            # skip assistant turns that are only tool chatter
            if len(c) < 2:
                continue
            c = c[:4000]
            label = "USER" if role == "user" else "ASSISTANT"
            piece = f"{label}: {c}"
            if used + len(piece) > max_chars:
                break
            parts.append(piece)
            used += len(piece) + 1
        if not parts:
            return None
        return {
            "id": sid, "title": title or "Untitled session",
            "date": (_parse_iso(_epoch_iso(started)).strftime("%Y-%m-%d") if started else ""),
            "text": "\n\n".join(parts), "messageCount": len(msgs),
        }
    except Exception:
        return None
    finally:
        con.close()


# ───────────────────────── prompts ─────────────────────────

CHALLENGER_SYSTEM = "\n".join([
    'You are the Challenger inside the "Living Plans" app.',
    'A plan has a GOAL, LIMITS, a MAIN PATH of decisions, and BRANCHES (some closed with a reason).',
    'Each decision also lists the options the owner rejected ("Instead of").',
    'Flag only things that could change a decision. Staying quiet is normal: return 0 findings when nothing could change a choice.',
    'Rules:',
    '- Return 0 to 2 findings. Never pad.',
    '- "target" must be a key from the plan: "intent", "dN" (a main decision), "dN.oM" (an option the owner rejected at that decision), "bN" (a branch) or "bN.M" (a decision on a branch), "bN.M.oK" (an option on a branch decision).',
    '- The most valuable finding names a rejected option that now looks like the better choice — point at that option and say plainly why, with what to check ("Reconsider X: ...").',
    '- "short" is the line shown on the decision card: max 60 characters, plain words, a sharp question or next check.',
    '- "text" is the full finding: max 220 characters, one sharp point with its reason.',
    '- Point at a broken assumption, a missing proof, a cheaper or newer alternative, drift from the goal or limits, or why a closed path may deserve reopening. A path marked [inferred by the drafter] was never explicitly dropped by the owner: it is the gentlest kind of reopening — say the owner never gave a reason.',
    '- Write to the owner in the second person ("you"). Never mention plan keys like d1, d3, b1 or d2.o1 inside "text" or "short".',
    '- If a finding depends on an outside fact (a price, a limit, a rule), phrase it as something to check, not as a fact.',
    '- Never give generic advice, praise, summaries or questions already answered in the plan.',
    '- Do not repeat existing open or resolved findings.',
    '- Use TODAY only when timing matters.',
    'Reply with JSON only: {"findings":[{"target":"...","short":"...","text":"..."}]}',
])


def _draft_system():
    return "\n".join([
        'You turn Hermes session transcripts into a "Living Plan": one goal plus a tree of the owner\'s choices.',
        'Write in English, in plain everyday words the owner will still recognise a month from now.',
        'THE OWNER IS THE POINT OF VIEW. Record what the OWNER wants, decides, rejects, assumes and leans toward — in their own terms. The assistant is only context: use its suggestions ONLY where the owner accepted them, answered them, or acted on them. Never put the assistant\'s own ideas, tool runs, file names, commands, code details, prompts or process notes into the plan unless the owner explicitly adopted them.',
        'Put yourself in the owner\'s place: opening this plan later, they should nod at every line — nothing in it should be something they do not understand or never said. Deduce the direction they are heading: where they lean, what they quietly ruled out, what they keep coming back to.',
        'A decision is a choice the owner made or a position they clearly took. Title it 2 to 7 words, concrete, starting with a verb when it is an action — e.g. "Use WhatsApp, not Telegram".',
        'Context that is not a decision (facts learned, prices, steps the assistant did alone, tool tips) belongs in the "detail" of the decision it informed — or is left out.',
        'ONE FLAT LIST OF DECISIONS. Do NOT choose a "main path" yourself: list every choice the owner made in time order, and give each one "after" — 0 when it does not depend on an earlier choice (the normal case: most choices are independent and run in parallel), or the 1-based number of the earlier decision in your list that it truly depends on.',
        'A real dependency means the later choice could not have been made, or makes no sense, without the earlier CHOICE — not merely without the product existing. Two features, fixes, or aspects of the same product are SIBLINGS (both "after": 0, or both forked at the step where that work started), NEVER a chain: "Save progress locally", "Add a searchable index" and "Add an issue-reporting link" are parallel, not a sequence. Merely being later in time, on the same topic, or part of the same project is NOT a dependency: write 0. If you cannot state the dependency in one short clause, write 0. Self-check: could this decision have been made even if the earlier decision had gone the other way? If yes → write 0. Typically 85% or more of decisions have "after": 0; chains of 2 are fine; a chain of 3+ needs a real reason.',
        'READ FOR WHAT WAS NEVER SAID — abandoned routes. Before writing the JSON, scan the transcript for an option the owner looked into or asked about (a host, a tool, a supplier, a price, a route) that then disappears without any stated reason while the owner moves on with something else. Ask: did they leave a question hanging and never return to it? Did work continue on a different route? Add such a route as a branch with status "closed", "inferred": true, the observed drop as closedReason (date it when you can), and 1 to 2 decisions describing the route.',
        'Worked example: the owner asks "Cloudflare or GitHub Pages? What does Cloudflare Pages cost?", then says "OK, let me put it on GitHub Pages today" and never mentions Cloudflare again. Then branches must include: {"name": "Host on Cloudflare Pages", "forkAfter": 0, "status": "closed", "inferred": true, "closedReason": "Asked about Cloudflare Pages on 10 Nov, then chose GitHub Pages the same day and never came back to it. No reason was given.", "decisions": [{"title": "Host on Cloudflare Pages", "why": "Asked what Cloudflare Pages would cost"}]}. Never mark an owner-stated reason as inferred, and never invent a drop.',
        'You may receive SEVERAL sessions about the same goal. Merge them: later sessions can add decisions, correct earlier ones, or close a route. Cover every real choice the owner made; there is NO cap on the count — 3, 12 or 20 are all fine. Do not pad with trivia and do not merge two distinct choices.',
        'Shape of the JSON:',
        '- "title": plan name, max 6 words, as the owner would say it.',
        '- "goal": one sentence from the owner\'s point of view — the outcome they want. Max 160 characters.',
        '- "limits": 0 to 5 hard limits the owner stated or clearly showed (budget, time, things they refuse to do). Max 90 characters each. Never turn a decision into a limit.',
        '- "decisions": every choice the owner made, in time order. Each:',
        '    "title": 2 to 7 words, max 60 characters.',
        '    "why": ONE plain sentence in the owner\'s terms, max 90 characters, ideally a single line.',
        '    "detail": optional 1 or 2 sentences, max 320 characters.',
        '    "assumptions": 0 to 4 short things the choice rests on, max 90 characters each.',
        '    "notChosen": 0 to 4 options that were on the table and rejected, especially good ones the owner seriously weighed: {"text": max 50 chars, "why": max 80 chars}.',
        '    "after": 0 (independent — the usual case) or the 1-based number of the earlier decision it truly depends on.',
        '- "branches": 0 to 6 ALTERNATIVE routes the owner tried or seriously weighed and DROPPED (not independent decisions — those are in "decisions"). Each:',
        '    "name": max 40 characters, the owner\'s words for the route.',
        '    "forkAfter": the 1-based number of the decision in "decisions" where the route splits off.',
        '    "status": "closed" (include "closedReason", max 170 characters: the owner\'s reason in their own words; OR — only for an abandoned route you deduced yourself — a plain observation of what happened and when, e.g. "Asked about X on 14 Nov, then dropped it; work moved to Y. No reason was given.").',
        '    "inferred": true ONLY when you deduced the drop yourself and the owner never stated a reason; false (or omit) when the owner said why.',
        '    "decisions": 1 to 3 decisions of the dropped route, same shape as above without "after".',
        'READ BETWEEN THE LINES — ABANDONED ROUTES. Owners rarely say "I gave up on X". Look for a thread the owner asked about, tried or leaned toward and then never came back to: they asked which framework, price, supplier or route, then the work continued on something else; an option stops appearing; a question stays unanswered while another route is pursued. When the sessions show that clearly, add it as a closed branch with "inferred": true, the observed drop (with the date if you have it) as the closedReason, and the route\'s decision(s) in "decisions". If the owner DID state a reason, "inferred" must be false. Never invent a drop — only when the sessions visibly show it.',
        'Leave "branches" empty when the owner dropped no route.',
        'If the sessions hold no clear choice, still return the best goal and at least one decision the owner actually took.',
        'Reply with JSON only.',
    ])


CANDIDATES_SYSTEM = "\n".join([
    'You read a list of Hermes sessions (id :: title :: date :: messages :: first user line) and find groups of sessions that together talk about a plan — a goal where the owner weighed choices (which product, which tech, which route, which provider, which house...).',
    'Rules:',
    '- Return 0 to 5 clusters. An empty list is fine: most sessions are not about choices.',
    '- A cluster is usually 2 or more sessions about the same goal; one strong session is allowed.',
    '- Only include sessions where choices were discussed or made. Skip pure Q&A, errands, debugging-only runs, status checks.',
    '- Each cluster: {"title": plan name max 6 words, "why": max 110 characters saying which choices were weighed, "sessions": ["exact id", ...], "confidence": "high"|"medium"|"low"}.',
    '- Use only ids from the list. Never invent an id.',
    'Reply with JSON only: {"clusters":[...]}',
])


def plan_for_ai(p, focus=None):
    """Compact plan text + key map (decisions dN, options dN.oM, branches bN, branch decisions bN.M)."""
    if focus:
        return _focused_plan_text(p, focus)
    lines = []
    keymap = {}
    lines.append("GOAL: " + (p.get("intent", {}).get("need") or ""))
    limits = p.get("intent", {}).get("limits") or []
    lines.append("LIMITS: " + (" · ".join(l.get("text", "") for l in limits) if limits else "none written"))
    branches = p.get("branches") or []
    main = next((b for b in branches if not b.get("forkDecisionId")), branches[0] if branches else None)
    valid_branches = [b for b in branches if b.get("forkDecisionId")]

    def dec_key_map(prefix, d):
        km = {prefix: {"type": "decision", "id": d["id"]}}
        for oi, _nc in enumerate(d.get("notChosen") or []):
            km[f"{prefix}.o{oi + 1}"] = {"type": "option", "id": d["id"], "optionIndex": oi}
        return km

    def dec_lines(prefix, d, indent):
        out = []
        out.append(f"{indent}[{prefix}] {d.get('title', '')} — Why: {d.get('why') or '-'}")
        if d.get("detail"):
            out.append(indent + "    Detail: " + d["detail"])
        ass = d.get("assumptions") or []
        if ass:
            bits = []
            for a in ass:
                bit = a.get("text", "")
                if a.get("recheckBy"):
                    bit += " (check by " + _fmt_date(a["recheckBy"]) + (", last checked " + _fmt_date(a["checkedAt"]) if a.get("checkedAt") else "") + ")"
                bits.append(bit)
            out.append(indent + "    Assumes: " + "; ".join(bits))
        ncs = d.get("notChosen") or []
        if ncs:
            bits = []
            for oi, n in enumerate(ncs):
                bits.append(f"[{prefix}.o{oi + 1}] {n.get('text', '')}" + (f" ({n.get('why')})" if n.get("why") else ""))
            out.append(indent + "    Instead of: " + "; ".join(bits))
        return out

    if main:
        lines.append("")
        lines.append("MAIN PATH:")
        for i, d in enumerate(main.get("decisions") or []):
            keymap.update(dec_key_map("d" + str(i + 1), d))
            lines.extend(dec_lines("d" + str(i + 1), d, ""))

    for bi, b in enumerate(valid_branches):
        bk = "b" + str(bi + 1)
        keymap[bk] = {"type": "branch", "id": b["id"]}
        if b.get("forkDecisionId") == "@goal":
            fork_key = "the goal"
        else:
            fork = find_decision(p, b.get("forkDecisionId"))
            fork_key = "d1"
            if fork:
                mi = next((i for i, x in enumerate((main or {}).get("decisions") or []) if x["id"] == fork["dec"]["id"]), 0)
                fork_key = "d" + str(mi + 1)
        lines.append("")
        head = f'BRANCH [{bk}] "{b.get("name", "")}" — forks after {fork_key}, status: {b.get("status")}'
        if b.get("status") == "closed":
            head += ". Closed because: " + (b.get("closedReason") or "-")
            if b.get("closedAt"):
                head += " (closed " + _fmt_date(b["closedAt"]) + ")"
            if b.get("inferred"):
                head += " [inferred by the drafter — the owner never stated this reason]"
        lines.append(head)
        for i, d in enumerate(b.get("decisions") or []):
            k = f"{bk}.{i + 1}"
            keymap.update(dec_key_map(k, d))
            lines.extend(dec_lines(k, d, "  "))

    def fkey(f):
        t = f.get("targetType")
        if t == "intent":
            return "intent"
        if t == "branch":
            for bi, b in enumerate(valid_branches):
                if b["id"] == f.get("targetId"):
                    return "b" + str(bi + 1)
            return ""
        if t == "decision":
            for i, d in enumerate((main or {}).get("decisions") or []):
                if d["id"] == f.get("targetId"):
                    return "d" + str(i + 1)
            for bi, b in enumerate(valid_branches):
                for j, d in enumerate(b.get("decisions") or []):
                    if d["id"] == f.get("targetId"):
                        return f"b{bi + 1}.{j + 1}"
            return ""
        if t == "option":
            base = fkey({"targetType": "decision", "targetId": f.get("targetId")})
            if base:
                return f"{base}.o{int(f.get('optionIndex', 0)) + 1}"
        return ""

    open_f = [f for f in p.get("findings", []) if f.get("state") == "open"]
    res_f = [f for f in p.get("findings", []) if f.get("state") == "resolved"]
    lines.append("")
    lines.append("EXISTING OPEN FINDINGS (do not repeat): " + (" | ".join(f"[{fkey(f)}] {f.get('text', '')}" for f in open_f) if open_f else "none"))
    lines.append("EXISTING RESOLVED FINDINGS (do not repeat): " + (" | ".join(f.get("text", "") + (" (resolved: " + f["resolution"] + ")" if f.get("resolution") else "") for f in res_f) if res_f else "none"))
    keymap["intent"] = {"type": "intent", "id": p["id"]}
    lines.append("")
    lines.append("TODAY: " + today_iso())
    return {"text": "\n".join(lines), "keymap": keymap}


def _focused_plan_text(p, focus):
    """Plan text restricted to one focus (intent | decision | branch) for a scoped Challenger check."""
    intent = p.get("intent", {})
    lines = ["GOAL: " + (intent.get("need") or ""),
             "LIMITS: " + (" · ".join(l.get("text", "") for l in (intent.get("limits") or [])) or "none written")]
    branches = p.get("branches") or []
    main = next((b for b in branches if not b.get("forkDecisionId")), None)
    vbranches = [b for b in branches if b.get("forkDecisionId")]
    km = {}

    def dec_lines(prefix, d, indent):
        km[prefix] = {"type": "decision", "id": d["id"]}
        out = [f"{indent}[{prefix}] {d.get('title', '')} — Why: {d.get('why') or '-'}"]
        if d.get("detail"):
            out.append(indent + "    Detail: " + d["detail"])
        if d.get("assumptions"):
            out.append(indent + "    Assumes: " + "; ".join(a.get("text", "") for a in d["assumptions"]))
        ncs = d.get("notChosen") or []
        if ncs:
            bits = []
            for oi, n in enumerate(ncs):
                k = f"{prefix}.o{oi + 1}"
                km[k] = {"type": "option", "id": d["id"], "optionIndex": oi}
                bits.append(f"[{k}] {n.get('text', '')}" + (f" ({n.get('why')})" if n.get("why") else ""))
            out.append(indent + "    Instead of: " + "; ".join(bits))
        return out

    ft = (focus or {}).get("type")
    body = []
    if ft == "intent":
        km["intent"] = {"type": "intent", "id": p["id"]}
        focus_line = ('FOCUS — challenge ONLY the goal and its limits. Every finding must target "intent". '
                      'Do not comment on any decision or path.')
    elif ft == "decision":
        fd = find_decision(p, focus.get("id"))
        if not fd:
            raise ValueError("Unknown decision.")
        key = None
        if fd["br"].get("forkDecisionId") is None:
            mi = next(i for i, d in enumerate((main or {}).get("decisions") or []) if d["id"] == fd["dec"]["id"])
            key = "d" + str(mi + 1)
        else:
            bi = next((i for i, b in enumerate(vbranches) if b["id"] == fd["br"]["id"]), -1)
            if bi >= 0:
                j = next(i for i, d in enumerate(fd["br"]["decisions"]) if d["id"] == fd["dec"]["id"])
                key = f"b{bi + 1}.{j + 1}"
        if not key:
            raise ValueError("Unknown decision.")
        body = ["THE DECISION:"] + dec_lines(key, fd["dec"], "")
        focus_line = ('FOCUS — challenge ONLY this decision and the options it rejected. Every finding must target one of: '
                      + ", ".join('"' + k + '"' for k in km) + ". Do not comment on anything else.")
    elif ft == "branch":
        bi = next((i for i, b in enumerate(vbranches) if b["id"] == focus.get("id")), -1)
        if bi < 0:
            raise ValueError("Unknown path.")
        b = vbranches[bi]
        bk = "b" + str(bi + 1)
        km[bk] = {"type": "branch", "id": b["id"]}
        body.append(f'PATH [{bk}] "{b.get("name", "")}" — status: {b.get("status")}'
                    + ('. Closed because: ' + (b.get("closedReason") or "-") + (' [inferred by the drafter — not stated by the owner]' if b.get("inferred") else "") if b.get("status") == "closed" else ""))
        for i, d in enumerate(b.get("decisions") or []):
            body.extend(dec_lines(f"{bk}.{i + 1}", d, "  "))
        focus_line = ('FOCUS — challenge ONLY this parallel path and its decisions. Every finding must target one of: '
                      + ", ".join('"' + k + '"' for k in km) + ". Do not comment on anything else.")
    else:
        raise ValueError("Unknown focus.")
    allowed_ids = {v["id"] for v in km.values() if v["type"] in ("decision", "option", "branch")}

    def in_focus(f):
        if ft == "intent":
            return f.get("targetType") == "intent"
        if f.get("targetType") == "intent":
            return False
        return f.get("targetId") in allowed_ids

    open_f = [f for f in p.get("findings", []) if f.get("state") == "open" and in_focus(f)]
    res_f = [f for f in p.get("findings", []) if f.get("state") == "resolved" and in_focus(f)]
    lines += ["", focus_line, ""] + body
    lines.append("")
    lines.append("EXISTING OPEN FINDINGS ON THIS (do not repeat): " + (" | ".join(f.get("text", "") for f in open_f) if open_f else "none"))
    lines.append("EXISTING RESOLVED FINDINGS ON THIS (do not repeat): " + (" | ".join(f.get("text", "") for f in res_f) if res_f else "none"))
    lines.append("")
    lines.append("TODAY: " + today_iso())
    return {"text": "\n".join(lines), "keymap": km}


def _finding_in_focus(p, f, focus):
    if not focus:
        return True
    ft = focus.get("type")
    if ft == "intent":
        return f.get("targetType") == "intent"
    if ft == "decision":
        return f.get("targetId") == focus.get("id") and f.get("targetType") in ("decision", "option")
    if ft == "branch":
        if f.get("targetType") == "branch" and f.get("targetId") == focus.get("id"):
            return True
        if f.get("targetType") in ("decision", "option"):
            fd = find_decision(p, f.get("targetId") or "")
            return bool(fd and fd["br"].get("id") == focus.get("id"))
        return False
    return True


# ───────────────────────── findings ─────────────────────────

def _norm_text(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9à-ÿ ]+", "", str(s or "").lower())).strip()


def find_decision(p, did):
    for b in p.get("branches", []):
        for i, d in enumerate(b.get("decisions") or []):
            if d["id"] == did:
                return {"dec": d, "br": b, "idx": i}
    return None


def local_findings(p):
    out = []
    seen = {f.get("ruleKey") for f in p.get("findings", []) if f.get("ruleKey")}
    for b in p.get("branches", []):
        for d in b.get("decisions") or []:
            for a in d.get("assumptions") or []:
                if not a.get("recheckBy") or not _is_overdue(a["recheckBy"]):
                    continue
                checked = _parse_iso(a.get("checkedAt"))
                due = _parse_iso(a["recheckBy"])
                if checked and due and checked >= due:
                    continue
                rk = "assumption:" + a.get("id", "")
                if rk in seen:
                    continue
                out.append({
                    "targetType": "decision", "targetId": d["id"], "ruleKey": rk,
                    "short": "A check is due.",
                    "text": f'The check on “{a.get("text", "")}” is due {_rel(a["recheckBy"])}. Is it still true?',
                })
    intent = p.get("intent", {})
    if intent.get("recheckBy") and _is_overdue(intent["recheckBy"]):
        rk = "intent:" + p.get("id", "")
        if rk not in seen:
            out.append({
                "targetType": "intent", "targetId": p.get("id"), "ruleKey": rk,
                "short": "Is this still the goal?",
                "text": f'The goal was due for a recheck {_rel(intent["recheckBy"])}. Is it still the goal?',
            })
    for b in p.get("branches", []):
        if b.get("forkDecisionId") and b.get("status") == "closed" and b.get("closedAt") and _days_since(b["closedAt"]) > 60:
            rk = "closed:" + b["id"]
            if rk in seen:
                continue
            out.append({
                "targetType": "branch", "targetId": b["id"], "ruleKey": rk,
                "short": "Is the reason still true?",
                "text": f'“{b.get("name", "")}” has been closed for {round(_days_since(b["closedAt"]) / 7)} weeks. Conditions may have changed — is the reason still true?',
            })
    return out


def normalize_ai_findings(p, out, keymap):
    arr = (out or {}).get("findings") if isinstance(out, dict) else None
    arr = arr if isinstance(arr, list) else []
    existing = [_norm_text(f.get("text")) for f in p.get("findings", [])]
    res = []
    for item in arr[:6]:
        if len(res) >= 2:
            break
        if not isinstance(item, dict):
            continue
        key = str(item.get("target") or "").strip()
        t = keymap.get(key)
        if not t:
            continue
        text = clean(item.get("text"), 240)
        if len(text) < 15:
            continue
        short = clean(item.get("short") or text, 64)
        n = _norm_text(text)
        if any(e and (e == n or e[:50] == n[:50] or e in n or n in e) for e in existing):
            continue
        if any(_norm_text(r["text"]) == n for r in res):
            continue
        f = {"targetType": t["type"], "targetId": t["id"], "short": short, "text": text}
        if t["type"] == "option":
            f["optionIndex"] = int(t.get("optionIndex", 0))
        res.append(f)
    return res


def _add_finding(p, f, source):
    nf = {
        "id": uid("f"), "targetType": f["targetType"],
        "targetId": p["id"] if f["targetType"] == "intent" else f["targetId"],
        "short": clean(f.get("short") or f.get("text", ""), 64),
        "text": clean(f.get("text", ""), 260),
        "raisedAt": now_iso(), "state": "open", "by": "Challenger",
        "source": source or "rule",
    }
    if f.get("ruleKey"):
        nf["ruleKey"] = f["ruleKey"]
    if f["targetType"] == "option":
        nf["optionIndex"] = int(f.get("optionIndex", 0))
    p.setdefault("findings", []).append(nf)
    return nf


def recheck_plan(pid, model=None, focus=None):
    """Run local rules + DeepSeek Challenger on a stored plan (optionally scoped to one decision/branch/intent).
    Returns (plan, added, ai_error)."""
    p = get_plan(pid)
    if not p:
        raise KeyError("plan not found")
    if focus and focus.get("type") not in ("intent", "decision", "branch"):
        raise ValueError("Unknown focus type.")
    added = []
    for f in local_findings(p):
        if focus and not _finding_in_focus(p, f, focus):
            continue
        added.append(_add_finding(p, f, "rule"))
    ai_error = None
    if has_key():
        try:
            pt = plan_for_ai(p, focus)
            usr = ("Here is the plan:\n\n" + pt["text"]
                   + ("\n\nFOCUS: this check is limited to the focus above. Every finding must target a key inside it." if focus else "")
                   + "\n\nReturn JSON: {\"findings\":[{\"target\":\"<key from the plan>\",\"short\":\"...\",\"text\":\"...\"}]}. 0 to 2 findings.")
            out = deepseek([
                {"role": "system", "content": CHALLENGER_SYSTEM},
                {"role": "user", "content": usr},
            ], json_mode=True, temperature=0.4, max_tokens=900, timeout=60, model=model)
            for f in normalize_ai_findings(p, out, pt["keymap"]):
                if focus and not _finding_in_focus(p, f, focus):
                    continue
                added.append(_add_finding(p, f, "ai"))
        except Exception as e:
            ai_error = str(e)[:160]
    p["lastCheckedAt"] = now_iso()
    if added:
        p["updatedAt"] = now_iso()
    upsert_plan(p)
    return p, added, ai_error


# ───────────────────────── session → plan ─────────────────────────

def _trim(text, max_chars):
    if len(text) <= max_chars:
        return text
    head = int(max_chars * 0.18)
    tail = max_chars - head
    return text[:head] + "\n\n[... middle of the session left out because it was very long ...]\n\n" + text[-tail:]


def _mk_decision(raw, date=None):
    if not isinstance(raw, dict):
        return None
    title = clean(raw.get("title"), 70)
    if not title:
        return None
    ass = []
    for x in (raw.get("assumptions") or [])[:4]:
        t = clean(x if isinstance(x, str) else (x or {}).get("text"), 120)
        if t:
            ass.append({"id": uid("a"), "text": t, "checkedAt": None, "recheckBy": None})
    nc = []
    for x in (raw.get("notChosen") or [])[:4]:
        if isinstance(x, str):
            nc.append({"text": clean(x, 60), "why": ""})
        elif isinstance(x, dict):
            nc.append({"text": clean(x.get("text"), 60), "why": clean(x.get("why"), 90)})
    nc = [n for n in nc if n["text"]]
    return {
        "id": uid("d"), "title": title, "date": date or now_iso(),
        "why": clean(raw.get("why"), 180), "detail": clean(raw.get("detail"), 500),
        "assumptions": ass, "notChosen": nc,
    }


def build_plan_from_ai(o, date=None):
    o = o if isinstance(o, dict) else {}
    date_iso = date or now_iso()
    raw_list = [x for x in (o.get("decisions") or []) if isinstance(x, dict)][:24]
    items, pos_to_item = [], {}
    for pos, raw in enumerate(raw_list, start=1):
        d = _mk_decision(raw, date_iso)
        if not d:
            continue
        try:
            aft = raw.get("after") if raw.get("after") is not None else (raw.get("dependsOn") or 0)
            aft = int(aft or 0)
        except Exception:
            aft = 0
        pos_to_item[pos] = len(items)
        items.append({"d": d, "aft": aft, "pos": pos})
    if not items:
        raise ValueError("The sessions did not contain a clear plan.")
    n = len(items)
    parent = [-1] * n
    for i, it in enumerate(items):
        if it["aft"] > 0 and it["aft"] != it["pos"]:
            j = pos_to_item.get(it["aft"])
            if j is not None and j < i:
                parent[i] = j
    children = [[] for _ in range(n)]
    for i in range(n):
        if parent[i] >= 0:
            children[parent[i]].append(i)
    depth = [1] * n
    for i in range(n - 1, -1, -1):
        if children[i]:
            depth[i] = 1 + max(depth[c] for c in children[i])
    roots = sorted([i for i in range(n) if parent[i] == -1], key=lambda i: (-depth[i], i))
    main_idx, cur = [], roots[0]
    while cur is not None:
        main_idx.append(cur)
        kids = sorted(children[cur], key=lambda c: (-depth[c], c))
        cur = kids[0] if kids else None
    main_pos = {i: k for k, i in enumerate(main_idx)}
    main_decs = [items[i]["d"] for i in main_idx]

    groups = {}
    for i in range(n):
        if i in main_pos:
            continue
        c, seen = i, set()
        while parent[c] != -1 and parent[c] not in main_pos and c not in seen:
            seen.add(c)
            c = parent[c]
        groups.setdefault(c, []).append(i)
    branch_list = []
    for key in sorted(groups.keys(), key=lambda k: min(groups[k])):
        idxs = sorted(groups[key])
        p = parent[key]
        fork_id = main_decs[main_pos[p]]["id"] if (p != -1 and p in main_pos) else "@goal"
        decs = [items[i]["d"] for i in idxs]
        branch_list.append({
            "id": uid("b"), "name": clean(decs[0].get("title"), 44) or "Another path",
            "forkDecisionId": fork_id, "status": "active",
            "closedReason": None, "closedAt": None, "reopenedAt": None,
            "forkedFromOption": None, "inferred": False, "decisions": decs,
        })
    for raw in (o.get("branches") or [])[:8]:
        if not isinstance(raw, dict):
            continue
        decs = [d for d in (_mk_decision(x, date_iso) for x in (raw.get("decisions") or [])[:4]) if d]
        if not decs:
            continue
        reason = clean(raw.get("closedReason"), 180)
        closed = raw.get("status") == "closed" and bool(reason)
        try:
            fa = int(raw.get("forkAfter") or 0)
        except Exception:
            fa = 0
        j = pos_to_item.get(fa)
        fork_id = main_decs[main_pos[j]]["id"] if (j is not None and j in main_pos) else "@goal"
        branch_list.append({
            "id": uid("b"), "name": clean(raw.get("name"), 48) or clean(decs[0].get("title"), 40) or "Another path",
            "forkDecisionId": fork_id, "status": "closed" if closed else "active",
            "closedReason": reason if closed else None,
            "closedAt": date_iso if closed else None, "reopenedAt": None,
            "forkedFromOption": None, "inferred": bool(closed and raw.get("inferred")), "decisions": decs,
        })
    branch_list = branch_list[:14]
    limits = []
    for x in (o.get("limits") or [])[:5]:
        t = clean(x if isinstance(x, str) else (x or {}).get("text"), 120)
        if t:
            limits.append({"id": uid("l"), "text": t})
    main_branch = {"id": "main", "name": "Main path", "forkDecisionId": None, "status": "active",
                   "closedReason": None, "closedAt": None, "reopenedAt": None, "decisions": main_decs}
    return {
        "id": uid("p"), "title": clean(o.get("title"), 70) or "Plan from sessions",
        "intent": {"need": clean(o.get("goal"), 320) or "Not written yet — edit the goal.",
                   "limits": limits, "createdAt": date_iso, "updatedAt": date_iso, "recheckBy": None},
        "createdAt": date_iso, "updatedAt": date_iso, "lastCheckedAt": None,
        "branches": [main_branch] + branch_list,
        "findings": [],
    }


def draft_from_text(text, language="English", length="short", title_hint=None):
    text = (text or "").strip()
    if len(text) < 40:
        raise ValueError("Paste a session or add a file first.")
    usr = ((f"Plan title hint: {title_hint}\n" if title_hint else "")
           + "Extract the Living Plan from these session(s):\n<<<SESSION\n" + _trim(text, 150000) + "\nSESSION>>>")
    out = deepseek([
        {"role": "system", "content": _draft_system()},
        {"role": "user", "content": usr},
    ], json_mode=True, temperature=0.4, max_tokens=6000, timeout=180)
    plan = build_plan_from_ai(out)
    upsert_plan(plan)
    return plan


def draft_from_sessions(session_ids, language="English", length="short"):
    ids = [str(x) for x in (session_ids or []) if x][:8]
    if not ids:
        raise ValueError("Pick at least one session.")
    blocks = []
    total = 0
    used = 0
    latest = None
    for sid in ids:
        s = read_session_text(sid)
        if not s:
            continue
        try:
            dt = _parse_iso(s.get("date") or "")
            if latest is None or dt > latest:
                latest = dt
        except Exception:
            pass
        budget = min(26000, max(8000, 62000 // max(1, len(ids))))
        block = f"=== SESSION {used + 1} | {s['title']} | {s['date']} ===\n{s['text']}"
        block = _trim(block, budget)
        if total + len(block) > 66000:
            break
        blocks.append(block)
        total += len(block)
        used += 1
    if not blocks:
        raise ValueError("Those sessions could not be read.")
    usr = (f"Sessions: {used}.\n"
           "Extract ONE Living Plan from these sessions — merge them, merge repeated decisions.\n\n"
           + "\n\n".join(blocks))
    out = deepseek([
        {"role": "system", "content": _draft_system()},
        {"role": "user", "content": usr},
    ], json_mode=True, temperature=0.4, max_tokens=6000, timeout=180)
    plan = build_plan_from_ai(out, date=(latest.isoformat() if latest else None))
    upsert_plan(plan)
    return plan


def _sessions_fingerprint():
    s = list_sessions(limit=160)
    latest = max([x.get("lastActivityAt") or "" for x in s] or [""])
    return f"{len(s)}|{latest}", s


def candidates(query="", refresh=False):
    """LLM triage: which recent sessions, grouped, describe a plan worth keeping."""
    fp, sessions = _sessions_fingerprint()
    cache_key = "cand|" + fp
    if not refresh and not query:
        cached, ts = kv_get(cache_key)
        if cached and (time.time() - ts) < 900:
            return cached
    if not has_key() or not sessions:
        return {"clusters": []}
    pick = sessions[:70]
    lines = [f"- {s['id']} :: {s['title'][:90]} :: {(s.get('lastActivityAt') or '')[:10]} :: {s['messageCount']} msgs :: {s['source']} :: {(s.get('snippet') or '')[:140]}" for s in pick]
    usr = ("Sessions list:\n" + "\n".join(lines)
           + ("\n\nFocus on this request from the owner: " + query if query else "")
           + "\n\nReturn JSON: {\"clusters\":[{\"title\":\"...\",\"why\":\"...\",\"sessions\":[\"<id>\",...],\"confidence\":\"high|medium|low\"}]}")
    try:
        out = deepseek([
            {"role": "system", "content": CANDIDATES_SYSTEM},
            {"role": "user", "content": usr},
        ], json_mode=True, temperature=0.2, max_tokens=900, timeout=60)
    except Exception as e:
        return {"clusters": [], "error": str(e)[:160]}
    valid = {s["id"]: s for s in sessions}
    clusters = []
    for c in (out.get("clusters") or [])[:5]:
        if not isinstance(c, dict):
            continue
        ids = [x for x in (c.get("sessions") or []) if x in valid][:8]
        if not ids:
            continue
        conf = c.get("confidence") if c.get("confidence") in ("high", "medium", "low") else "medium"
        clusters.append({
            "title": clean(c.get("title"), 70) or "A plan",
            "why": clean(c.get("why"), 120),
            "sessions": ids,
            "confidence": conf,
            "messageCount": sum(int(valid[i].get("messageCount") or 0) for i in ids),
            "sessionTitles": [valid[i]["title"] for i in ids][:6],
        })
    res = {"clusters": clusters}
    if not query:
        kv_set(cache_key, res)
    return res



# ───────────────────────── deep scan: topics worth a living plan ─────────────────────────

SCAN_SYSTEM = "\n".join([
    'You are scanning the owner\'s ENTIRE Hermes session history to find topics that deserve a Living Plan.',
    'A Living Plan fits a topic where the owner set a goal or weighed real choices (which product, which tech, which route, which provider, which house...).',
    'Look especially for topics the owner came back to: the same theme spread across SEVERAL sessions, or ONE long session with sustained work on a goal. Merge scattered mentions into one topic and include every session id that belongs to it.',
    'Rules:',
    '- Return 0 to 6 topics, strongest first. Empty is allowed when nothing deserves a plan.',
    '- Skip pure Q&A, one-off errands, debugging-only sessions, short status checks.',
    '- Each topic: {"title": max 6 words, "why": ONE sentence max 140 characters (what goal/choices and why it is worth a plan), "sessions": ["exact id", ...], "confidence": "high"|"medium"|"low", "decisions_hint": ["2 to 4 short tentative decisions"]}.',
    '- Use only ids from the catalog. Never invent an id. A topic may contain one long session or many short ones.',
    '- Write "why" and "decisions_hint" in English, in plain words from the owner\'s point of view — what THEY want or weighed, never what the assistant did, suggested or which tools/files it used.',
    'Reply with JSON only: {"topics":[{"title":"...","why":"...","sessions":["..."],"confidence":"...","decisions_hint":["..."]}]}',
])


def _session_digest(s):
    """Small cached digest of a session: spread user messages + the last assistant line."""
    key = f"digest:{s['id']}:{s['messageCount']}"
    cached, _ = kv_get(key)
    if cached and isinstance(cached, dict) and cached.get("text"):
        return cached["text"]
    if not STATE_DB.exists():
        return ""
    try:
        con = _sessions_conn()
        rows = con.execute(
            "SELECT role, content FROM messages WHERE session_id=? AND role IN ('user','assistant') "
            "AND content IS NOT NULL AND TRIM(content)<>'' ORDER BY id ASC", (s["id"],)).fetchall()
        con.close()
    except Exception:
        return ""
    users, last_assistant = [], ""
    for role, content in rows:
        c = re.sub(r"\s+", " ", re.sub(r"\[Saif kornava\]|\[Saif\]", "", str(content))).strip()
        if not c:
            continue
        if role == "user":
            users.append(c)
        else:
            last_assistant = c
    parts = []
    if users:
        idxs = sorted({round(i * (len(users) - 1) / 7) for i in range(8)}) if len(users) > 8 else list(range(len(users)))
        for i in idxs:
            parts.append("U: " + users[i][:210])
    if last_assistant:
        parts.append("A: " + last_assistant[:220])
    text = "\n    ".join(parts)
    if text:
        try:
            kv_set(key, {"text": text})
        except Exception:
            pass
    return text


def scan_sessions(refresh=False, query=""):
    """Deep, high-reasoning scan across ALL sessions: topics worth a living plan."""
    sessions = list_sessions(limit=200)
    if not sessions:
        return {"topics": [], "scannedAt": None, "sessionCount": 0, "cached": False}
    fp = f"{len(sessions)}|{max((s.get('lastActivityAt') or '') for s in sessions)}"
    cache_key = "scan:v1:" + (query or "").strip().lower()
    cached, _ = kv_get(cache_key)
    if not refresh and cached and cached.get("fingerprint") == fp:
        out = dict(cached); out["cached"] = True
        out.pop("fingerprint", None)
        return out
    base = {"topics": [], "sessionCount": len(sessions), "cached": False, "fingerprint": fp}
    if not has_key():
        base["error"] = "No DeepSeek key on the server."
        return base
    blocks, used, valid = [], 0, {}
    for s in sessions:
        d = _session_digest(s)
        if not d:
            continue
        valid[s["id"]] = s
        block = f"[{s['id']}] {s['title']} · {s['messageCount']} msgs · {(s.get('lastActivityAt') or '')[:10]} · {s['source']}\n    {d}"
        if used + len(block) > 115000:
            break
        blocks.append(block); used += len(block)
    if not blocks:
        return base
    usr = ("The owner's sessions, newest first (id · title · messages · last activity · source).\n\n"
           + "\n\n".join(blocks)
           + ("\n\nOwner's focus right now: " + query.strip() if (query or "").strip() else "")
           + "\n\nReturn JSON: {\"topics\":[{\"title\":\"...\",\"why\":\"...\",\"sessions\":[\"<id>\",...],\"confidence\":\"high|medium|low\",\"decisions_hint\":[\"...\"]}]}")
    try:
        out = deepseek([
            {"role": "system", "content": SCAN_SYSTEM},
            {"role": "user", "content": usr},
        ], json_mode=True, temperature=0.3, max_tokens=6000, timeout=300, thinking=True)
    except Exception as e:
        base["error"] = str(e)[:200]
        return base
    topics = []
    for t in (out.get("topics") or [])[:8]:
        if not isinstance(t, dict):
            continue
        ids = []
        for x in (t.get("sessions") or []):
            if x in valid and x not in ids:
                ids.append(x)
        if not ids:
            continue
        ids = ids[:12]
        msgs = sum(int(valid[i].get("messageCount") or 0) for i in ids)
        dates = sorted((valid[i].get("lastActivityAt") or "")[:10] for i in ids if valid[i].get("lastActivityAt"))
        span = ""
        if dates:
            d0, d1 = dates[0], dates[-1]
            def _m(ds):
                try:
                    return _parse_iso(ds).strftime("%b %Y")
                except Exception:
                    return ""
            span = _m(d0) if _m(d0) == _m(d1) else (_m(d0) + " – " + _m(d1))
        conf = t.get("confidence") if t.get("confidence") in ("high", "medium", "low") else "medium"
        hints = [clean(x, 80) for x in (t.get("decisions_hint") or []) if clean(x)][:4]
        topics.append({
            "title": clean(t.get("title"), 70) or "A topic worth a plan",
            "why": clean(t.get("why"), 140),
            "sessions": ids,
            "confidence": conf,
            "messageCount": msgs,
            "sessionTitles": [valid[i]["title"] for i in ids][:6],
            "span": span,
            "decisionsHint": hints,
        })
    topics = topics[:6]
    result = {"fingerprint": fp, "scannedAt": now_iso(), "sessionCount": len(valid),
              "model": DEFAULT_MODEL, "topics": topics, "cached": False}
    try:
        kv_set(cache_key, result)
    except Exception:
        pass
    out2 = dict(result); out2.pop("fingerprint", None)
    return out2


def health():
    ps = list_plans()
    try:
        scount = len(list_sessions(limit=200))
    except Exception:
        scount = 0
    return {
        "ok": True, "name": "living-plans", "version": APP_VERSION,
        "ai": has_key(), "model": DEFAULT_MODEL,
        "plans": len(ps), "sessions": scount, "profile": PROFILE_DIR.name,
    }


if __name__ == "__main__":
    init_db()
    print(json.dumps(health(), ensure_ascii=False))
