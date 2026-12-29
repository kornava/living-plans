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
- **Hermes tool:** `living_plans` — plugin `living-plans` at
  `~/.hermes/profiles/projects/plugins/living-plans/` (enabled; Hermes exposes plugin tools from
  the next session after enabling). If the tool is not in your list yet, use the curl fallbacks
  below.
- **Code & repo:** `obsidian-vault/PRJTS/LivingPlans/` — app source `src/` + `build.py` →
  `app/index.html`; server `server/lp_core.py` + `server/lp_server.py`; docs `LivingPlans.md`,
  `SPEC.md`, `TASKS.md`. Public copy: `kornava/living-plans` (staging dir `/home/ubuntu/living-plans/`),
  live at `https://kornava.github.io/living-plans/` — local-first mode, no server there.
- **Weekly watch:** cron job `Living Plans — weekly Challenger pass` (Mondays 09:00, delivers to the
  desktop inbox): rechecks every plan and reports only new findings.

## Tool: `living_plans`

| action | args | does |
|---|---|---|
| `list` | — | all plans with counts + app URLs |
| `get` | `plan_id` | one full plan (JSON) |
| `save` | `plan` (full object with id) | create/update a plan |
| `delete` | `plan_id` | remove a plan |
| `recheck` | `plan_id` or none (all plans) | Challenger pass (local rules + DeepSeek); returns added findings |
| `sessions` | `query?`, `limit?` | the profile's Hermes sessions (id, title, messages, snippet) |
| `scan` | `refresh?`, `query?` | **deep high-reasoning scan of ALL sessions** → topics worth a plan, including themes scattered across sessions (20–60 s; cached) |
| `candidates` | `query?`, `refresh?` | quick LLM triage of recent sessions only |
| `draft` | `session_ids` (one or **several**) | merges the sessions into ONE new plan, saves it, returns summary + url. The model returns a flat list of decisions with `after` (0 = independent — most choices); the server builds the forest — main path = deepest chain, everything else parallel forked at the goal or at the step it hangs from; `branches` holds only dropped routes. No language/length options |
| `url` | `plan_id?` | app / deep-link URL |

## Workflow A — "turn this / my sessions into a living plan"

Most plans span **more than one session**. Never draft from a single session by default.

1. `living_plans(action="scan", refresh=true)` — a deep, high-reasoning scan of ALL sessions. It returns
   topics scattered across sessions: `{title, why, sessions:[ids], confidence, messageCount, span, decisionsHint}`
   (20–60 s; without `refresh` it returns the cached scan). Use `candidates` only as a lighter, faster
   look at recent sessions.
2. Pick the cluster(s) that match what the owner asked. If it is ambiguous, show 2–3 cluster titles
   with their session names and ask which one. If nothing fits, use
   `living_plans(action="sessions", query="...")` and choose ids yourself.
3. `living_plans(action="draft", session_ids=[...all ids of the cluster...])`.
   One call = one plan merged from every session you pass. Pass every related session together.
   Never offer or pass `language` / `length` — the modal and API dropped them on the owner's ask.
4. Reply with 3 lines: title, goal, the decision titles (max 6 shown). Then open the preview:
   `desktop_preview(action="open", url="<url from draft>")`.
5. Offer: "Want the Challenger to recheck it?" → `living_plans(action="recheck", plan_id=...)` and
   report only the added findings (short + which choice/option they hit).

Don't hand-write a plan from a session: the server has the tuned prompt (`lp_core._draft_system`).

## Workflow B — challenge, edit, reopen

- **Recheck:** `living_plans(action="recheck", plan_id="p-...")` → report `added` findings only
  (0 findings = "Nothing new — it stayed quiet", never invent something).
- **Scoped recheck (what the owner expects in the UI):** the Recheck button inside a decision, a
  path or the goal checks **only that one** — `POST /api/plans/recheck {id, focus}` with `focus` =
  `{type:'intent'}` | `{type:'decision', id}` | `{type:'branch', id}` — and answers inline in that
  item's inspector (`.rnote` under Challenger) plus a toast; never the plan-wide results sheet.
  Only the top-bar Recheck (or the tool's whole-plan `recheck`) checks the entire plan.
- **Edit:** `get` → change the JSON → `save`. Keep ids stable. Findings: `targetType` is
  `intent` | `decision` | `branch` | `option`; option findings carry `optionIndex` (0-based) and
  `targetId` = the decision id. Resolve = set `state:"resolved"`, `resolvedAt`, `resolution`.
- **Reopen a closed branch:** set `status:"active"`, `reopenedAt` = now, and resolve open findings
  on that branch with `resolution:"Path reopened."`.
- **New parallel path:** add to `branches` with `forkDecisionId` = an existing decision id (or
  `"@goal"` for a path that depends on no step) and 1+ decisions (`{id:"d-...", title, date, why,
  detail, assumptions:[], notChosen:[]}`). A path that replaces a rejected option also sets
  `forkedFromOption` = that option's text. Chain a step serially only when it depends on the step
  above; independent work is its own parallel path.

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
curl -s -X POST http://127.0.0.1:8790/api/sessions/scan -H 'Content-Type: application/json' -d '{"refresh":true}'
curl -s -X POST http://127.0.0.1:8790/api/sessions/candidates -H 'Content-Type: application/json' -d '{}'
curl -s -X POST http://127.0.0.1:8790/api/sessions/list -H 'Content-Type: application/json' -d '{"query":""}'
curl -s -X POST http://127.0.0.1:8790/api/ai/draft -H 'Content-Type: application/json' \
  -d '{"sessionIds":["id-1","id-2"]}'
curl -s -X POST http://127.0.0.1:8790/api/plans/recheck -H 'Content-Type: application/json' -d '{"id":"p-..."}'
curl -s -X POST http://127.0.0.1:8790/api/plans/recheck -H 'Content-Type: application/json' \
  -d '{"id":"p-...","focus":{"type":"decision","id":"d-..."}}'   # focus: intent | decision | branch
```

## Working on the app or the plugin itself

Internals and invariants (draft forest builder, shelf/section layout, Map radial layout + fit/zoom,
sync guard, reseed + headless test recipe): `references/app-internals.md`.

- **Rebuild the app:** `cd obsidian-vault/PRJTS/LivingPlans && node --check src/app.js && python3 build.py`
  → `app/index.html`. The server reads that file per request, so UI changes need no restart.
- **Server changes** (`server/*.py`): `systemctl --user restart livingplans.service`, then
  `curl -s http://127.0.0.1:8790/api/health`. Logs: `journalctl --user -u livingplans -n 50`.
- **Publishing:** copy the changed files into `/home/ubuntu/living-plans/` (index.html, src/,
  server/, hermes-plugin/, hermes-skill/, docs/, README.md), commit on `main`, push with the
  kornava token (`GIT_ASKPASS=…/gh_askpass.sh git -c credential.helper= push origin main`; see the
  `github-auth` skill). Pages rebuilds in ~30–90 s — grep the live page for a marker only the new
  build has (and compare its checksum with `app/index.html`) before calling it live. Mac copy: `scp app/index.html
  saif@100.83.148.118:Documents/LivingPlans/index.html`. If the Mac does not answer (asleep, or
  the desktop app is not connected), finish with the server + Pages live and say the local copy
  was skipped — the preview pane loads from the server, so a reload already serves the new build.
- **Reseeding — close every client of the origin first.** Any open tab (Safari, the preview
  pane, a headless test tab) holding old `S.plans` re-uploads it within its 9 s poll as soon as
  the server is empty, undoing the wipe; a tab that booted before its storage was cleared pushes
  first too. Recipe: close all clients at the server origin (on the Mac `pkill -x Safari`),
  `rm -f ~/.hermes/profiles/projects/workspace/livingplans/plans.db*`, `systemctl --user restart
  livingplans.service`, then load the app from a browser storage that never saw the app (an
  isolated browser session) so the 4 seed plans upload once. Verify with
  `curl -s http://127.0.0.1:8790/api/plans` before reopening the owner's tab. (The pull's
  exact-subset guard applies **only to the first pull after a page boot** (`SYNC.firstPull`); after
  that a smaller server is a deletion from another device and must be adopted — an unconditional
  guard resurrects plans deleted in another client. The DB holds the owner's real drafts: never
  wipe it during testing — draft your own test plan and delete only that id, after closing your
  test tab.)
- **Version the storage key** when the seed/format changes (current key `livingplans.v4`),
  otherwise old browser data hides the new examples.
- **DeepSeek shape:** structured calls use `thinking: {"type":"disabled"}` + JSON mode; session
  drafts read up to ~26 000 chars per session and ~66 000 total, `max_tokens` 6000, server timeout
  180 s, client timeout 260 s. The deep scan (`/api/sessions/scan`) is the opposite:
  `thinking: {"type":"enabled"}` + `reasoning_effort: "high"` (the reply carries
  `reasoning_content` beside `content`), per-session digests cached in `kv`, evidence (counts,
  span) computed server-side, fingerprint cache `scan:v1:<query>`; `refresh:true` forces a new
  pass, `max_tokens` 6000. **Thinking-enabled answers occasionally return malformed or truncated
  JSON** — keep `parse_json_loose` tolerant (`strict=False` for raw newlines, trailing-comma
  cleanup, balanced-brace extraction) and keep the one clean retry with `thinking: disabled`
  inside `deepseek()`; a scan must never surface "The answer was not valid JSON." without that
  retry having run.
- **Scoped check internals:** `plan_for_ai(p, focus)` → `_focused_plan_text(p, focus)` sends only the
  focus's keys (plus goal, limits and existing findings on it) with a FOCUS line; findings outside
  the focus are dropped because they are absent from the returned keymap, and `recheck_plan(...,
  focus)` filters local rules via `_finding_in_focus`. Both keymaps (`plan_for_ai` server and
  `planForAI` JS) must contain `intent` (`{"type":"intent","id":p.id}`) — without it AI findings
  aimed at the goal are silently dropped. The JS local fallback mirrors focus mode in
  `planForAI(p, focus)` / `focusedPlanForAI` / `runPass(p, {focus})`.
- **Plugin:** one tool (`living_plans`) in `plugins/living-plans/__init__.py` (legacy
  `register(ctx)`); after editing it, `cd` there and run `hermes plugins doctor . --ci`.

### Design rules the owner has set for the UI (keep them when touching the app)

- No numbering or status words on cards ("Decision 1 / 2 / 3" was called useless); a closed path
  is simply gray, with a stop card that gives the reason.
- A path's name is text on the wire, not a header box — a new path is one card, not two boxes.
- The fork `+` sits on the **bottom edge** of the card, where the branch appears; every rejected
  option carries a fork `+`. A path forked from the goal is added from the end of the tree
  (`Add a path from the goal`); an add-path control never sits between the goal and the spine — a
  hero `＋ Parallel path` pill there read as the main path's own label and was moved.
- **The main path always renders first and without interruption.** A centred header
  (`Main path · steps that depend on the one above`) opens the tree, then the spine. Serial only
  when the step depends on the previous one; otherwise a parallel path.
  - Fork groups of **1–2 paths** stay inline in a 2-slot shelf under their step (trunk through the
    gutter, dashed frame + caption `N parallel paths · forked at this step` when 2).
  - The goal's forks and any group **larger than 2** become sections **after the spine**: header
    (`Parallel paths from the goal · independent of the main path` / `Parallel paths forked at
    “<step>” · N paths`), a 2-column grid centred on the trunk, a rail bus with tap dots feeding
    each row, a single path centred. Never lay forked columns above or between main-path cards —
    that buried the spine under a wall of branches (the "total mess" review).
  - A branch's wire label is hidden when it equals its first card's title (no duplicate heading).
  - Every item placed inside `#tree` needs `position:absolute` — a header element without it
    ignores `style.top` and renders at the top of the tree in normal flow.
- **The Map view is the default** (`S.ui.planView` = `map` | `plan`, toggled in the top bar,
  remembered per browser). The intent is a central disc (goal + ≤ 3 single-line limit pills, the
  rest as `+N`, full text on hover). Decisions are compact **title cards** (date + finding chip +
  title; the why is the card tooltip and the inspector) — paragraph cards on the map are
  unreadable at fit scale. Root paths radiate as spokes around the disc; a dependent step continues
  straight out from its parent; parallel forks fan around their parent; a closed path is dashed
  grey and ends in a stop chip carrying the **full** reason (+ `inferred` pill when deduced). A
  date shared by ≥60% of nodes is hidden (drafts are all one day). `− Fit +`, ⌘/ctrl-wheel and
  drag-pan zoom; the map opens fitted to the stage. A plan whose root is one chain fans above the
  disc — that is the data's shape, not a layout bug: flatten the draft, do not move the disc.
- The Challenger can flag a rejected option (amber `✦` chip, pulse when fresh); findings target
  intent / decision / branch / option.
- Copy uses the owner's words — no decorative adjectives or mood words the owner never used (one specific mood word is banned app-wide and scrubbed from every string; never reintroduce it from old sessions). When nothing was found, say literally **"nothing new"**, never a mood word.
- A check triggered from one item answers **in that item's panel** (inline note under Challenger + toast) — never open the plan-wide popup or results sheet for a scoped check.
- Verify before calling it done — and **walk the owner's own path through the UI, not only the
  API.** `node --check src/app.js && python3 build.py`, then headless Chromium at 1440: click the
  real buttons the owner named (Draft from sessions → Scan all sessions → pick topic → Draft the
  plan), wait for the plan to open, and look at what he sees FIRST — the top viewport — then the
  whole tree at DPR 1 (downscaled full-page shots hide contrast problems), plus a geometry pass
  that flags overlapping cards and an empty `window.__errs`. A valid JSON draft says nothing about
  what the tree looks like: an early draft drew goal-forked columns above the main path and read
  as a wall of branches. When the owner reports a plan looks wrong, read HIS plans
  (`GET /api/plans`) and render one — his draft is the reproduction. In headless tests: set inputs
  through the native value setter + dispatch `input` (`el.value = …` never reaches `draft`), wait
  ~3 s after load so the seed finishes saving before acting, and load a deep link as a full page
  (`index.html#/plan/<id>`) — changing only the hash in an open tab does not switch plans. After
  `Emulation.setDeviceMetricsOverride`, dispatch `window.dispatchEvent(new Event('resize'))` — the
  fit scale recomputes on resize and emulation does not reliably fire it. Check the Map with the
  geometry probe (pairwise card boxes; rect-vs-disc as a circle, not an AABB; no `NaN` in
  `#mapWires path` `d`), and review it with a demanding design-director vision pass at DPR 1 for
  legibility and whole-map for composition, giving the reviewer the fit-scale % so tiny text is not
  mistaken for a style choice. Act on the concrete defects it names (faint wires, disc clutter,
  repeated dates, cramped fans) and re-shoot.

### Draft & scan prompt rules (standing owner preferences — full text in references/prompt-rules.md)

- **The owner is the point of view.** Drafts and scan topics record what the OWNER wants, decided,
  rejected and assumes, in their own words; the assistant is context only — its suggestions count
  only where the owner accepted or acted on them. Never put assistant process (tool runs, file
  names, commands, code details, suggestions the owner ignored) into a plan, and never include
  anything the owner would not understand or never said. Deduce the direction the owner is heading.
- **Parallel by default — the model states dependencies, the code builds the tree.** Draft output
  is ONE flat `decisions[]` list in time order; each decision carries `after`: 0 when it is
  independent (the normal case — most choices are) or the 1-based index of the earlier decision it
  truly depends on. Never give the model a "main path" slot: it puts everything it considers core
  there and serialises chronological choices. The builder (`build_plan_from_ai` / `buildPlanFromAI`)
  computes the forest — main path = deepest chain (ties → earliest root), every other root/child a
  parallel path forked at `@goal` or at the main step it hangs from; `branches[]` is only for
  dropped routes, closed only with the owner's real `closedReason` (no placeholder "Closed."),
  drafts dated from the latest source session. Prompt rule: 70%+ of decisions have `after: 0`; if
  the dependency cannot be said in one short clause, write 0. The owner reviews drafts for this:
  a spine of five serial decisions reads as wrong. Full schema + caps: `references/prompt-rules.md`;
  builder / layout / sync internals: `references/app-internals.md`.
- **Plain English, no length or language settings** — the modal has neither; never ask.
- Decisions are the owner's choices or clearly-taken positions: title 2–7 words (verb-first when
  it is an action), `why` one plain sentence in the owner's terms, rejected options include good
  ones seriously weighed, and a route tried and dropped is a closed branch with the owner's reason.
- The same rules live in the server prompt (`lp_core._draft_system()`) and the browser-local
  fallback prompt in `src/app.js` — edit both together.

## Rules

- Always give the deep link `http://100.127.94.46:8790/#/plan/<id>` and open it with
  `desktop_preview(action="open", url=…)` when the owner wants to look; to be sure it rendered,
  open the same URL in Safari on the Mac over Tailscale.
- The Challenger stays quiet unless something could change a decision — quiet is a correct answer.
- Never paste the DeepSeek key into chat, files or plans; the server reads it from the profile `.env`.
- Example plans are seeds (`p-app`, `p-bots`, `p-trip`, `p-run`); real drafts get ids like `p-a1b2c3d4e5`.

## Reading between the lines (what the drafter infers)

- **Parallel by default.** Features, fixes and aspects of one product are siblings, not a chain: the
  draft prompt asks for `after: 0` on 85%+ of decisions, says *features/aspects of one product are
  siblings, never a chain* and adds the self-check *could this decision have been made even if the
  earlier decision had gone the other way? If yes → 0*. Without that wording the model chains four
  to six features behind the first one. If a plan comes back with a long main path, re-draft or fix
  the `forkDecisionId` yourself with `save`.
- **Abandoned routes are inferred.** When the sessions show the owner asked about an option (a host, a
  tool, a price, a supplier) and then moved on without saying why, the drafter adds a **closed branch**
  with `inferred: true` and a `closedReason` that is an observation with a date, e.g. *"Asked about
  Cloudflare Pages on 10 Nov, then chose GitHub Pages the same day and never came back to it. No reason
  was given."* Never mark an owner-stated reason as inferred, and never invent a drop. Tell the owner
  which closed paths are inferred (they show an *inferred* pill and the path panel says so), so they
  can reopen or correct them. **The prompt needs the worked example, not just the field:** a rule
  describing `inferred` alone produced no inferred branches on a transcript that clearly showed the
  drop; the Cloudflare→GitHub example in `_draft_system()` (and the JS fallback prompt) is what
  makes the model emit it — re-test on a synthetic transcript after any prompt edit and assert a
  branch comes back with `inferred: true`. `inferred` is carried by both builders, kept by
  `normalize()`, and marked `[inferred by the drafter …]` in `plan_for_ai` for the Challenger.
- **The Map is the default view** (`/#/plan/<id>`): the intent is a central disc, parallel paths are
  spokes, dependent steps continue outward, closed paths are dashed with the reason. The Plan toggle
  keeps the top-down reading view. `− Fit +` / ⌘-wheel zooms, drag pans.

## v7 notes (what changed in the app)

- **One word is banned app-wide.** Data, prompts, session text sent to the model, docs and the DB are
  scrubbed of it; never reintroduce it from old transcripts. If a draft or finding ever contains it,
  that is a bug — scrub and report.
- **Drafting is two-pass.** The server reads whole sessions (up to 300k chars), extracts choices per
  ~20k slice in parallel (cached), then synthesises one plan. Long sessions no longer lose their
  second half. Dependencies are not forced either way: naming / hosting / publishing / features are
  parallel; real chains only where a choice presupposes an earlier outcome.
- **Challenger rules:** only (a) a concrete better alternative, (b) a broken assumption with a fact,
  (c) a closed path worth reopening. No "add a test", no scope cuts, no compromises, no wording or
  naming advice. Edits to the goal, limits or a decision auto-trigger a background change review
  (`POST /api/plans/change {id, summary}`); the result is 0–2 findings on *other* items.
- **AI suggestions in the map are temporary** (`POST /api/ai/continue {id, mode:'serial'|'parallel',
  focus}`) — nothing is saved until the owner presses Keep.
- **Master plans** (`master: true`, `members: [planId]`) show linked plans as coloured hubs around a
  master intent; editing a member's node edits that member plan.
- **Deleting a decision** keeps the rest of its path and re-forks paths that forked from it; Undo
  restores the plan.
