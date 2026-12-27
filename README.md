# Living Plans

**One goal, kept as a small spec and a tree of choices.**

Live app: **https://kornava.github.io/living-plans/**

![Living Plans](docs/screenshot.png)

Living Plans keeps a goal as a small spec — the **goal** and its **limits** — plus a tree of
**decisions**. Every decision says what was chosen, why, and what was deliberately not chosen
(*Instead of*). Paths fork from any earlier decision and run side by side; when a path closes, its
reason stays on the tree.

A **Challenger** pass reads a plan and flags at most a couple of things that could change a
decision. Flagged cards get an amber strip. A **Challenger** inbox gathers everything across plans.
It stays quiet unless something could change a choice.

![A full plan](docs/plan.png)

## What you can do

- Read a plan in a few seconds: goal, limits, each choice, its one-line why, and the *Instead of* options.
- Click any node to see the full why, its assumptions, the rejected options and its findings; edit in place.
- Fork a new path from any decision, add decisions, close a path with a reason, reopen it.
- Press **Recheck** (or run a pass from the Challenger inbox) to let the Challenger review a plan.
- **Draft from a session** — paste one or more Hermes sessions (or add `.txt`, `.md`, `.json`, `.jsonl` files)
  and get a plan: goal, decisions, ignored options, paths. Correct it in the interface.
- Search plans, export / import JSON, restore the example plans.

## Start

Open the live link above, or `index.html` from this repo. Everything is stored in your browser
(`localStorage`); there is no backend and nothing is uploaded.

### AI key (Challenger + Draft from a session)

Sidebar menu → **Settings & AI key** → paste a DeepSeek API key → **Test key** → **Save**.

- The key stays in this browser and is sent only to `api.deepseek.com`.
- Without a key the built-in checks still run (overdue assumptions, long-closed paths); the AI
  Challenger and session drafts need the key.
- A **Recheck** returns 0 to 2 findings. "Nothing new" is a normal, quiet answer.

## Files

| Path | What |
|---|---|
| `index.html` | built single-file app (fonts, CSS, JS inlined) |
| `src/app.js` | state, tree layout, editors, Challenger + session-draft prompts |
| `src/styles.css` | all styling |
| `src/template.html` | page shell |
| `src/fonts/` | Fraunces + Instrument Sans (woff2) |
| `build.py` | rebuild `index.html`: `python3 build.py` |
| `docs/` | screenshots |

## Notes

- The example plans (AI bots, a spring trip, running 5 km) are local samples; **Restore example
  plans** in the menu resets them.
- DeepSeek calls disable deep thinking for structured tasks so findings and drafts come back fast
  and as clean JSON.
- No accounts, no sharing yet — export / import JSON is the bridge.
