<!-- template: spec v4 -->
# Parts nobody reaches work again, or go (#1438)

Feature: four loops reach someone again; four unused parts go.
Targets: none (no screen changes)
Goal: work trickster records comes back to someone who can act on it.
Concepts: problem open loop; design stale-while-revalidate; implementation background refresh; code `scripts/hooks/welcome.js`, `scripts/story/roles-due.js`
What it is: a session start that shows its news, and fewer parts.
Why: the start check is cut off silently, the closing jobs never run, two counts read facts nobody writes.
How it works for you: news shows at the start; old GitHub news says its age.
What changes: nothing waits for you unseen, and there is less to carry.
Who: every session of every project.
Use case: a recorded thing never reaches anyone.
Reuse: `hooks/setup-runner.js` pattern with `lib/background.js`; `orchestrate.js` `gather`, `leftOut`; `roles-due.js` rows; `route.js:rounds`; `lessons.js`, `lanes/test-offer.js`, `ship/cleanup.js`; `REPAIRS` of `lib/migrations.js`.
Not included: new review roles; a new long-running process; the hotfix for "an idea is discussed first"; Codex reviews (own story).

## Use cases
- The owner opens a session and sees failed hooks and forgotten work at once → Spec value 1
- GitHub is slow or down at a start, and the session says what was not checked → Spec value 5
- 20 merges went by, and the closing jobs are asked for → Spec value 2
- A night ends, and learning runs without being remembered → Spec value 6
- A story's time estimate and fix round come from what is recorded → Spec value 7
- A project that set a removed part updates without a refused config → Spec value 8

## User journeys
First and daily:
- 1. A session starts. 2. Local news and the saved GitHub news with its age show. 3. A child refreshes it. → test: start-check
- 1. 20 merges pass. 2. The view says the closing jobs are due. 3. `story closing` runs them and records it. → test: closing-jobs
Failure and recovery: 1. GitHub unreadable or the child stopped → "not checked" or the older result with its age. → test: start-check
Another person or machine: none: same as First and daily above.
Leaving and off: 1. `trickster update` drops removed keys and says what it dropped. → test: removed-parts

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Session start check | 3 |
| B | Closing jobs every 20 merges | 3 |
| C | All due lines, learning at night | 2 |
| D | Estimates and fix rounds from verdicts | 2 |
| E | Remove four parts and repair configs | 5 |

## Spec values
1. The owner, 27-12, how much the check at session start may hold them up: "Not at all": local news at once; GitHub news from the last saved result with its age, refreshed in the background.
2. The owner, 27-12: the closing jobs (lessons, clean-up, test audit offer) come "Every 20 merges".
3. The owner, 27-12, assess this story: "No".
4. The owner's picks: connect the session start check, closing jobs, learning, time estimates and fix-round count; remove cloud builds, tracker agent, agent trap queue, "was it really used" list. One branch, one merge.
5. A stopped or missing GitHub read says "GitHub not checked" in one line.
6. Learning is a step of the night run; every due line shows.
7. Fix rounds and estimates derive from `verdict`, `approved`, `shipped` facts.
8. Every loop names who receives its line and what happens when nobody acts.
9. 20 is the default of `work.profiles.<name>.closingMerges` (0: off), as every tunable value is a knob.

## The design

### A. Session start

| Piece | Change |
|---|---|
| Live, in `welcome.js` | view and next steps as today; adds `processWarnings` (failed hooks) and `look-back` lines |
| Removed | the live `story orchestrate --no-status` probe, `orchestrateTimeout` |
| New `scripts/story/github-seen.js` | `save(store)`, `read(store)` over `<state>/github-seen.json` `{ at, lines: [{ story, text }] }` |
| Lines saved | `leftOut` findings, unlinked issues, story-check break count |
| Writers | every full `orchestrate`; `story orchestrate --github`, started detached by `welcome.js` |
| `--github` | reads only: no coordinator lock, no look-back, no check snapshot; ends itself after 120 s |

| Saved result | Session shows |
|---|---|
| under 24 h | `GitHub as of <age>:` and its lines; a line whose story has a newer fact is dropped |
| 24 h or older, none, or unreadable | `GitHub not checked (last read <age or never>): trickster story orchestrate` |
| last read found nothing | `GitHub as of <age>: nothing left out then` |

The old probe's other lines stay with the full `orchestrate`.

### B. Closing jobs

| Question | Answer |
|---|---|
| Opens | distinct PRs of work `merged` facts since the last `closing-done` fact reach `closingMerges` |
| Who receives | the view's line `Due: closing jobs (<n> merges since <dd-mm>): trickster story closing` |
| What runs | `story closing`: `story lessons`; the test audit offer; the cleanup sweep (its first-sweep rule kept); one line "start the two lens reviews"; then `closing-done` |
| Unattended or agent | agent: refused. Night, Away: lessons only, no offer or removal; `closing-done` not recorded |
| A step fails, or nobody acts | no `closing-done`; the line stays, its count rising |
| Test offer ignored | gone until checks get slower again (today's baseline rule) |

- "Line reached" keeps the next-stretch question, track offers and the tidy-up of stories; its `cleanup`, test offer and traps flush go.
- The GitHub issue intake arrives through A's unlinked-issue lines.
- Lens reviews and recap stay at the end of a night or Away block (`modes.md`).

### C. Learning and due lines

| Change | Where |
|---|---|
| `dueLine` becomes `dueLines`: all due rows, longest overdue first | `roles-due.js`, `cli-status.js` |
| Night end: learn (skill `session-end`, step 6) before the recap | `skills/orchestrate/modes.md` |
| Receives | the night's report; nobody acts: the Due line stays |

### D. Estimates and fix rounds

| Value | From |
|---|---|
| Fix rounds of a story | `route.js:rounds(facts, steps, log).changes` |
| Share of stories needing fixes | built stories with a verdict that have at least one CHANGES round |
| Phase `merge` | the later of first `approved` and first `shipped` before `merged`, to `merged`; default 15 min |
| Phases `checks`, `ship wait` | removed (`queued` has 0 facts) |

- Receives: whoever reads `trickster next`, the plan or "Line reached". Nobody acts: nothing is asked.

### E. What goes

| Part | Files and code | Texts | Tests |
|---|---|---|---|
| Cloud builds | `story/cloud.js`; `--cloud` in `cli-cards.js`; `cloudRules`; `watcher.js` cloud pass | `job-card.md` `## Cloud build` | `cloud-return.test.js` |
| Tracker agent | `agents/tracker.md`; `config-work.js` `SHIPPED`; `band/rows.mjs`; `workflow-map-others.js` | `list.md`, `agent-reports.md` | agent lists and role samples (table below) |
| Trap queue | `lib/traps.js`; `bin/trickster.js`, `usage.js`, `config.js` `traps`; `orchestrate.js` line; `fact-guard.js`, `call-log.js` `traps flush` | `playbook-loop.md`, `playbook-homes.md`, `batch.md`, `README.md` | `switch-part-d-traps.test.js` |
| "Really used" | `story/first-use.js`; calls in `store.js`, `watcher.js`; route and action `first-use`; `cli.js` `fact <id> first-use` | none found | `card-readers.test.js`, three cases |

- Kept: rule `agent-traps`; the job card's "First real run" row (the one real run stays a rule).
- Kept: fact kinds `cloud-done`, `first-use`, so old logs read (234 `first-use` here).
- A mistake two agents made (trickster's own repository): the line goes into `rules/agent-traps.md` in the fix's PR.

Repair, run by every update (`REPAIRS`, no format step):

| Found | Done |
|---|---|
| config `traps` | key dropped; the project's traps file stays |
| `work.profiles.*.agents.tracker`, config or clone setting | dropped, said in one line |
| `cloud: true` entries in `agents-active.json` | dropped |
| queued lines in `traps-pending.jsonl` | notice with their count and path; file kept |

Other projects: `dead-zones-data.md`. None found uses a removed part; friends' projects cannot be read.

## Touches
**Files and callers**: `welcome.js` (hook SessionStart); `orchestrate.js` (CLI); new `github-seen.js`; `roles-due.js` (`cli-status.js`, `doctor.js`); `cli.js` (`closing`, `--github`); `facts.js` (`closing-done`, story-less); `config-work.js` (`closingMerges`); `estimates.js` (`cli-more.js`, `needs-you.js`, `next-start.js`, `planner.js`); `next.js`; `batch.md`, `modes.md`, `session-end`, `test-audit`, `prompt-reader.md`; E's rows; `docs/changes/a-1438-dead-zones.md`.
One answer: what did GitHub last say → `scripts/story/github-seen.js:read`; asked by `welcome.js`.
One answer: how many fix rounds → `scripts/story/route.js:rounds`; asked by `next.js`, `estimates.js`, the round cap (`agent-gates.js`).
One answer: how many merges since the closing jobs → `scripts/story/roles-due.js:mergesSince`; asked by the Due row and `story closing`.
One answer: what is due → `scripts/story/roles-due.js:dueLines`; asked by `cli-status.js` (view and welcome).
**Gone or changed**: gone `cloud.js, --cloud, tracker, traps verb, traps.file, first-use route and verb, orchestrateTimeout` (E, A); changed `welcome output, Due line, estimate phases` (A, C, D)
**Old tests**: `dead-zones-data.md`
**Lanes**: as `check` selects.
**Build items**: 15.
**In flight**:

| Story | Clash | Order |
|---|---|---|
| #1415 night by the hour | declares `orchestrate.js`, `scripts/` | this first or merge main; its night steps and C meet in `modes.md` |
| #1288 red main (PR 728) | `cli.js`, `agents-cli.js` | second merges main |
| #1427 split big stories | declares `next.js` | second merges main |

## Alternatives and non-goals
| Part | Option | Verdict |
|---|---|---|
| A | longer timeout | refused: a full run took 22.6 s idle, the hook has 15 s |
| A | local lines only, GitHub "not checked" | refused: no GitHub finding ever reaches a start |
| A | saved result with age, filtered by newer facts | taken |
| B | keep "Line reached", count merged stories into it | refused: hangs on one moment again |
| B | own Due row, one command | taken |
| D | write `fixes`, `queued` again | refused: derived on read instead |

Spike: A, 3 timings on the real records → full run 22.6 s (one run); GitHub reads 5.2 to 7.1 s, local view 3.9 to 4.1 s; live part stays about that. 
Spike: A, a saved result shown as current, against 18 session starts of 21 days → wrong: 14 of 17 gaps had a build, ship or merge (median gap 23 h); change: age, 24 h limit, newer-fact filter, refresh also by every full run. The filter itself: not tried (no saved file exists).
Spike: B, count on the real facts → 406 merged PRs in 21 days, 420 facts for 397 stories: count distinct PRs; a merge with no fact makes the line late, never early.
Spike: C → decides nothing.
Spike: D, derive on 381 built stories → 298 have a verdict (83 would count as "no fix": change, leave them out), 222 had CHANGES, rounds median 2, max 12; `fixes` has 11 facts, last 29-11; `shipped` came before `approved` 526 of 662 times: change, no span from approved to shipped.
Spike: E, "unused" checked on other projects' configs and facts → 0 wrong found, friends' projects not readable: the repair drops keys instead of refusing them.

## Design probe
Uncovered: a day-only stretch under 20 merges runs no closing job → Not included
General form: a Due row with a fact that closes it; any later periodic job is one more row.
Wins: failed hooks seen at the next start; later jobs need no new moment.
Cost: one background GitHub read per session start; one command per 20 merges.
Changeability: the rows of `roles-due.js`; the number is a knob.
Loop: each part's table names receiver and "nobody acts"; the Due line stays until closed.

## Rollout
- Old pinned copy: reads the repaired config (removed keys were optional), ignores `closing-done` and `github-seen.json`.
- A config that sets `closingMerges` is refused by an older copy: set it only after the update.
- Undo: revert; keys come back from git or `trickster settings`.

## Contract
| Surface | Change |
|---|---|
| `story orchestrate --github`, `story closing` | new |
| `work.profiles.<name>.closingMerges` | new, default 20 |
| `traps add\|flush`, `card brief --cloud`, `fact <id> first-use`, `/api/story/<id>/first-use` | removed |
| `traps.file`, `agents.tracker` | removed, repaired |
| Session-start lines `GitHub as of …`, `GitHub not checked …` | new |

## Test plan
Journey start-check (test/story/start-check.test.js):
  1. A start with a GitHub stub that hangs → the hook returns without waiting, prints local lines and "not checked".
  2. A saved result 2 h old → shown with its age; 25 h old → only "not checked".
  3. A story of a saved line gets a newer fact, or is removed → that line is not shown.
  4. A broken or half-written file → "not checked (never)".
  5. Two starts at once, or a slow older read ending last → one whole file, the newer `at` kept.
  6. `--github` while a full `orchestrate` runs → both succeed; no look-back fact, no snapshot written.
  7. GitHub unreadable → the older file stays. A failed hook fact shows with no GitHub at all.
Journey closing-jobs (test/story/roles-due.test.js):
  1. 19 PRs → no line; 20 → line; two facts of one PR count once; `closingMerges` 0 → never.
  2. `story closing` → the three outputs and `closing-done`; the count restarts.
  3. Refused: an agent → told why, nothing recorded. Night or Away → lessons only, nothing recorded.
  4. A step throws → the line stays. Run twice at once → one removes, no error from the other.
  5. Retro, docs and learn due together → all lines, in the view and in the welcome.
Journey removed-parts (test/install/removed-parts.test.js):
  1. Update with `traps` and `agents.tracker` in config and clone settings → dropped, said once; second run changes nothing.
  2. Queued trap lines and a cloud entry → notice, file kept; entry gone.
  3. A facts log holding `cloud-done` and `first-use` → reads with no warning.
Rules (unit tests):
- Estimates on facts with `shipped` before and after `approved`; a story with no verdict; a `codex` verdict; a forced one; under 5 samples.
- `next` and the round cap give the same round count for two reviewers on one sha.
- A facts log of 30000 lines: the welcome's new local parts take under 500 ms.
- Night end names learn (text test, `test/docs/orchestrate-skill.test.js`).

Real use: one session start on the real records after the merge; not tried.

Test files: `test/story/start-check.test.js`, `test/story/roles-due.test.js`, `test/install/removed-parts.test.js`, `test/docs/orchestrate-skill.test.js`

## Critique
Not run yet.

## Open questions
| # | Question | Recommendation |
|---|---|---|
| 1 | Lens reviews "join the single nightly review": the night-end pair of #1395, or another review? | The night-end pair; `story closing` also names it, for day-only stretches |
| 2 | 3 trap lines wait in this clone's queue: keep any? | Move the `lane-guard` and job-log lines into `rules/agent-traps.md` if still true; drop the first |

## Status
Drafted 27-12. Next: critic, then the owner's Q&A.
