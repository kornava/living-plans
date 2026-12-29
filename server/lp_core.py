#!/usr/bin/env python3
"""Living Plans — core: store, Hermes sessions, DeepSeek Challenger and session drafting.

Stdlib only. Used by lp_server.py (HTTP) and importable directly by the Hermes plugin.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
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


_BANNED_RE = re.compile(r"\bcalm(?:ly)?\b", re.I)


def calmstrip(text):
    """Remove the banned mood word from any text the app produces or feeds to the model."""
    if not text or not _BANNED_RE.search(str(text)):
        return text
    out = str(text)
    pairs = [
        (r"beautiful[,\s]+(?:and\s+)?calm(?:ly)?\b", "beautiful"),
        (r"\bcalm(?:ly)?\s+and\s+uncluttered\b", "uncluttered"),
        (r"\bcalm(?:ly)?[,\s]+uncluttered\b", "uncluttered"),
        (r"\breads?\s+calm(?:ly)?\b", lambda m: "reads clearly" if m.group(0).lower().startswith("reads") else "read clearly"),
        (r"\bcalm(?:ly)?\s+and\s+", ""),
        (r"\band\s+calm(?:ly)?\b", ""),
        (r"\bstay\s+calm(?:ly)?\b", "stay clear"),
    ]
    for pat, rep_ in pairs:
        out = re.sub(pat, rep_, out, flags=re.I)
    out = re.sub(r"[ \t]*\bcalm(?:ly)?\b[ \t]*,?[ \t]*", " ", out, flags=re.I)
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r"[ \t]+([,.;:!?])", r"\1", out)
    out = re.sub(r"([,;:])\s*([,.;:!?])", r"\2", out)
    return out


def clean(v, maxlen=None) -> str:
    s = calmstrip(re.sub(r"\s+", " ", "" if v is None else str(v)).strip())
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
            title = calmstrip(title)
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
            c = calmstrip(re.sub(r"\s+", " ", str(content)).strip())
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
            "id": sid, "title": calmstrip(title) or "Untitled session",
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
    'A plan has a GOAL, LIMITS, a MAIN PATH of decisions (d1, d2 ...), BRANCHES (b1, b2 ...; some closed with a reason) and, on each decision, the options the owner rejected ("Instead of", keys like d2.o1).',
    'Your one job: say when a DECISION is no longer the right choice, or when a different choice is now better. Nothing else.',
    'For each decision ask:',
    '- Is the choice still true — is there a newer, cheaper, simpler or better way to get the same result?',
    '- Did an assumption it rests on stop being true (a price, a limit, a release, a date that has passed)?',
    '- Would an option on its "Instead of" list now be the better pick?',
    'Silence is the normal answer. Return 0 findings unless something REAL beats the decision. Never invent a finding because you were asked to look.',
    'Rules:',
    '- Return 0 to 2 findings. Never pad.',
    '- "target" must be a key from the plan: "intent", "dN" (main decision), "dN.oM" (a rejected option at that decision), "bN" (a branch) or "bN.M" (a decision on a branch), "bN.M.oK" (an option on a branch decision).',
    '- Every finding must do exactly ONE of these, concretely:',
    '  (a) name a specific alternative that now beats the decision and say why; or',
    '  (b) show with a concrete fact or date why an assumption under the decision is no longer true; or',
    '  (c) say why a closed path should reopen because the reason it closed no longer holds.',
    '- The strongest target is a rejected option that now looks like the better pick — target that option key.',
    '- FORBIDDEN — never write any of these: add a test, add a check, add a reminder, set a date, pick a narrower scope, compromise, do a small version, measure or prove something, define criteria, verify with users, fix wording/naming/tone, or any other process advice. Never suggest the owner should decide, define or measure something. Never comment on title wording or naming.',
    '- "short": max 52 characters, the point itself in plain words (e.g. "DeepSeek now has X — drop the key?"). No rhetorical questions.',
    '- "text": max 190 characters — one plain sentence naming the concrete reason or alternative. Write so a busy person gets it in one read: subject + what changed + the better choice.',
    '- Write to the owner in the second person ("you"). Never mention plan keys (d1, b2, d2.o1) in "short" or "text".',
    '- Outside facts (a price, a release, a rule) must be stated as something to verify, not as a fact.',
    '- Do not repeat existing open or resolved findings.',
    '- Use TODAY only when timing matters.',
    '- Never use the word "calm" (banned).',
    'Reply with JSON only: {"findings":[{"target":"...","short":"...","text":"..."}]}',
])


def _draft_system():
    return "\n".join([
        'You turn extracted conversation notes into ONE "Living Plan" for their owner: one goal, its limits, and a tree of the owner\'s decisions.',
        'You receive CANDIDATE DECISIONS extracted slice by slice from the owner\'s Hermes sessions (each labelled with its session and date), and DROPPED routes seen in them.',
        'Write in English, plain everyday words the owner will still recognise a month from now, from the owner\'s point of view. Ignore the assistant\'s own suggestions, process, tool runs, file names and code unless the owner adopted them.',
        'WHAT TO KEEP: merge duplicates and re-word them clearly; KEEP every choice the owner really made — 8, 15 or 25 decisions are all fine, there is no cap; drop chat, repeated restatements and assistant-only noise. Put them in time order. A decision is a choice the owner made or a position they clearly took; title it 2 to 7 words, verb-first when it is an action (e.g. "Use WhatsApp, not Telegram"). Context that is not a choice goes in "detail" of the decision it informed or is left out.',
        'SUPERSEDED CHOICES: when a later decision replaces an earlier one (a different host, a different model, a removed feature), keep ONLY the final choice and put the replaced one in its "notChosen" with why. Never keep both as steps. Drop temporary debugging, test runs and old states the owner has moved past.',
        'SIZE: aim for a readable plan — for a long project typically 12 to 25 decisions, and NEVER more than 32; merge near-duplicates and minor tweaks into the decision they change.',
        'DEPENDENCIES — one flat list; each decision carries "after": 0 when it does not depend on an earlier CHOICE, or the 1-based number of the earlier decision whose OUTCOME it truly presupposes.',
        'The test for "after N": if the earlier decision had gone another way, would this decision still make sense? If yes, write 0. Do NOT force either way — a real plan mixes short chains (2-3 steps that truly build on each other, e.g. "Rent the shop" after "Choose the location", "Sign the works contract" after "Choose the architect") with many parallel choices. A plan with zero chains is fine when nothing truly depends; a chain of 3+ needs a real reason.',
        'NOT dependencies (write "after": 0): naming the app or product, buying a domain, choosing a host, publishing, opening an account, picking a font or a colour, adding any feature or fix — these hang off the goal or the decision to build the thing, never off another such choice. Two features, fixes or aspects of the same product are SIBLINGS.',
        'Never use "after" to group a topic: five choices about the same area with no real dependence are five decisions with "after": 0 (or all five after the same single decision) — never A→B→C→D just because they belong together.',
        'LIMITS: 0 to 5 hard limits the owner stated or clearly showed (budget, time, refusals). Max 90 characters each. Never turn a decision into a limit.',
        'DROPPED ROUTES go in "branches", never in "decisions": alternative paths the owner tried and dropped (status "closed", closedReason in the owner\'s words, "inferred": false), OR routes the owner looked into and then silently abandoned — set "inferred": true and write the closedReason as an observation with its date (e.g. "Asked about Cloudflare Pages on 10 Nov, then chose GitHub Pages the same day and never came back to it. No reason was given."). Only when the notes visibly show the drop; never invent one. Each branch: "name" (max 40), "forkAfter" (1-based number of the decision where it splits off, or 0 for the goal), "status": "closed", "closedReason" (max 170), "inferred", "decisions" (1 to 3, same shape without "after").',
        'SHAPE OF THE JSON:',
        '- "title": plan name, max 6 words, as the owner would say it.',
        '- "goal": one sentence from the owner\'s point of view — the outcome they want. Max 160 characters. Use their vocabulary; never add adjectives they did not use.',
        '- "limits": [strings], max 5.',
        '- "decisions": [{"title", "why" (one plain sentence, max 90 chars), "detail" (optional, max 320), "assumptions" (0-4, max 90 each), "notChosen" (0-4 rejected options {"text": max 50, "why": max 80}), "after"}]',
        '- "branches": [...] as above; empty when nothing was dropped.',
        'BANNED WORD: never write the word "calm" (or "calmly") anywhere in the output — it is not the owner\'s word.',
        'If the notes hold no clear choice, still return the best goal and at least one decision the owner actually took.',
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


def recheck_plan(pid, model=None, focus=None, change=None):
    """Run local rules + DeepSeek Challenger on a stored plan (optionally scoped to one decision/branch/intent, or after an edit).
    Returns (plan, added, ai_error)."""
    p = get_plan(pid)
    if not p:
        raise KeyError("plan not found")
    if focus and focus.get("type") not in ("intent", "decision", "branch"):
        raise ValueError("Unknown focus type.")
    added = []
    if not change:
        for f in local_findings(p):
            if focus and not _finding_in_focus(p, f, focus):
                continue
            added.append(_add_finding(p, f, "rule"))
    ai_error = None
    if has_key():
        try:
            pt = plan_for_ai(p, focus if not change else None)
            usr = ("Here is the plan:\n\n" + pt["text"]
                   + ("\n\nFOCUS: this check is limited to the focus above. Every finding must target a key inside it." if focus else "")
                   + ("\n\nTHE OWNER JUST CHANGED THE PLAN:\n" + str(change)[:1200] + "\nOnly if this change makes ANOTHER decision, an option, or the goal wrong, point at that key. Do not comment on the change itself. 0 to 2 findings." if change else "")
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


def review_change(pid, summary, model=None):
    """After the owner edits the goal or a decision: ask the Challenger whether the change breaks something else."""
    return recheck_plan(pid, model=model, focus=None, change=clean(summary, 1200))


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


def build_plan_from_ai(o, date=None, sources=None):
    o = o if isinstance(o, dict) else {}
    date_iso = date or now_iso()
    raw_list = [x for x in (o.get("decisions") or []) if isinstance(x, dict)][:48]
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
    used = set(main_idx)
    branch_list = []

    def _emit_chain(start):
        chain, cur = [], start
        while cur is not None and cur not in used:
            used.add(cur)
            chain.append(cur)
            ks = [c for c in sorted(children[cur], key=lambda c: (-depth[c], c)) if c not in used]
            cur = ks[0] if ks else None
        return chain

    def _add_branch(chain, fork_id):
        decs = [items[k]["d"] for k in chain]
        if not decs:
            return
        branch_list.append({
            "id": uid("b"), "name": clean(decs[0].get("title"), 44) or "Another path",
            "forkDecisionId": fork_id, "status": "active",
            "closedReason": None, "closedAt": None, "reopenedAt": None,
            "forkedFromOption": None, "inferred": False, "decisions": decs,
        })

    def _spawn_sides(path):
        for idx in path:
            for c in sorted(children[idx], key=lambda c: (-depth[c], c)):
                if c in used:
                    continue
                ch = _emit_chain(c)
                _add_branch(ch, items[idx]["d"]["id"])
                _spawn_sides(ch)

    _spawn_sides(main_idx)
    for r in roots[1:]:
        if r in used:
            continue
        ch = _emit_chain(r)
        _add_branch(ch, "@goal")
        _spawn_sides(ch)
    for raw in (o.get("branches") or [])[:12]:
        if not isinstance(raw, dict):
            continue
        decs = [d for d in (_mk_decision(x, date_iso) for x in (raw.get("decisions") or [])[:5]) if d]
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
    branch_list = branch_list[:40]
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
        "sourceSessions": [str(x) for x in (sources or [])],
    }


EXTRACT_SYSTEM = "\n".join([
    'You read ONE SLICE of a conversation between the owner (USER) and their assistant (ASSISTANT), and extract what the OWNER decided. Nothing else.',
    'Rules:',
    '- List EVERY choice the owner made, accepted, asked for or clearly adopted in this slice, in order. Be exhaustive: a slice often holds 3 to 12 choices — do not skip small concrete choices (a name, a host, a tool, a price, a feature, a supplier).',
    '- Each choice: {"title": 2-7 words (verb-first when an action, max 60 chars), "why": one plain sentence in the owner\'s words or "" (max 100), "detail": optional specifics — numbers, names, tools (max 240), "assumptions": 0-2 short strings, "notChosen": 0-2 objects {"text": max 50, "why": max 80}, "quote": the owner\'s shortest words showing the choice (max 120)}.',
    '- Also list routes the owner looked into and then dropped without a reason: {"name": max 40, "reason": what happened and when + "No reason was given." (max 160), "inferred": true, "decisions": [1-2 choices, same shape as above]}. Set "inferred": false only when the owner stated why they dropped it.',
    '- Write from the OWNER\'s point of view. Ignore the assistant\'s own suggestions, process, file names, code and tool runs unless the owner adopted them.',
    '- Only include what the text supports. If the slice has no owner choices, return empty lists.',
    '- Never use the word "calm" (banned).',
    'Reply with JSON only: {"decisions":[...],"dropped":[...]}',
])


def _read_session_full(sid, max_chars=300000):
    """Full USER/ASSISTANT transcript of one session (bounded per message, not chopped early)."""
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
        parts, used = [], 0
        for role, content in msgs:
            c = calmstrip(re.sub(r"\s+", " ", str(content)).strip())
            if len(c) < 2:
                continue
            c = c[:6000]
            piece = ("USER" if role == "user" else "ASSISTANT") + ": " + c
            if used + len(piece) > max_chars:
                break
            parts.append(piece)
            used += len(piece) + 2
        if not parts:
            return None
        return {
            "id": sid, "title": calmstrip(title) or "Untitled session",
            "date": (_parse_iso(_epoch_iso(started)).strftime("%Y-%m-%d") if started else ""),
            "text": "\n\n".join(parts), "messageCount": len(msgs),
        }
    except Exception:
        return None
    finally:
        con.close()


def _chunk_session_text(text, size=20000):
    """Split a transcript on message boundaries into slices of about `size` chars (2-message overlap)."""
    blocks = [b for b in re.split(r"\n\n(?=USER: |ASSISTANT: )", text or "") if b.strip()]
    chunks, cur, cur_len = [], [], 0
    for b in blocks:
        if cur and cur_len + len(b) > size:
            chunks.append("\n\n".join(cur))
            cur = cur[-2:]
            cur_len = sum(len(x) for x in cur)
        cur.append(b)
        cur_len += len(b)
    if cur:
        chunks.append("\n\n".join(cur))
    return chunks or ([text] if text else [])


def _extract_slice(text, sid, idx):
    h = hashlib.sha1(text.encode("utf-8", "ignore")).hexdigest()[:16]
    key = f"extract:v3:{sid}:{idx}:{h}"
    cached, _ = kv_get(key)
    if isinstance(cached, dict) and ("decisions" in cached or "dropped" in cached):
        return cached
    out = deepseek([
        {"role": "system", "content": EXTRACT_SYSTEM},
        {"role": "user", "content": "Conversation slice (owner + assistant):\n<<<SLICE\n" + text + "\nSLICE>>>\n\nReturn the JSON."},
    ], json_mode=True, temperature=0.2, max_tokens=3200, timeout=150)
    res = {
        "decisions": out.get("decisions") if isinstance(out.get("decisions"), list) else [],
        "dropped": out.get("dropped") if isinstance(out.get("dropped"), list) else [],
    }
    try:
        kv_set(key, res)
    except Exception:
        pass
    return res


def _collect_candidates(parts):
    """parts: [(label, sid, text)] -> (candidates, dropped) via parallel slice extraction (cached)."""
    jobs = []
    for label, sid, text in parts:
        for i, ch in enumerate(_chunk_session_text(text)):
            jobs.append((label, sid, i, ch))
    results = [None] * len(jobs)
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(_extract_slice, ch, sid, i): k for k, (label, sid, i, ch) in enumerate(jobs)}
        for fut in as_completed(futs):
            k = futs[fut]
            try:
                results[k] = fut.result()
            except Exception as e:
                results[k] = {"decisions": [], "dropped": [], "error": str(e)[:120]}
    candidates, dropped, errors = [], [], []
    for k, r in enumerate(results):
        label, sid, i, _ = jobs[k]
        if r.get("error"):
            errors.append(r["error"])
        for d in (r.get("decisions") or [])[:40]:
            if isinstance(d, dict) and clean(d.get("title")):
                c = {key: d.get(key) for key in ("title", "why", "detail", "assumptions", "notChosen", "quote")}
                c["_src"] = label
                candidates.append(c)
        for d in (r.get("dropped") or [])[:8]:
            if isinstance(d, dict) and (clean(d.get("name")) or d.get("decisions")):
                items = [x for x in (d.get("decisions") or [])[:3] if isinstance(x, dict) and clean(x.get("title"))]
                dropped.append({
                    "name": clean(d.get("name"), 60) or clean(items[0].get("title") if items else "", 60),
                    "reason": clean(d.get("reason") or d.get("closedReason"), 180),
                    "inferred": bool(d.get("inferred")),
                    "decisions": [{key: x.get(key) for key in ("title", "why", "detail", "assumptions", "notChosen")} for x in items],
                    "_src": label,
                })
    candidates = _dedupe_candidates(candidates)
    return candidates, dropped, errors


_STOP = {"the", "and", "for", "with", "not", "use", "using", "from", "that", "this", "into", "its", "but", "one", "all", "are", "was", "has", "have"}


def _dedupe_candidates(cands):
    """Drop near-duplicate candidates (slice overlap + repeated themes); keep the richer copy."""
    out, meta = [], []
    for c in cands:
        title = clean(c.get("title"), 120)
        t = re.sub(r"[^a-z0-9à-ÿ ]+", " ", title.lower())
        words = {w for w in t.split() if len(w) > 2 and w not in _STOP}
        dup = -1
        for i, (ot, ow) in enumerate(meta):
            if t and t == ot:
                dup = i
                break
            if words and ow:
                inter = len(words & ow)
                if inter / max(1, len(words | ow)) >= 0.62:
                    dup = i
                    break
        if dup >= 0:
            o = out[dup]
            if len(c.get("why") or "") > len(o.get("why") or ""):
                o["why"] = c.get("why")
            if len(c.get("detail") or "") > len(o.get("detail") or ""):
                o["detail"] = c.get("detail")
            if (c.get("assumptions") or []) and not (o.get("assumptions") or []):
                o["assumptions"] = c.get("assumptions")
            continue
        out.append(c)
        meta.append((t, words))
    return out


def _synthesize_plan(candidates, dropped, meta):
    def attempt(cands, cap_note, max_tokens):
        payload = {"candidates": cands, "dropped": dropped[:24]}
        usr = (meta + "\n\nCANDIDATE DECISIONS extracted from the sessions, in time order (label = session | date | index):\n"
               + _trim(json.dumps(payload, ensure_ascii=False), 110000)
               + "\n\n" + cap_note
               + " Build ONE Living Plan from these candidates: merge duplicates and near-duplicates hard, keep the most consequential real choices, "
                 "assign \"after\" with the dependency test, put dropped routes in \"branches\" (\"inferred\": true only when the owner never gave a reason). "
                 "Return the complete JSON now.")
        return deepseek([
            {"role": "system", "content": _draft_system()},
            {"role": "user", "content": usr},
        ], json_mode=True, temperature=0.3, max_tokens=max_tokens, timeout=240)
    try:
        return attempt(candidates[:140], "Return AT MOST 32 decisions — fewer is better when candidates overlap.", 8000)
    except Exception:
        return attempt(candidates[:70], "Return AT MOST 20 decisions and keep every string short — the JSON must be complete and valid.", 8000)


def _draft_from_parts(parts, sources, meta, date=None):
    candidates, dropped, errors = _collect_candidates(parts)
    if not candidates and not dropped:
        raise ValueError(errors[0] if errors else "Those sessions did not contain a clear plan.")
    out = _synthesize_plan(candidates, dropped, meta)
    plan = build_plan_from_ai(out, date=date, sources=sources)
    upsert_plan(plan)
    return plan


def draft_from_text(text, language="English", length="short", title_hint=None):
    text = (text or "").strip()
    if len(text) < 40:
        raise ValueError("Paste a session or add a file first.")
    meta = ("Source: one pasted session" + (f" (title hint: {title_hint})" if title_hint else "") + ".")
    return _draft_from_parts([("pasted | undated | 1", "paste", text)], [], meta)


def draft_from_sessions(session_ids, language="English", length="short"):
    ids = [str(x) for x in (session_ids or []) if x][:10]
    if not ids:
        raise ValueError("Pick at least one session.")
    parts, latest, names = [], None, []
    for sid in ids:
        s = _read_session_full(sid)
        if not s:
            continue
        try:
            dt = _parse_iso(s.get("date") or "")
            if dt and (latest is None or dt > latest):
                latest = dt
        except Exception:
            pass
        label = f"{s['title']} | {s['date'] or 'undated'} | {len(parts) + 1}"
        parts.append((label, sid, s["text"]))
        names.append(s["title"])
    if not parts:
        raise ValueError("Those sessions could not be read.")
    meta = (f"Source: {len(parts)} session(s): " + "; ".join(names)[:600]
            + (f". Latest session date: {latest.strftime('%Y-%m-%d')}." if latest else "."))
    return _draft_from_parts(parts, ids, meta, date=(latest.isoformat() if latest else None))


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



CONTINUE_SYSTEM = "\n".join([
    'You extend a "Living Plan" for its owner. You get the plan, ONE node to continue from (the goal, a decision, or a path), and a MODE.',
    'MODE serial — propose what comes NEXT on that same path after the chosen decision: 1 decision (2 only when the second genuinely depends on the first). Each must depend on that decision\'s OUTCOME.',
    'MODE parallel — propose 2 to 3 parallel choices that fork from that same point. They must NOT depend on each other (any order possible); they are sibling choices the owner now faces there.',
    'Rules:',
    '- Write in the owner\'s voice, concrete and specific to this plan. No generic advice, no process advice, no "add a test".',
    '- Never repeat an existing decision, option or path of the plan.',
    '- Each suggestion: {"title": 2-7 words, max 60 chars, verb-first when an action, "why": one plain sentence, max 100 chars, "detail": optional specifics, max 240 chars, "assumptions": 0-2 short strings, "notChosen": 0-2 objects {"text": max 50, "why": max 80}}.',
    '- Serial: 1 or 2 items, in order (item 2 may depend on item 1). Parallel: 2 or 3 items, independent of each other.',
    '- Never use the word "calm" (banned).',
    'Reply with JSON only: {"suggestions":[{"title":"...","why":"...","detail":"","assumptions":["..."],"notChosen":[]}]}',
])


def _focus_desc(p, focus):
    f = focus if isinstance(focus, dict) else {}
    t = f.get("type")
    if t == "decision":
        fd = find_decision(p, f.get("id"))
        if not fd:
            raise ValueError("Unknown decision.")
        d = fd["dec"]
        return f'Decision "{d.get("title")}" — why: {d.get("why") or "-"} — on the path "{fd["br"].get("name")}"'
    if t == "branch":
        b = next((x for x in p.get("branches") or [] if x.get("id") == f.get("id")), None)
        if not b:
            raise ValueError("Unknown path.")
        decs = "; ".join(str(d.get("title")) for d in (b.get("decisions") or []))
        return f'Path "{b.get("name")}" — decisions: {decs or "(empty)"} — status: {b.get("status")}'
    return "The goal itself (the intent)"


def suggest_continue(pid, focus=None, mode="serial"):
    """Propose temporary next decisions (serial) or sibling choices (parallel) from one node. Nothing is saved."""
    p = get_plan(pid)
    if not p:
        raise KeyError("plan not found")
    mode = "parallel" if str(mode) == "parallel" else "serial"
    if not has_key():
        raise RuntimeError("No DeepSeek key on the server.")
    pt = plan_for_ai(p)
    desc = _focus_desc(p, focus)
    ask = ("Propose the next step(s) on this path (serial)." if mode == "serial"
           else "Propose 2 to 3 parallel choices forking from this point, independent of each other.")
    usr = ("Here is the plan:\n\n" + pt["text"] + "\n\nCONTINUE FROM: " + desc + "\nMODE: " + mode
           + "\n" + ask + "\n\nReturn JSON: {\"suggestions\":[...]}.")
    out = deepseek([
        {"role": "system", "content": CONTINUE_SYSTEM},
        {"role": "user", "content": usr},
    ], json_mode=True, temperature=0.6, max_tokens=1500, timeout=90)
    items = out.get("suggestions") if isinstance(out.get("suggestions"), list) else []
    lim = 2 if mode == "serial" else 3
    res = []
    for it in items[:lim + 1]:
        if not isinstance(it, dict):
            continue
        title = clean(it.get("title"), 70)
        if not title:
            continue
        ass = [clean(x if isinstance(x, str) else (x or {}).get("text"), 110) for x in (it.get("assumptions") or [])[:3]]
        ncs = []
        for x in (it.get("notChosen") or [])[:3]:
            if isinstance(x, str):
                t = clean(x, 60)
                if t:
                    ncs.append({"text": t, "why": ""})
            elif isinstance(x, dict):
                t = clean(x.get("text"), 60)
                if t:
                    ncs.append({"text": t, "why": clean(x.get("why"), 90)})
        res.append({"title": title, "why": clean(it.get("why"), 120), "detail": clean(it.get("detail"), 300),
                    "assumptions": [a for a in ass if a], "notChosen": ncs})
    if not res:
        raise ValueError("The model suggested nothing usable.")
    return res[:lim]


def _scrub_plan_obj(v):
    """Recursively remove the banned word from every string in a plan object."""
    if isinstance(v, str):
        return calmstrip(v)
    if isinstance(v, list):
        return [_scrub_plan_obj(x) for x in v]
    if isinstance(v, dict):
        return {k: _scrub_plan_obj(x) for k, x in v.items()}
    return v


def scrub_all_plans():
    """One-shot: clean the banned word out of every stored plan."""
    n = 0
    for pl in list_plans():
        clean_pl = _scrub_plan_obj(pl)
        if json.dumps(clean_pl, ensure_ascii=False, sort_keys=True) != json.dumps(pl, ensure_ascii=False, sort_keys=True):
            upsert_plan(clean_pl)
            n += 1
    return n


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
    key = f"digest:v2:{s['id']}:{s['messageCount']}"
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
        c = calmstrip(re.sub(r"\s+", " ", re.sub(r"\[Saif kornava\]|\[Saif\]", "", str(content))).strip())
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
