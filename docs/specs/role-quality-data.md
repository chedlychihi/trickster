<!-- template: spec -->
# Every role gets used: rules for the builder

Belongs to `role-quality.md`.

From the builder's read of 23-12. They fill gaps of that file; where the two differ, this one decides.

## Proof and trial

| Point | Rule |
|---|---|
| Who | the main conversation does the proof before the job card and the trial after the build; the builder does neither |
| Works means | `retro`: `report` and `page` exit 0; `docs-checker`: a pull request link or "nothing stale"; `prompt-reader`: `--apply` accepts its answer |
| Two failed tries | the fault goes on the story, the rest is built |
| Trial of the spec writer | a fresh agent gets the file's text as its brief |

## Value 1, the due line

- It is its own entry in `build`'s text (`cli-status.js`), after the `Line:` and `next:` lines, also when no line is set. "Triage line" in the spec means the `Line:` line.
- Runs: `readAgentRuns(dir, now, Infinity)`. No row there: `last run: none in <retentionDays> days`. First record: the first line of `facts.jsonl`.
- Overdue: days past the period; a role that never ran counts from the first record. A merge: any `merged` fact after the last run.
- No `project.owner`: true, checked before `isOwner`. `git config user.name` is asked only when the retro row is due.
- `learn-tried` is left out of the pack's facts as `learned` is (`learn.js`), and stands in `STORYLESS` (`facts.js`).

## Value 2, the retro's file

- `gather` also writes `retros/to-read.json` and prints its path: the same content, but `problems` holds the 20 groups with the highest summed count: `{ signal, subject, count, stories (first 5), lastAt, cause, evidence }` of the newest entry. The role reads only that file.
- `gathered.json`, `report` and `close` stay as they are.
- `gatherDelivery` gets `base`: with base = live every merge counts in `mergesPerDay`; `releasesPerWeek` stays as it is.
- `changeFailurePct`: the proof step writes on the story which of its three sources were empty; no code change here.

## Value 3, how each role starts

`workflow-map-others.js` exports `STARTS`, role → kind; a role file without a row is red.

| Kind | Roles |
|---|---|
| `step` | spec-reviewer, card-reviewer |
| `due` | retro, docs-checker, prompt-reader |
| `request` | module-reviewer, researcher |
| `some` | all others, spec-writer too |

- Rhythm words: daily, weekly, monthly, session end.
- No doctor note in a clone with no `merged` fact in those days.

## Files

| File | What |
|---|---|
| `scripts/checks/doctor.js` | the role note joins the return of `mapNotes`, after the note of own agents (#1198). `bin/trickster.js` is not touched |
| `scripts/hooks/agent-slots.js` | only `SEVERAL` |
| `scripts/hooks/agent-gates.js` | `spec-writer` is **not** added to `gatedRoles` |
| `plan-computed.js` | `SPEC_AGENTS` gets `spec-writer` |
| `agents/docs-checker.md`, `skills/skills/SKILL.md` (`/retro` row), `rules/agent-reports.md` | stale words: daily, monthly, "after a release"; the spec writer's first line is a status word |
| `rules/feature-spec.md`, `skills/feature-build/SKILL.md` | may each grow by at most 400 bytes |

## Tests

- `test/docs/role-callers.test.js`: `feature-spec` and `feature-build` name `trickster:spec-writer`; `general-purpose` stands only in `assess`; `docs-check` names its role and has no daily or monthly pass.
- `test/unit/agents-per-profile.test.js`: `SEVERAL["spec-writer"]` is 3.
- `test/story/watch-and-learn.test.js`: `story learn` prints one path and no message text.
- `test/story/roles-due.test.js`: `retro due` → usage, exit 1.
- Old tests, `update`: `test/unit/agents-band-rules.test.js` (its table equals the agent files), `test/docs/phase4b-docs.test.js` (the exact list). `keep`: `test/story/retro-intake-close.test.js`. Not touched: `retro-intake-parity.test.js`, `agent-effort.test.js`.

## Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/helpers/learn.js` | update | the pack is read from the printed path | E |
| `test/story/watch-and-learn.test.js` | update | one path printed, no message text | E |
| `test/story/short-messages-count.test.js` | update | reads the pack from its path | E |
| `test/story/watch-and-learn-rules.test.js` | keep | only loads the helper | E |
| `test/lib/watch-and-learn-lib.test.js` | keep | only loads the helper | E |
| `test/story/roles-due.test.js` | keep | written for this story | E |
| `test/story/recap.test.js` | update | the `Gaps:` line stands only when a gap was found: the exact texts here stay | G |
| `test/story/track-todo.test.js` | keep | the line about the place comes after today's | G |

## Spec values

The values are in `role-quality.md`; the tables above are its rules for the builder.

## Test plan

The test files are in `role-quality.md`, `## Test plan`, and in `## Tests` above.

## Status

State in `role-quality.md`.
