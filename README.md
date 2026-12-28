# Living Plans

**One goal, kept as a small spec and a tree of choices.**

Live app: **https://kornava.github.io/living-plans/**

![Living Plans](docs/screenshot.png)

Living Plans keeps a goal as a small spec — the **goal** and its **limits** — plus a tree of
**decisions**. Every card reads in a few seconds: the choice, a one-line why, and the options that
were rejected (*Instead of*). Full reasoning — assumptions, ignored options with reasons, findings —
is one click away. Paths fork from any earlier decision; a closed path turns gray and ends in a
small card with the reason it stopped.

A **Challenger** pass (DeepSeek) reads a plan and flags at most a couple of things that could change
a decision. It may point at a decision, a closed path — or at one of the **options you rejected** and
that now looks like the better choice: that option lights up amber on the card, and the inspector
explains why. It stays quiet unless something could change a choice.

![A full plan](docs/plan.png)

## What you can do

- **Read fast:** date + choice + one-line why + *Instead of* tags; an amber Challenger strip only
  when there is something worth saying; closed paths are simply gray.
- **Edit in place:** click a node to see why, what it assumes, what was rejected and its findings;
  edit anything. **The small + on every card starts a new path from that decision.**
- **Fork, close, reopen:** add decisions to any path, close a path with a reason, reopen it with one
  click (its reason stays as history).
- **Recheck with the Challenger** (one plan or all plans) and resolve findings.
- **Draft from your sessions** (when connected to the server): the Challenger groups your Hermes
  sessions into candidate plans, usually spanning **several sessions**, and drafts one plan from
  them — or pick the sessions yourself. Paste / text-file drafting still works.
- Search plans, export / import JSON, restore the example plans.

![Draft from your sessions](docs/sessions.png)

## Two ways to run it

### 1 · Just the file (public demo / offline)

Open the live link or `index.html`. Plans live in this browser (`localStorage`); the Challenger and
"Paste text" drafts call DeepSeek directly with a key from **Settings** (stored only in your browser).

### 2 · Your own server (the full loop, what it was built for)

`server/lp_server.py` is a tiny stdlib-only Python server that

- stores plans in SQLite (`LP_DATA_DIR`, default `~/.hermes/profiles/<profile>/workspace/livingplans`),
- keeps the DeepSeek key server-side (read from the profile `.env` — never from the browser),
- reads your Hermes sessions **read-only** from the profile's `state.db` and groups them into plan
  candidates with the LLM,
- serves the same single-file app and a JSON API (`/api/plans`, `/api/plans/recheck`,
  `/api/sessions/candidates`, `/api/ai/draft`, …).

```bash
LP_HOSTS=127.0.0.1,100.x.y.z LP_PORT=8790 python3 server/lp_server.py
# open http://<host>:8790/ — the footer says "Synced with your server"
# deep links: /#/plan/<planId>   inbox: /#/inbox
```

The app detects the server on its own origin → plans sync across devices (debounced upsert, poll
every 9 s); "From your sessions" gets its own tab in the draft modal. Opened from GitHub Pages it
stays local-first; paste a server URL in **Settings → Living plans server** to connect.

## Hermes integration

| Folder | What |
|---|---|
| `hermes-plugin/` | Hermes plugin `living-plans` — one tool, `living_plans(action=…)`: `list`, `get`, `save`, `recheck`, `sessions`, `candidates`, `draft`, `url` |
| `hermes-skill/SKILL.md` | The procedure for the agent: candidates → confirm cluster → draft (all sessions of the cluster in one call) → open the deep link in the preview pane → optional Challenger pass |

Drop `hermes-plugin/` into `<hermes profile>/plugins/living-plans/` and enable it; install the skill
under `skills/`. The agent then turns a conversation (or several) into a plan by calling the same
API the web app uses — no copy-paste.

## Example plans

1. **Build the Living Plans app** — the tech choices behind this app: web app, one HTML file, browser
   storage, hand-drawn SVG tree, DeepSeek, GitHub Pages, sessions via Hermes. 7 decisions, an active
   *Server + Hermes plugin* path and a closed *Build on Obsidian Canvas* path; one rejected option
   ("A small server on the VPS") is flagged by the Challenger.
2. **AI bots for small businesses** — the owner's own example; its rejected *Telegram* option is
   flagged too.
3. **A slow trip to France in spring** · 4. **Run 5 km without stopping** — small, calm plans.

## Files

| Path | What |
|---|---|
| `index.html` | built single-file app (fonts, CSS, JS inlined) |
| `src/app.js` | state, tree layout, editors, sync, prompts |
| `src/styles.css` | all styling |
| `src/template.html` | page shell |
| `build.py` | rebuild `index.html`: `python3 build.py` |
| `server/` | Living Plans server (`lp_server.py` + `lp_core.py`) |
| `hermes-plugin/`, `hermes-skill/` | Hermes agent integration |
| `docs/` | screenshots |

## Notes

- DeepSeek calls disable deep thinking for structured tasks (`thinking: {"type": "disabled"}`) so
  findings and drafts come back fast and as clean JSON.
- A Challenger pass returns **0 to 2 findings**. "Nothing new" is a normal, quiet answer.
- Findings carry `targetType`: `intent`, `decision`, `branch` or `option` (with a 0-based
  `optionIndex` on the decision).
- No accounts. Export / import JSON is the bridge between machines.
