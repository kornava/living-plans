---
name: living-plans
description: Use when asked for a living plan, Challenger pass, or plans.
metadata:
  hermes:
    tags: [living-plans, decisions, sessions, challenger, preview]
---

# Living Plans

Living Plans keeps a goal as a small spec (the goal + limits) and a tree of decisions: what was
chosen, why, what was rejected ("Instead of"), which assumptions it rests on, and the paths that
forked and closed. A **Challenger** (DeepSeek) rechecks plans and flags only what could change a
choice — including a rejected option that now looks better.

## Where it lives

- **App (preview pane / browser):** `http://100.127.94.46:8790/` · deep link `/#/plan/<planId>` · inbox `/#/inbox`
- **API (local):** `http://127.0.0.1:8790` — served by the systemd user unit `livingplans.service`
  (`systemctl --user status livingplans.service`; restart after editing code under
  `obsidian-vault/PRJTS/LivingPlans/server/`). Plans are in
  `~/.hermes/profiles/projects/workspace/livingplans/plans.db` (SQLite). DeepSeek key comes from the
  profile `.env` — never write it anywhere else.
- **Hermes tool:** `living_plans` (plugin `living-plans`, tools deferred to the next session after
  enabling). If the tool is not in your list yet, use the curl fallbacks below.

## Tool: `living_plans`

| action | args | does |
|---|---|---|
| `list` | — | all plans with counts + app URLs |
| `get` | `plan_id` | one full plan (JSON) |
| `save` | `plan` (full object with id) | create/update a plan |
| `delete` | `plan_id` | remove a plan |
| `recheck` | `plan_id` or none (all plans) | Challenger pass (local rules + DeepSeek); returns added findings |
| `sessions` | `query?`, `limit?` | the profile's Hermes sessions (id, title, messages, snippet) |
| `candidates` | `query?`, `refresh?` | LLM triage: sessions grouped into plan candidates |
| `draft` | `session_ids` (one or **several**), `language?`, `length?` | merges the sessions into ONE new plan, saves it, returns summary + url |
| `url` | `plan_id?` | app / deep-link URL |

## Workflow A — "turn this / my sessions into a living plan"

Most plans span **more than one session**. Never draft from a single session by default.

1. `living_plans(action="candidates")` (add `query` if the owner names a topic).
   You get clusters: `{title, why, sessions:[ids], confidence, messageCount, sessionTitles}`.
2. Pick the cluster(s) that match what the owner asked. If it is ambiguous, show 2–3 cluster titles
   with their session names and ask which one. If nothing fits, use
   `living_plans(action="sessions", query="...")` and choose ids yourself.
3. `living_plans(action="draft", session_ids=[...all ids of the cluster...], language="English", length="detailed")`.
   One call = one plan merged from every session you pass. Pass every related session together.
4. Reply with 3 lines: title, goal, the decision titles (max 6 shown). Then open the preview:
   `desktop_preview(action="open", url="<url from draft>")`.
5. Offer: "Want the Challenger to recheck it?" → `living_plans(action="recheck", plan_id=...)` and
   report only the added findings (short + which choice/option they hit).

Don't hand-write a plan from a session: the server has the tuned prompt (`lp_core._draft_system`).

## Workflow B — challenge, edit, reopen

- **Recheck:** `living_plans(action="recheck", plan_id="p-...")` → report `added` findings only
  (0 findings = "Nothing new — it stayed quiet", never invent something).
- **Edit:** `get` → change the JSON → `save`. Keep ids stable. Findings: `targetType` is
  `intent` | `decision` | `branch` | `option`; option findings carry `optionIndex` (0-based) and
  `targetId` = the decision id. Resolve = set `state:"resolved"`, `resolvedAt`, `resolution`.
- **Reopen a closed branch:** set `status:"active"`, `reopenedAt` = now, and resolve open findings
  on that branch with `resolution:"Path reopened."`.
- **New branch:** add to `branches` with `forkDecisionId` = an existing decision id and 1+ decisions
  (`{id:"d-...", title, date, why, detail, assumptions:[], notChosen:[]}`).

Minimal plan shape:

```json
{"id":"p-...","title":"...","intent":{"need":"...","limits":[{"id":"l-1","text":"..."}]},
 "createdAt":"ISO","updatedAt":"ISO","lastCheckedAt":null,
 "branches":[{"id":"main","name":"Main path","forkDecisionId":null,"status":"active","decisions":[
   {"id":"d-1","title":"...","date":"ISO","why":"...","detail":"","assumptions":[{"id":"a-1","text":"...","checkedAt":null,"recheckBy":null}],"notChosen":[{"text":"...","why":"..."}]}]}],
 "findings":[]}
```

## Workflow C — first-run / fallbacks (curl, if the tool is not loaded)

```bash
curl -s http://127.0.0.1:8790/api/plans | jq '.plans[] | {id,title}'
curl -s -X POST http://127.0.0.1:8790/api/sessions/candidates -H 'Content-Type: application/json' -d '{}'
curl -s -X POST http://127.0.0.1:8790/api/sessions/list -H 'Content-Type: application/json' -d '{"query":""}'
curl -s -X POST http://127.0.0.1:8790/api/ai/draft -H 'Content-Type: application/json' \
  -d '{"sessionIds":["id-1","id-2"],"language":"English","length":"detailed"}'
curl -s -X POST http://127.0.0.1:8790/api/plans/recheck -H 'Content-Type: application/json' -d '{"id":"p-..."}'
```

## Rules

- Always give the deep link `http://100.127.94.46:8790/#/plan/<id>` and open it in the preview pane
  when the owner wants to look.
- The Challenger stays quiet unless something could change a decision — quiet is a correct answer.
- Never paste the DeepSeek key into chat, files or plans; the server reads it from the profile `.env`.
- Example plans are seeds (`p-app`, `p-bots`, `p-trip`, `p-run`); real drafts get ids like `p-a1b2c3d4e5`.
