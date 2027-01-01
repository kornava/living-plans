# Living Plans

**One goal, kept as a small spec and a tree of choices.**

Live app: **https://kornava.github.io/living-plans/**

![Living Plans](docs/screenshot.png)

Living Plans keeps a goal as a small spec — the **goal** and its **limits** — plus a tree of
**decisions**. Every card reads in a few seconds: the choice, a one-line why, and the options that
were rejected (*Instead of*). Full reasoning — assumptions, ignored options with reasons, findings —
is one click away.

**A map you can read without zooming.** Warm paper canvas, a slow aurora wash, the goal in a white
glass orb, crisp decision cards, green wires, amber badges for what the Challenger wants checked. Two
views: **Map** (default, drag cards around, zoom with `− Fit +` or ⌘/ctrl-wheel) and **Outline** (read
it top to bottom). A first-run **How this works** dialog (and the `?` in the map bar) explains the
actions. **Big plans open folded:** the map keeps your line and the newest or flagged routes in view
and gathers the rest into dashed chips — **+18 more routes**, **+5 more choices** — click a chip to
open that group (it zooms in and flashes what was revealed), or press **Show all 33** to see
everything at once.
- **Stays where you put it:** scrolling and zooming are never reset — the map only moves when you move it or
  when something you just asked for (a chip, an AI suggestion) would otherwise land off-screen. The side
  panel floats over the map instead of shrinking it.
- **Closed paths can ask the Challenger:** every stopped path has a small **Can this reopen?** button. The
  Challenger answers in a sentence or two — "the reason still holds" or "worth reopening, start here" — and
  the answer lands on that path with the Reopen button beside it.

**Clear names, no jargon.** Hover or select a card and a two-row pill appears under it:
**Add next step** continues the same line; **Add another path** starts a different way from that
choice. The teal **AI** row — **Suggest next step** and **Suggest other paths** — shows temporary
cards that are not saved until you press Keep. Hover a card or a line to trace where it comes from;
drag cards to arrange the map, **Tidy** puts them back. A closed path is dashed and ends with the
reason it stopped.

A **Challenger** pass (DeepSeek) reads a plan and flags at most a couple of things that could change
a decision. It may point at a decision, a closed path — or at one of the **options you rejected** and
that now looks like the better choice: that option lights up amber on the card, and the inspector
explains why. It stays quiet unless something could change a choice.

![A full plan](docs/plan.png)

## What you can do

- **See the shape first, readable:** the **Map** shows the main line, the most recent or flagged
  routes, and a fold chip for the rest (`+18 more routes`, `+5 more choices`). Click a chip to open
  that group — the camera zooms to a readable size and the new cards flash; `Show all 33` in the bar
  opens the whole map. Clicking a card zooms to it and opens the reasoning in the side panel. Hover a
  card for its why; click the orb for the goal and its limits.
- **Read it in Outline:** date + choice + one-line why + *Instead of* chips; an amber Challenger strip
  only when there is something worth saying; closed routes are simply grey.
- **Four clear actions on every card** (hover or select): **Add next step**, **Add another path**,
  then the teal **AI** row: **Suggest next step** and **Suggest other paths**. Every rejected option
  also has its own `+` to start a new path pre-filled with it.
- **AI suggestions stay temporary:** they appear as dashed teal cards with **Keep**, **Edit** and
  **✕**, plus **Keep all / Discard all** on a bar above the map. Nothing is written until you keep.
- **Edit in place:** click a node to see why, what it assumes, what was rejected and its findings.
  **Delete a decision** from its panel (Undo is offered right after). **Drag cards** around; **Tidy**
  puts them back. An **?** button opens *How this works* any time.
- **Trace any line:** hover a card or a wire — its whole lineage lights up (where it comes from,
  where it goes), the rest dims.
- **Master plans:** in *New plan*, tick existing plans to link them under one goal. The master map
  shows each linked plan as a coloured hub with its own tree; open a card and edit it there — the
  change lands in that plan.
- **Check with the Challenger** — the button inside a decision, a route or the goal checks **only
  that one** and shows the answer inline in the panel (no popup); **Check again** in the top bar
  checks the whole plan. **To check N** opens the list of everything flagged. Resolve findings when
  they are settled.
- **Motion with a safety net:** the single-file app inlines GSAP for the entrance, layout glide,
  suggestion pop and the orb's breath — skipped when the tab is hidden or reduced motion is on.
- **Small plans stay whole:** under 12 decisions nothing is folded — the house example shows its 9
  cards and 2 closed routes at once.
- **Deep-scan your sessions:** *Draft from sessions → Scan all sessions* — DeepSeek reads **every**
  Hermes session with high reasoning and suggests the topics worth a plan, even when a topic is
  scattered across several sessions (or lives in one long session). Each topic shows its evidence:
  sessions, messages, time span, and a few tentative decisions inside. Pick one and draft — one plan
  merges all its sessions. **It also reads between the lines:** if you asked about an option and then
  dropped it without saying why, it comes back as a closed path marked *inferred*, with what was
  observed and when — easy to reopen or correct. You can also pick sessions yourself, or paste text.
- Search plans, export / import JSON, restore the example plans.

![Deep scan topics](docs/topics.png)

## Two ways to run it

### 1 · Just the file (public demo / offline)

Open the live link or `index.html`. Plans live in this browser (`localStorage`); the Challenger and
"Paste text" drafts call DeepSeek directly with a key from **Settings** (stored only in your browser).

### 2 · Your own server (the full loop, what it was built for)

`server/lp_server.py` is a tiny stdlib-only Python server that

- stores plans in SQLite (`LP_DATA_DIR`, default `~/.hermes/profiles/<profile>/workspace/livingplans`),
- keeps the DeepSeek key server-side (read from the profile `.env` — never from the browser),
- reads your Hermes sessions **read-only** from the profile's `state.db` — lists them, deep-scans
  them with high reasoning, groups topics across sessions, drafts plans from one or several,
- serves the same single-file app and a JSON API (`/api/plans`, `/api/plans/recheck`,
  `/api/sessions/scan`, `/api/sessions/list`, `/api/ai/draft`, …).

```bash
LP_HOSTS=127.0.0.1,100.x.y.z LP_PORT=8790 python3 server/lp_server.py
# open http://<host>:8790/ — the footer says "Synced with your server"
# deep links: /#/plan/<planId>   inbox: /#/inbox
```

The app detects the server on its own origin → plans sync across devices (debounced upsert, poll
every 9 s); *From your sessions* gets its own tab in the draft modal. Opened from GitHub Pages it
stays local-first; paste a server URL in **Settings → Living plans server** to connect.

## Hermes integration

| Folder | What |
|---|---|
| `hermes-plugin/` | Hermes plugin `living-plans` — one tool, `living_plans(action=…)`: `list`, `get`, `save`, `recheck`, `sessions`, `scan` (deep, high reasoning), `draft`, `url` |
| `hermes-skill/SKILL.md` | The procedure for the agent: `scan` → confirm the topic → `draft` (all sessions of the topic in one call) → open the deep link in the preview pane → optional Challenger pass |

Drop `hermes-plugin/` into `<hermes profile>/plugins/living-plans/` and enable it; install the skill
under `skills/`. The agent then turns a conversation (or several) into a plan by calling the same
API the web app uses — no copy-paste.

## Example plans

1. **Build the Living Plans app** — the tech choices behind this app: `Build it as a web app` →
   `Start with one self-contained HTML file` → `Keep plans in the browser first` (the dependent
   spine), with **4 parallel paths forked at the first step** (Own the tree · DeepSeek Challenger ·
   Hermes session drafts · closed Obsidian Canvas), **GitHub Pages** forked at step 2 and
   **Server + Hermes plugin** forked at step 3. One rejected option ("A small server on the VPS")
   is flagged by the Challenger.
2. **Build the house in Sidi Ali Ben Aoun** — a real-life plan: the chain *architect → permit →
   mason*, parallel choices around it (budget split, wall insulation, roof, solar water heater), a
   closed design–build path with its stated reason, and an **inferred** closed bank-loan path (you
   stopped asking about it and never said why).
3. **Make a living from my own products** — a **master plan** linking *Build the Living Plans app* and
   *AI bots for small businesses* into one view.
4. **AI bots for small businesses** — 6 steps, 2 paths; its rejected *Telegram* option is flagged.
5. **A slow trip to France in spring** · 6. **Run 5 km without stopping** — small plans.

## Files

| Path | What |
|---|---|
| `index.html` | built single-file app (fonts, CSS, JS inlined) |
| `src/app.js` | state, Plan tree + Map radial layout, editors, sync, prompts |
| `src/styles.css` | all styling |
| `src/template.html` | page shell |
| `build.py` | rebuild `index.html`: `python3 build.py` |
| `server/` | Living Plans server (`lp_server.py` + `lp_core.py`) |
| `hermes-plugin/`, `hermes-skill/` | Hermes agent integration |
| `docs/` | screenshots |

## Notes

- DeepSeek calls disable deep thinking for structured tasks (`thinking: {"type": "disabled"}`) so
  findings and drafts come back fast and clean; the **session scan** enables it at high effort
  (`thinking: enabled`, `reasoning_effort: high`) because it reads the whole history at once. If a
  high-reasoning answer ever comes back as broken JSON, the server tolerates newlines/trailing commas
  and retries once with thinking off.
- Drafts are always in plain English and uncapped in count (3 to 20 decisions, as many as the sessions hold) —
  there are no Language or Length settings. The draft prompt is **owner-centric**: it records what you
  decided or rejected in your own words, and ignores the assistant's process unless you adopted it.
- **Sessions are read in full.** A draft reads up to 300k characters per session, cuts it into slices
  and extracts the choices slice by slice (in parallel, cached), then merges them into one plan — so
  choices buried late in a long session are no longer missed.
- **Deleting a decision** keeps its following steps (they move up one) and re-forks any path that
  forked from it; an emptied path goes with it; Undo restores everything.
- **Drafts come out parallel, not chained.** The drafter lists every decision with its dependency
  (`after: 0` = independent — the usual case). Features or aspects of one product are siblings, not a
  chain. The app builds the tree: the main path is the one real chain, everything independent becomes
  a parallel path forked from the goal (or from the step it hangs from) — spokes around the intent on
  the Map, framed sections after the spine on the Plan.
- **Abandoned paths are inferred, not invented.** A route you looked into and then silently dropped
  becomes a closed branch with `inferred: true` and a reason that states the observation and its date
  ("Asked about Cloudflare Pages on 10 Nov, then chose GitHub Pages the same day…"). It carries an
  *inferred* badge in the app and the Challenger knows the reason was never stated.
- A Challenger pass returns **0 to 2 findings**. "Nothing new" is a normal, quiet answer.
- Findings carry `targetType`: `intent`, `decision`, `branch` or `option` (with a 0-based
  `optionIndex` on the decision).
- A branch may fork from a decision or from the goal (`forkDecisionId: "@goal"`); a branch created
  from a rejected option remembers it in `forkedFromOption`.
- No accounts. Export / import JSON is the bridge between machines.
