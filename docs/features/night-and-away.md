# Away
Covers: scripts/lib/workflow-mode.js, scripts/story/night-status.js, scripts/story/needs-you.js

One way to work while you are gone, and how much runs at once. Its rules: skill `orchestrate`, `modes.md`; the steps:
`preparation.md`, `notice.md` "Slots".

## Main rules

1. Only your typed words start, move and end Away; no time limit ends it.
2. Question rounds run only when you ask to prepare.
3. No setting or switch that protects something is loosened while you are gone.
4. A merge needs green checks, an independent approval and auto merge on.
5. At "back" you get a short report, then the open questions.

## Rules only this page holds

- The leaving offer comes on whole phrases only ("I'm off" as the whole message, "I'm afk", "going to bed", "good night"); single words such as "away" or "gn" never, a question about Away neither, nothing while Away is on (`scripts/hooks/guided-collab.js`).
- The state is `<git dir>/trickster/away.json`, written only by the chat hook; an unreadable or linked file reads as not away, with the reason (`scripts/lib/workflow-mode.js`).
- While away, merging with auto merge off, approving a lane and restarting the dashboard wait for you.
- The ready list (`trickster story orchestrate --ready`) says how many stories a usual night still lacks; while away each ready story shows the hour it should be done, or `spare`.
- Away plans stories in list order while their estimates fit `awayHours`, never one without an agreed spec (`scripts/story/needs-you.js`).
- Low priority is for agents' own work only; check, ship and merge lanes always run at normal priority.
- Unattended, a risky PR is merged only by the main conversation or trickster's own start.
- An exact line you type yourself (`set <key> <value>` for `heavySlots`, `work.*` or `modes.*`) works at once while away, unless it loosens a safety check. An agent can do neither (`scripts/settings/typed.js`).
- A looser switch typed while away is refused; "auto merge on" passes (`scripts/lib/switches.js`, `awayOk`).
- What merges: [Ship and merge](ship-and-merge.md).

## Usage limits

| Limit | Set by | Stops work |
|---|---|---|
| Weekly stop `modes.usageCap` (85), always | config, or `trickster set` for this clone | yes |
| Run limit: usage at the start plus 12.5, never past the weekly stop | computed; `, cap N` in the start phrase sets it for that run | yes |
| Day estimate, 12.5% per day since your reset | computed | never |

## Settings of how much runs

`trickster settings` shows and sets every knob under `work.profiles.normal`. A value set that way counts in this clone
only (all its worktrees); the merge gate and CI read the committed config (`scripts/lib/settings.js`).

| builders | heavy | priority | stories in flight | awayHours |
|---|---|---|---|---|
| 2 | `heavySlots` | normal | 6 | 2 |

- `builders` (0 to 8) is how many builders run, with one Codex job beside them; at 0 the conversation builds.

| Other knobs | Meaning |
|---|---|
| `builderCheck`, `builderCheckOn` | the builder's check before done, and where it runs ([checks](../checks.md)) |
| `agents.<kind>`, `codexNever`, `codexReviews` | model, effort and number per agent; what Codex takes |
| `lessonMin` | repeats before `story lessons` shows a refusal, and stories before it asks about a cause (0 off, 2 to 20) |
| `handoffDir` | where hand-offs go; a folder inside the repository |
| `uxFindings`, `recap`, `waitDays`, `cleanup` | design proposals, the recap, held stories, clean-up |

## At back

- One recap of the whole block (skill `recap`), then skill `questions`, unasked, then what comes next.
- The night report is `trickster story status` and `status.md`, no other file; `story status --away` is the short table while it runs.
