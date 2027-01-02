<!-- template: module-note -->
Covers: hooks/band/, scripts/hooks/statusline.js, scripts/install/statusline.js, dashboard-src/story/, dashboard-src/checks/, dashboard-src/inbox/, scripts/dashboard/key.js, scripts/dashboard/ensure.js, scripts/dashboard/ports.js, scripts/dashboard/github-runs.js
# Screens you see

## What it does

trickster shows its work in a local dashboard, in a box above the message field and in the status line. The Board has its own page, [board](board.md); how a screen is designed and checked is [screen-work](screen-work.md).

### Main rules

1. You say yes to a drawing before a screen is built.
2. Someone other than the builder looks at the drawing and checks the built screen.
3. Nothing you can see is removed without your yes.
4. What waits for you is shown first.
5. The dashboard is dark only.

### Places

| Place | What you get | Code |
|---|---|---|
| Story window | one window over the page, from any click on a story or its address: what waits for you, then tabs Story, Documents, History | `dashboard-src/story/` |
| Quick look | right click or the menu key on a story: a read-only preview | [board](board.md) |
| Inbox | ideas as cards in the To do column; the idea's pane decides it | `dashboard-src/inbox/` |
| Checks page | what is red or running now, then earlier runs by night and day, this PC and GitHub, with logs | `dashboard-src/checks/` |
| Box above the message field (the band) | this session's agents and background commands, and buttons for questions, recap, dashboard, GitHub, end session and night | `hooks/band/` |
| Status line (opt-in) | folder, branch, context, changed lines, model; under it up to five running agents | `scripts/hooks/statusline.js` |

## Agreed values

| Concern | Behaviour | Code |
|---|---|---|
| Running agents | an agent leaves the list when it stops (also by `TaskStop`); a start no agent claimed after 5 minutes; any entry after 12 hours | `scripts/hooks/agents-status-lib.js`, `scripts/story/agent-pulse.js` |
| Plain words | the story window starts with "What it is", "Why", "How it works for you", "What changes"; a row without text is left out | `dashboard-src/story/Sections.jsx` |
| Waiting | the story window shows one block for what waits, with the Board's answer controls or a command to copy | `dashboard-src/story/Now.jsx` |
| History | by day; main points first (decisions, stage changes, verdicts, holds), everything on a switch | `dashboard-src/story/History.jsx` |
| Checks results | red first; a part on this PC and the same part on GitHub count apart; GitHub unreadable: kept rows stay and the page says so | `dashboard-src/checks/`, `scripts/dashboard/github-runs.js` |
| Band safety | it starts and stops no agent; any error in it draws nothing | `hooks/band/register.tsx` |
| Band and status line | while the band draws, the status line leaves trickster's agent rows out | `hooks/band/register.tsx` |
| Refused press | a Recap, Questions, Night status or Ask why press that is refused shows one line in the block above the message box with what to type instead, and Close; no Try again | `hooks/band/ask.tsx` |
| Band size | full or compact (the fold button); opening or paging does not push the page around | `hooks/band/draw.mjs` |
| Usual times in the band | the median of the last five good runs of a role; taking long is more than twice that and longer than each remembered run, from three runs on | `hooks/band/usual.mjs`, `hooks/band/rows.mjs` |
| Time a story took | one line in the story window, from the first agent run to the merge: how long an agent worked, what was waited for, when no agent was at work (the merge line says the same); it opens into one line a step | `dashboard-src/story/TimeTook.jsx` |
| Night button | your own Enter starts or ends a night run; a button only puts the words in the box | `hooks/band/ask.tsx` |
| Shown text | every text a screen shows is escaped; terminal escapes and direction marks are removed | `scripts/hooks/statusline.js`, `dashboard-src/` |
| Writing needs the key | reading is open on this PC; a change needs the clone's key; the page and the plain ping never hold it | `scripts/dashboard/key.js` |
| The link | `trickster dashboard --link` opens a one-time link, good for two minutes; `--new-key` refuses the old key | `scripts/dashboard/key.js`, `scripts/dashboard/key-cli.js` |
| Agents and the key | a helper agent is refused the key and both commands | `scripts/hooks/fact-guard.js` |
| Start and update | a session start starts the dashboard; an old one is replaced, outside Away, only when it is proven to be this clone's | `scripts/dashboard/ensure.js`, `scripts/dashboard/port-owner.js` |
| Ports | each project gets its own port unless `dashboard.port` sets one | `scripts/dashboard/ports.js` |
| Motion | the movements and their rules: [dashboard look](../rules/dashboard-look-board.md) | `dashboard-src/shared/motion.js` |
| Built dashboard file | the code audit leaves out exactly one built file; a second name needs the owner | `test/unit/built-file.test.js` |

## Settings

| Setting | Effect |
|---|---|
| `agentsBand: false` | no band for a project |
| `trickster setup --statusline [--replace]` | turns the status line on in this clone; yours is replaced only with `--replace` |
| `dashboard.port` | a fixed port |
| switch `dashboardStart` | `off`: a session start starts no dashboard |
| project `page` and `stage` extensions | own pages under `/x/`, own Board columns |

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- `dashboard.theme`.
- `dashboard.wip`.
- `dashboard.stageHints`.

## Data

| File in `.trickster/` | Holds |
|---|---|
| `dashboard-key` | the write key |
| `dashboard.json` | the running dashboard |
| `agents-active.json` | running agents, for the status line and dashboard |
| `github-runs.json` | GitHub's finished runs (a cache) |

## Why it is so

The terminal and the chat scroll away; one local page and one small box keep what waits for you in sight. History of each screen is in git.

## Tests

`test/dashboard/`, `hooks/band/*.test.tsx`, `test/unit/status-line.test.js`, `test/install/status-line.test.js`.

## Folded specs

The dashboard, Board, band, status line and story window specs, deleted on 28-12; git history keeps them.
