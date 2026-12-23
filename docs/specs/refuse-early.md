<!-- template: spec v4 -->
# Refuse early, and agents report what they could not do (#1208)

Feature: what stops work is said at the first moment it can be known, all at once; an agent says what it did not run.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a gate weakened by being collected, an agent that gives itself the user's word, an approval of unread commits, a false "all clear".
Goal: no brief written twice, no spec cut down late, no old test found red on GitHub, no PC slowed by a run nobody asked for.
Who: the main conversation, builders, test-writers, reviewers; the user by one sentence. Notifications: none new. Settings: one, `wideRun`.
Reuse: `startGates`, `agent-slots.js take`, `Ready.check`, `measured`, `import-map.js scan`, `staticGreen`, `chatMain`, `shell-runs.js`, `worktrees.js add`, `backUp`, `copyTree`.
Not included: proof of what a test pins; a limit in the user's own terminal or in CI; test runners other than those of value 9.

Already built, not specced again:
- 260 lines refused at the commit: `staged-lint.js`.
- An old dashboard steps aside: `scripts/dashboard/self-update.js` (every 60 s), `ensure.js` (session start).
- A failed update puts the state back: `scripts/install/backup.js`.
- The spec's own stops listed at once: `ready-check.js`.

## Use cases
- Wants every reason an agent cannot start before writing its brief → Spec value 1
- Wants the size limit at the commit of the spec → Spec value 2
- Edits package.json and wants the test that guards it → Spec value 3
- Removes a command or changes an answer and wants the old tests named → Spec value 4
- Wants no old test red on GitHub → Spec value 5
- Wants to know which tests an agent did not run → Spec value 6
- Wants a failing update to stop before it touches the list → Spec value 7
- Keeps committing while a reviewer reads → Spec value 8
- Wants a whole test run on this PC now → Spec value 9
- Runs a project without GitHub checks as before → Spec value 9
- Finds the dashboard at the old version → Not included

## User journeys
First and daily:
- 1. A story lacks its spec's yes, tests and a free place 2. `can-start` prints three lines 3. settled, it starts. → test: start-list
- 1. A spec removes a command 2. the ready check names two unlisted old tests 3. the builder changes them with the code. → test: old-tests
- 1. The builder commits during a review 2. the reviewer reads the difference, approves the new head. → test: review-copy
Failure and recovery:
- 1. A builder forgets one old test 2. the ship is refused with file and line, before the push. → test: old-tests
- 1. An update step fails on the copy 2. the real state is untouched. → test: update-trial
- 1. A 15.6 KB spec is committed 2. refused with size and limit. → test: small-gates
Another person or machine:
- 1. An agent runs `npm test` 2. refused, also when it writes the user's sentence itself. → test: wide-run
Leaving and off:
- 1. `wideRun` is `allow`, or there are no GitHub checks 2. nothing is refused. → test: wide-run

## Spec values
1. **One list before a start.** New `start-list.js` asks every gate of today (round cap, below the line, spec, builder's read, tests-written, in-flight cap, place, model, effort) and returns all reasons.
   - The Agent hook refuses with `Blocked: 3 things are missing for a builder on #12:` and today's text of each. One reason prints as today.
   - `trickster story can-start <id> --as <role> [--model <m>] [--effort <e>]` prints the same list (exit 1) or `can start` (exit 0). It writes nothing, takes no place; the hook still decides. Skill `orchestrate`: ask it before writing a brief.
   - A gate that throws is a reason, never a pass. A recovering agent skips what it skips today.
2. **Size at the commit.** `staged-lint` measures staged docs with the function, limits, room (400 bytes) and `docs.growth` setting of the check. Out of its 3 s, the check still judges.
3. **A manifest runs its guards.** For a changed `MANIFESTS` file, the tests that `require` or read this repository's own copy count as affected: `builderCheck: new` runs them, the plan selects their lanes. A version line alone selects none. Over 10 files, the rest are named "CI runs them".
4. **Old tests are known at spec time.** Two entries in Touches; rows may stand in the spec's `<name>-data.md`:
   - `**Gone or changed**:` each command, flag, field, route or text that goes or answers differently, in backticks, with its part; or `none: <reason>`.
   - `**Old tests**:` a table `| Test file | Do | What, or into which test | Part |`; Do is `update`, `drop`, `merge` or `keep`.
   - `trickster tests old <story>` searches `test/`, helpers and the tests that load them, and prints each unlisted file and line. A command matches when its words, without `trickster` and `story`, stand whole on one line: `p.ok("set", "9", "--tag", …)`.
   - A test that names a changed route or command and opens a `fixtures` or `snapshots` file is marked `saved answers`.
   - The ready check stops a spec not agreed yet: over 3 build items without the first entry, a found file without a row, `drop` or `merge` without reason or target. Over 40 files for one entry: a warning.
5. **Old tests are settled with the code.** A row belongs to the part that changes the behaviour: same commit, never a part of its own.
   - The end check runs the files of its part's rows, `keep` too.
   - A search (5 s at most, starts no test) runs in every end check and in the ship before the push. It refuses each line that still calls something gone: `test/a.test.js:43 still calls "story sweep": update, drop or merge it, or give it a keep row`. Lines the branch added and `keep` files pass. Out of time: it says so and refuses nothing.
   - `--part <letters>` on check and ship judges those parts only.
   - A word search cannot find what the spec did not name, a call built from pieces, a changed count or order. Cover: the spec-reviewer compares the entry with the Contract; listed files really run; last, GitHub.
6. **"Not run" in every report**, before `probe:`: `Not run: <test files or lanes>: <why>` or `Not run: none`. The hook that asks for a missing fact line asks builders and test-writers once.
7. **An update tries its state steps first**, after the backup, on `<backup>/try/state` beside a copy of the config. One fails: `update to <v> stopped: a trial on a copy failed: <reason>. Your list was not touched.` The copy always goes. `REPAIRS` are not tried: they also write outside the state folder.
8. **A reviewer has its own copy.** `trickster worktree add <story> --review <sha> --as <role>` makes a detached folder, shared folders linked; `worktree remove` with the same flags removes it, the clean-up after a merge a forgotten one.
   - A branch that moved on: the reviewer moves its copy, reads `git diff <read>..<head>` and gives the verdict at the new head. After two such reads: `BLOCKED: the branch keeps moving`.
   - The gate stays: a verdict counts only at the full current head.
9. **A wide local run needs the user.** With `prGate.ci: github` on the base, a new gate in `shell-gates.js` refuses for everyone: `npm test` in all spellings, `node --test` without a file or with a folder or pattern, `trickster check --all` that would run on this PC.
   - `Blocked: a whole test run on this PC. Run the affected files (node --test <file>), then ship: GitHub runs the rest. The user can allow one by sending "run all tests".`
   - The user's whole message `run all tests` or `run the whole suite` gives this conversation one run within 30 minutes, written by a hook on the user's own message.
   - Only the main conversation, or a `trickster:qa-runner` it starts, can use it. No other agent, brief, flag, environment value or answered question makes one. `trust-guard` guards its file; no shell call runs that hook.
   - Free: named files, a named lane, `check --all` sent to GitHub, the end check when the user's profile says `builderCheck: all`.
   - `wideRun` per work profile: `ask` (default) or `allow`. An unreadable config refuses nothing: this gate saves time, it protects no branch.

## Touches
**Files and callers**: `scripts/hooks/{agents-status,agents-status-recover,agent-slots,shell-gates,trust-guard,fact-guard}.js`, `hooks/hooks.json`, `scripts/story/{cards,cli-cards,cli,ready-check,fact-check,worktrees,worktree-do}.js`, `scripts/codex/jobs.js`, `scripts/checks/{staged-lint,doc-growth}.js`, `scripts/lanes/{import-map,plan,test-files,end-check,why}.js`, `scripts/ship/ship.js`, `scripts/lib/config-work.js`, `scripts/install/update.js`. New: hooks `start-list`, `wide-run`, `test-run-chat`; `checks/old-tests`; `install/trial`.
**Texts**: rules `feature-spec`, `agent-reports`, `agent-traps`; agents `builder`, `test-writer`, `spec-reviewer`, `card-reviewer`, `security-reviewer`, `ci-fixer`; skills `orchestrate`, `worktree`; `docs/checks.md`.
**Gone or changed**: `stop BLOCKED` (F), `UserPromptSubmit` (E), `builderCheck` (E), `Processes left` (G)
**Old tests** (first search by hand; `tests old` repeats it after part C):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/helpers/spec-ready.js` | update | sample spec gets the entries | C |
| `test/unit/mechanical-end-check.test.js` | keep | silent without entries | D |
| `test/install/fast-hooks-words.test.js` | update | one more hook name | E |
| `test/unit/work-profiles.test.js` | update | one more setting | E |
| `test/docs/faster-stories-rules.test.js` | update | a moved branch: new read | F |
| `test/story/fact-refusals.test.js` | update | reports carry "Not run" | G |

**Lanes**: story, unit, install, docs, ship. **Build items**: 26. **Route**: risky for A, E, F, H; else normal.
**In flight**: #1192 changes `cards.js`, `cli.js` and the update: it merges first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One list before a start | 4 |
| B | Size at the commit, manifest guards | 3 |
| C | Old tests found at spec time | 4 |
| D | Old tests settled before the push | 4 |
| E | A wide run needs the user | 4 |
| F | A reviewer's own copy | 3 |
| G | "Not run" in reports | 2 |
| H | The update tries on a copy | 2 |

Order: B, C, D first; they pay back in each later part.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 1: one collector, hook and command | hook lists all: brief already written | checklist in the skill: goes stale | refused one by one |
| 4, 5: list, rows per part, search | today's line: unchecked, three slipped | all affected tests on the PC: minutes | a GitHub round lost |
| 6: fixed line, asked once | free words: left out | hook lists refused calls: misses the never tried | seen only as red |
| 7: trial copy | restore only: others read half-changed state | dry-run of each step: written twice | fails on the real list |
| 8: own copy, new read | `git show`: no test runs there | the builder waits: time lost | reads moving files |
| 9: the user's own message, one run | flag `--asked`: an agent can type it | reading free text: quotes count | no run even when wanted |

- Values 2 and 3 reuse one function each: no real choice.
- Not taken for 8: an approval at an older commit; it weakens the gate.

## Design probe
Relies on it: Yes: every start, spec, ship and review. Each text names the way on; new checks fail open, start gates never.
Uncovered: Other test runners are not seen as wide → Not included
General form: "Everything missing, at once": one list per moment (start, spec, commit, ship); a new gate adds a row.
Wins: The search alone names two of the three tests red for #1192; the third needs its route in "Gone or changed".
Cost: No new agent; one call before a brief, a search under 5 s, one more copy at an update.
Changeability: Wide-run spellings, the user's sentences and the saved-answer folders are three lists.

## Rollout
- Agreed specs go on; value 5 is silent without the entries.
- `wideRun` has a default: no format step. A pinned copy that does not know the key must still read the config: tested.
- Each part is useful alone; undo is a revert of its PR, or `wideRun: allow`.

## Contract
- New: `story can-start`, `tests old` (read only); `worktree add`/`remove` with `--review --as`; `--part` on check and ship; report line `Not run:`; profile key `wideRun`.
- Changed: several start refusals print as one list; the form of "Old tests" in new specs.
- Unchanged: verdict, tests-first and merge gates, secret scan.

## Test plan
Journey start-list (`test/story/start-list.test.js`):
  1. No agreed spec, no tests, cap full → command and hook print the same three lines; only the hook writes a fact.
  2. One reason → today's text. All settled → the start passes. A gate that throws → no start.
  3. Race: `can-start` says yes, another agent takes the last place → the hook refuses.
Journey small-gates (`test/unit/early-small-gates.test.js`):
  1. A staged spec over the limit → refused; a longer Critique passes; `warn` prints, `off` is silent.
  2. `engines` changed → the test that reads package.json runs; the version line alone → none.
Journey old-tests (`test/story/old-tests.test.js`):
  1. `story sweep` and `story set --tag` go, `/api/plan` changes → three tests named, one as `saved answers`.
  2. A file without a row, a `drop` without a reason → the ready check stops; an agreed spec goes on.
  3. One old call left → end check and ship refuse; an added "is gone" line, a `keep` row, another `--part` pass.
  4. A changed count the spec does not name → not found: the test states this limit.
Journey wide-run (`test/install/wide-run.test.js`):
  1. `npm test`, `node --test test/`, behind `rtk`, in `bash -c` → refused; a named file passes.
  2. The user sends `run all tests` → one run passes; the second, or one after 30 minutes, is refused.
  3. Refused: a builder with the pass open, the sentence in a brief or quote, a shell call of the hook, a write to its file.
  4. No GitHub checks, `wideRun: allow`, `check --all` sent to GitHub → nothing refused; an older reader accepts the key.
Journey review-copy (`test/ship/review-copy.test.js`):
  1. The builder commits → the copy stays; a verdict at the old commit approves nothing, at the new head it counts.
  2. Cleanup: removing one role's folder keeps the other and the linked content; a merge takes a forgotten one.
Journey update-trial (`test/install/update-trial.test.js`):
  1. A step fails on the copy → the real state is the same byte for byte, old version, no `try` folder.
  2. All pass → the same state as without a trial.
Rules (unit tests): word matching; `Not run:` asked for once; wide-run spellings.
Test files: `test/story/start-list.test.js`, `test/unit/early-small-gates.test.js`, `test/story/old-tests.test.js`, `test/install/wide-run.test.js`, `test/ship/review-copy.test.js`, `test/install/update-trial.test.js`, `test/unit/early-rules.test.js`

## Critique

## Status
- 23-12: draft, before the critic and the Q&A.
