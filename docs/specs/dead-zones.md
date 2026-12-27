<!-- template: spec v4 -->
# Parts of trickster nobody reaches go (#1438)

Feature: seven unused parts go; the closing jobs run at the night's end.
Targets: none (no screen changes)
Goal: less to carry, and the learning jobs run.
Concepts: problem dead code, open loop; implementation config repair; code `REPAIRS` in `scripts/lib/migrations.js`
What it is: a smaller trickster whose nights end with its learning jobs.
Why: seven parts are barely or never used, and jobs wait for a moment that rarely comes.
How it works for you: a night ends with issue intake, learning and lessons; session start no longer asks GitHub for news.
What changes: about 900 lines less, and estimates without invented phases.
Who: every project.
Use case: a part nobody reaches still costs reading, tests and time.
Reuse: `config-work.js:REPAIR_ISOLATION`, extended to `traps` and `agents.tracker`; the night's end in `modes.md`.
Rule: a part nobody reached in the last weeks is deleted; a job without its own moment joins one that already happens.

## Use cases
- A project that set `traps` or `agents.tracker` updates and its config is still accepted → Spec value 3
- A night ends, and intake, learning and lessons run → Spec value 2

## User journeys
First and daily: 1. A session starts, with no probe. 2. A night ends, and the jobs run. → test: removed-parts
Failure and recovery: none: nothing new runs, so nothing new fails
Another person or machine: none: same as First and daily above
Leaving and off: `trickster update` drops the two removed keys and says so → test: removed-parts

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | What nobody reaches goes | 4 |

## Spec values
1. The user, 27-12: "delete all seven unused parts (GitHub news at start, cloud builds, tracker agent, trap queue, really used, test audit offer, fix-round count)".
2. The user, 27-12: "closing jobs run at the end of each night, one sentence, no counter, no setting".
3. No new mechanism, value or setting.

## Touches
**Build items**: 4, each with its tests and texts.
1. Remove, plus one `REPAIRS` step (config and clone settings: drops `traps`, `agents.tracker`; a second run does nothing).
   - Cloud builds: `cloud.js`, `--cloud`, `cloudRules`, the pass at `watcher.js:138`, the step at `sync.js:46`, `job-card.md`.
   - Tracker agent: `agents/tracker.md`, `config-work.js` `SHIPPED`, `band/rows.mjs`, `workflow-map-others.js`, `list.md`, `agent-reports.md`.
   - Trap queue: `lib/traps.js`, its verb, key and texts, `orchestrate.js:210`, `call-log.js`, `checks/short-path.js:62`. In `fact-guard.js:63,80` only its words go (Away, git config, owner-command checks stay). Its 3 waiting lines move by hand to rule `agent-traps`.
   - "Really used": `first-use.js:40` and its callers, the dashboard route and action, the CLI value.
2. Remove the GitHub probe at session start (`welcome.js:101`) and `lanes/test-offer.js`; skill `test-audit` stays on request.
3. Estimates keep tests, build, review, merge; merge counts from `approved`, not `shipped`. The fix-round line goes (`next.js:110`, `workflow-lines.js:43`).
4. Texts: `modes.md:66`, the night's end runs `story orchestrate`, issue intake, learn and lessons, then the lens pair. `batch.md` and `orchestrate/SKILL.md:19-20` stop tying intake, learn and lessons to "Line reached".

**Stays**: fact kinds `first-use`, `cloud-done`; the `--no-status` flag; readers that skip a `cloud: true` entry. `doctor` already names unlinked issues (`bin/trickster.js:79`); a full `story orchestrate` still prints the probe's other lines.
**Gone or changed**: gone `--cloud`, `traps` verb and key, `agents.tracker`, `first-use` route and verb (A); changed session-start output, estimate phases (A)
**Old tests**:

| Test file (`test/`) | Do | What | Part |
|---|---|---|---|
| `story/cloud-return`, `lib/switch-part-d-traps`, `story/test-audit-offer`, `lib/load-safe` (probe case) | drop | part gone | A |
| `story/changelog-fragments`, `-rules`, `unit/git-address-guard`, `unit/card-readers`, `unit/no-password-shown`, `lib/switch-part-d-away`, `story/owner-verbs` | update | `cloud.js` (`statusOnly`), `first-use`, `traps` | A |
| `unit/agents-per-profile`, `unit/agents-band*`, `unit/status-line`, `hooks/band/section-progress.test.tsx`, `install/fast-hooks-count`, `story/watch-and-learn`, `docs/phase4b-docs*`, `docs/fewer-tokens` | update | no `tracker`, no `traps` command | A |
| `story/status-readers`, `story/drift-lines`, `unit/issue-intake`, `unit/title-first`, `unit/workflow-wired-in`, `helpers/legacy-phase3-2.js:200-212` | update | no probe; new phases | A |

**Lanes**: as `check` selects.
**In flight**: build after #1477 (`list.md`, team playbook). #1415 uses `storyEstimate`: whichever lands second rechecks its totals. Old specs (`cloud-return.md`) are left to #927.

## Alternatives and non-goals
- Refused: repairing the parts with new mechanisms.
- Left out: failed-hook lines at start, due lines all at once, closing jobs every 20 merges and its setting, `github-seen.js`, `--github`, `story closing`, `closing-done`, `closingMerges`.

## Design probe
Uncovered: day-only work ends no night, so no closing jobs run → Not included
General form: a job without its own moment joins one that already happens.
Wins: about 900 lines less; intake and learning get a moment.
Cost: a few minutes per night; no new CI time.
Changeability: the night's end in `modes.md`.
Loop: the night's end opens and closes the jobs; a skipped night leaves the `Due:` line; `doctor` shows unlinked issues.

## Rollout
- The pinned copy reads the repaired config, as both keys are optional. No format step; undo by revert.

## Contract
- Removed: `traps add|flush`, `traps.file`, `agents.tracker`, `card brief --cloud`, `fact <id> first-use`, `/api/story/<id>/first-use`, the probe's session-start lines.
- Kept: `story orchestrate --no-status`, both fact kinds.

## Test plan
Journey removed-parts (`test/install/removed-parts.test.js`):
  1. Update with `traps` and `agents.tracker` set → both dropped, said once; a second run changes nothing.
  2. A facts log with `cloud-done` and `first-use` → reads with no warning.
  3. A session start → view and next steps; no `story orchestrate` runs.
Rules (unit tests): estimate phases and total, merge from `approved`; the night-end sentence.
Test files: `test/install/removed-parts.test.js`, `test/helpers/legacy-phase3-2.js`, `test/docs/orchestrate-skill.test.js`

## Critique
spec-reviewer 27-12 at `f3a6434b8`, 8 findings, all taken:
- Start probe, closing-job design, test audit offer: delete → Spec value 1, 2
- Failed-hook lines, all due lines at once: leave out → Spec value 3
- Learning, lessons, intake: text only → Spec value 2
- Estimates lose phases, fix-round count goes → Spec value 1
- Cloud builds, tracker, trap queue, "really used": delete, one repair only → Spec value 1, 3

## Open questions
| Question | Recommendation |
|---|---|
| Rule `agent-traps` ships to every project, and one waiting line names a trickster test file. How is it moved? | Fold it into the `new test file` trap ("`git add` it before a check that reads git's files"); move the other two in neutral words, under the 6 KB limit |

## Status
Rewritten 27-12 after the critique and the agreed cut. Next: build. Not tried: friends' projects; whether a night follows its end steps.
