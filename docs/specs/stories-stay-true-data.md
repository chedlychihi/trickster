<!-- template: spec -->
# Stories stay true: how it is built

Belongs to `stories-stay-true.md`.

## Spec values

### Which points (value 1)
- Open story: not done, no resolution, no idea. Left out: punch lists (`isPunch`) and "[Retro] Session problems" stories.
- The story itself is point `0`: `<id>.0`. Its `checkedAt` and question are kept on the story, those of a line on the step.
- `twice`: same words after lower case and single spaces, in the same story; in another story only a hint. `ended`: the line is nothing but `Depends on #n` (closing punctuation allowed) and #n is done. `old plan`: only the bare plan line.
- `points` prints a marked point with its mark. The reader does not get it, except the copy of a `twice` that stays and a folded wish, which need an answer (`--json` gives them `mark: null`). A mark is its answer (`twice`; `old plan` and `ended` are `old`), so the file may leave it out; a line in the file wins. The copy that stays is a folded wish, else the last.
- The test for #84 uses a fixed copy of its old lines, not the live story.

### The answers file (values 2, 3)
- The main conversation makes the folder (a detached worktree at `origin/<base>`), gives the reader the points, saves its answer as the file and removes the folder.
- One line a point: `<id>.<n> built <file>: "<one line of code>"`, `<id>.<n> twice <id>.<n>`, `<id>.<n> old <reason>`, `<id>.<n> open`, `<id>.<n> unclear <question>`. Over 25 points: two reads, one file.
- The quote is one line of at least 10 characters, compared without outer spaces, in `git show origin/<base>:<file>`. The commit is that line's `git blame` at the base; found more than once: the first. The base is fetched first; a failed fetch, a file under `docs/specs/` or a test file: `built` is refused.
- Without `--yes`: prints, writes nothing. `--yes 2,5` ticks those; `--yes none` ticks nothing. Both save all other answers.
- `<id>.0 built` with a yes writes nothing but the check and prints `trickster story end <id> answered --why "<text>"`.
- A point that ended since the read: refused, nothing written.
- Unattended `old`, and a reader's `twice` naming another story's point: a proposal like `step drop` in `checklist.js`; the point counts as checked.
- A point that asks only for a test or a spec that is there is answered `old there: <file>`.

### Unclear points (value 4)
- The question is stored on the point, never in the story's `needs` text: a night skips a story with `needs`, and a look replaces that text.
- `needsLines` prints it with source `point`: `unclear point <id>.<n>: <question>`. It goes when the point is ticked, dropped or moved, or gets another answer through `--apply`, also when it is not due.
- Skill `questions` gets the row: Unclear point | `story tick`, `story step drop`, or `story points <id> --apply <file> --yes none`.

### Where a start is refused (value 2)
- One function `pointsRefusal(store, item)` in `points.js`. Called in `startGates` for spec-reviewer, test-writer, builder and codex, not when recovering; in `codex/jobs.js`; in `card save`. Never inside `gateRefusal`: recovery and `card brief` use it.
- In the start list of `refuse-early.md` it is one row for builder and test-writer. The spec-reviewer, Codex and `card save` call it themselves.
- A story in work: it has a `tests-written` or `built` fact younger than `pointsDays` days. An `agent-started` fact proves nothing: a held start writes one too.
- Known limit: in Light the main conversation builds without a start; there only the spec-reviewer and `card save` ask.

### Daily job and alarm (value 6)
- No stored state; `daily.js` is not changed. `story orchestrate` works out the job: the stories with the oldest due points, 2 minus the stories with a point checked today.
- The alarm shows when a point is due and the newest `checkedAt` of the list is over 3 days old; none at all: `last check never`, 3 days after the oldest point became due.
- `build` in `cli-status.js` passes `pointsDays` to `statusModel`.

### Lessons (value 7)
- `gather`: `problems` holds open `correction` entries only. New `automatic`: a count per signal and subject, of entries whose `lastAt` is in the period.
- A session story ends when it has no open `correction` and no open line; its automatic entries do not hold it.
- The number is a field `n` on the entry, the next free one in its story, only for `correction`; `log-types.js` lets it through. Old ones get theirs in the first write that touches the story; until then `points` and `close` count them in log order.
- `story retro close <id>.r<n> --home "<file or #story>"` or `--reason "<text>"` (at most 200 characters). The file must be on the base or the branch, the story in the list. `close --report` closes only the lessons a finding of the report cites (value 7); the rest stay open and are counted.
- "A playbook, a rule or the traps": `playbook.team`, `playbook.owner`, `rules/**`, `docs/rules/**`.

### Rollout
- An older copy refuses a key it does not know: `pointsDays` goes into a project's config only after every clone has the version, before that into the clone's settings. This replaces "an older pinned copy must still read the config: tested".
- #1192 is merged. This is built after #1208 and #1213.
- Line 1 of the story (a merge written on the wrong story) belongs to no part: it is moved to a story of its own before the first ship.

### Touches, added
- Files: `scripts/story/print.js` (A), `needs-you.js` (A), `cli-status.js` (B), `log-types.js` (C), `scripts/hooks/agents-status-recover.js` (B). Not needed: `daily.js`; `agents-status.js` when the call sits in `startGates`.

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/helpers/simplify.js` | update | stories dated today, not 2026-11-20 | B |
| `test/story/gaps-23-12-restore.test.js`, `test/story/derived-caps.test.js`, `test/story/one-pr-per-story-after.test.js`, `test/story/short-path-caps.test.js`, `test/unit/work-profiles-cap.test.js` | keep | pass with the helper's new date | B |
| `test/helpers/legacy-phase3-2.js` | update | ticked lines stand under `History` | A |

### Tests, added
- points-net: a file with only `open` and `--yes none` → saved, the start goes on; a night with an unclear point → the story is still `next`; a `look-asked` fact → the question stays.
- points-net: `story show` → open points first, ended ones under `History` with commit or reason; a punch list → no point.
- points-alarm: checked 3 days ago → no line, 4 days → the line; `pointsDays` 6 and 91 → refused, 7 and 90 → accepted.
- lessons-close: a session story with automatic entries only → ends; `--reason` closes; a recorded number is still there after a reload.
- points-rules: rule `story-writing` holds the compare-before-filing text of value 5.
- The 162 old lessons are a job, not a test: `retro gather` lists none of them at the end.

## Test plan
The plan of `stories-stay-true.md`, with the cases under "Tests, added" above.

## Status
See `stories-stay-true.md`, `## Status`.
