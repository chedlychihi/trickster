<!-- template: spec v4 -->
# Refuse early, and agents report what they could not do (#1208)

Feature: what stops work is said at the first moment it can be known, all at once; an agent says what it did not run.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a gate weakened by being collected, an agent that lifts the limit on its own branch, an approval of unread commits, a false "all clear".
Goal: no brief written twice, no spec cut down late, no old test found red on GitHub, no PC slowed by a run nobody asked for.
Who: the main conversation, builders, test-writers, reviewers. Notifications: none new. Settings: one, `wideRun`.
Reuse: `startGates`, `agent-slots.js take`, `Ready.check`, `measured`, `import-map.js scan`, `staticGreen`, `parse` of `shell-traps.js`, `probe-section.js`, `worktrees.js add`.
Not included: proof of what a test pins; a limit in the user's own terminal or in CI; an update tried on a copy; tests picked by a package.json change.

Already built, not specced again:
- 260 lines refused at the commit: `staged-lint.js`.
- An old dashboard steps aside: `scripts/dashboard/self-update.js` (every 60 s), `ensure.js` (session start).
- The spec's own stops listed at once: `ready-check.js`.

## Use cases
- Wants every reason an agent cannot start before writing its brief → Spec value 1
- Wants the size limit at the commit of the spec → Spec value 2
- Removes a command or changes an answer and wants the old tests named → Spec value 3
- Wants no old test red on GitHub → Spec value 4
- Wants to know which tests an agent did not run → Spec value 5
- Keeps committing while a reviewer reads → Spec value 6
- Wants no whole test run on this PC by an agent → Spec value 7
- Runs a project without GitHub checks as before → Spec value 7
- Wants nothing trickster opens to stay open unseen → Spec value 8
- Wants a whole run now: types it in the own terminal → Not included

## User journeys
First and daily:
- 1. A story lacks its spec's yes, tests and a free place 2. `can-start` prints three lines 3. settled, it starts. → test: start-list
- 1. A spec removes a command 2. the ready check names two unlisted old tests 3. the builder changes them with the code. → test: old-tests
- 1. The builder commits during a review 2. the reviewer reads the difference, approves the new head. → test: review-copy
Failure and recovery:
- 1. A builder forgets one old test 2. the ship is refused with file and line, before the push. → test: old-tests
- 1. A 15.6 KB spec is committed 2. refused with size and limit. → test: small-gates
Another person or machine:
- 1. An agent runs `npm test` 2. refused, also with `allow` set on its own branch. → test: wide-run
Leaving and off:
- 1. `wideRun` is `allow`, or there are no GitHub checks 2. nothing is refused. → test: wide-run

## Spec values
1. **One list before a start.** New `start-list.js` asks every gate of today (round cap, below the line, spec, builder's read, tests-written, in-flight cap, place, model, effort) and returns all reasons.
   - The Agent hook refuses with `Blocked: 3 things are missing for a builder on #12:` and today's text of each. One reason prints as today.
   - `trickster story can-start <id> --as <role> [--model <m>] [--effort <e>]` prints the same list (exit 1) or `can start` (exit 0). It writes nothing, takes no place; the hook still decides. Skill `orchestrate`: ask it before writing a brief.
   - Built as: a list function that `gateRefusal` wraps by taking the first, so its other callers print as today; a read-only `wouldTake` that `take` uses; the held fact only when the cap is the sole reason. Outside the list, each with its own gate: Away's time is up, a brief that names no story, the review gate.
   - A gate that throws is a reason, never a pass. A recovering agent skips what it skips today.
2. **Size at the commit.** `staged-lint` measures staged docs with the function, limits, room (400 bytes) and `docs.growth` setting of the check. Out of its 3 s, the check still judges.
3. **Old tests are known at spec time.** Two entries in Touches; rows may stand in the spec's `<name>-data.md`:
   - `**Gone or changed**:` each command, flag, field, route or text that goes or answers differently, in backticks, with its part; the thing itself, never its area; or `none: <reason>`.
   - `**Old tests**:` a table `| Test file | Do | What, or into which test | Part |`; Do is `update`, `drop`, `merge` or `keep`.
   - `trickster tests old <story>` searches `test/`, helpers and the tests that load them, and prints each unlisted file and line. A sub-command counts only as a whole string (`"sweep"`) or right after the word `story`, its flags on the same line: `p.ok("set", "9", "--tag", …)`. Tried on #1192: 22 files for `sweep`, all 22 changed.
   - A test that names a changed route or command and opens a `fixtures` or `snapshots` file is marked `saved answers`.
   - The ready check stops a spec not agreed yet: over 3 build items without the first entry, a found file without a row, `drop` or `merge` without reason or target. Over 40 files for one entry: "too wide, name it more exactly" instead of the stop.
4. **Old tests are settled with the code.** A row belongs to the part that changes the behaviour: same commit, never a part of its own.
   - The end check runs the files of its part's rows, `keep` too.
   - A search (5 s at most, starts no test) runs in every end check and in the ship before the push. It refuses each line that still calls something gone: `test/a.test.js:43 still calls "story sweep": update, drop or merge it, or give it a keep row`. Lines the branch added and `keep` files pass. Out of time: it says so and refuses nothing.
   - `--part <letters>` on check and ship judges those parts only.
   - A word search cannot find what the spec did not name, a call built from pieces, a changed count or order, a sub-command kept in a variable. Cover: the spec-reviewer compares the entry with the Contract; listed files really run; last, GitHub.
5. **"Not run" in every report**, before `probe:`: `Not run: <test files or lanes>: <why>` or `Not run: none`. The hook that asks for a missing fact line asks builders and test-writers once.
6. **A reviewer has its own copy.** `trickster worktree add <story> --review <sha> --as <role> [--lens <name>]` makes a detached folder, one per role and lens, shared folders linked; `worktree remove` with the same flags removes it, the clean-up after a merge a forgotten one.
   - A branch that moved on: the reviewer moves its copy, reads `git diff <read>..<head>` and gives the verdict at the new head. After two such reads: `BLOCKED: the branch keeps moving`. A move that today's carry accepts (`approval-carry.js`) counts as none.
   - Before its verdict the reviewer compares the copy's sha with the one it read.
   - Today's verdict gate and its carry stay as they are.
7. **No wide run by an agent or the main conversation.** With `prGate.ci: github` on the base, a new gate in `shell-gates.js` refuses, only for this repository's folders: `npm test` and `npm run test` without a named file (with one too when the script holds its own pattern), `node --test` without a file or with a folder or pattern, over 20 named files, two whole lanes in one command, `trickster check --all` that would run on this PC.
   - `Blocked: a whole test run on this PC. Run the affected files, then ship: GitHub runs the rest. A whole run is the user's, in their own terminal.` The message names the project's own runner, not always `node --test`.
   - It judges parsed command words, never raw text: a commit message, `grep`, `echo` or a file name that holds the words passes.
   - Free: named files, also with `--test-name-pattern`; one lane; `check --all` sent to GitHub; the end check when the user's profile says `builderCheck: all`.
   - `wideRun` per work profile: `refuse` (default) or `allow`, read from the base's config and the clone's settings, never from the branch. An unreadable config refuses nothing: this gate saves time, it protects no branch.
   - Known limit: one lane after another, or a script that starts the tests, is not seen.
8. **Every loop is closed on paper.** The Design probe has a row `Loop:` with three answers: what opens it, what closes it, who notices when it stays open; or `none: <reason>`. The ready check stops a new spec without it; the spec-reviewer judges the answers.

## Touches
**Files and callers**: `scripts/hooks/{agents-status,agents-status-recover,agent-slots,shell-gates}.js`, `scripts/story/{cards,cli-cards,cli,ready-check,probe-section,fact-check,worktrees,worktree-do}.js`, `scripts/codex/jobs.js`, `scripts/checks/{staged-lint,doc-growth}.js`, `scripts/lanes/{test-files,end-check}.js`, `scripts/ship/ship.js`, `scripts/lib/config-work.js`. New: `hooks/start-list`, `hooks/wide-run`, `checks/old-tests`.
**Texts**: rules `feature-spec`, `design-probe`, `agent-reports`, `agent-traps`; agents `builder`, `test-writer`, `spec-reviewer`, `card-reviewer`, `security-reviewer`, `ci-fixer`; skills `orchestrate`, `worktree`; `docs/checks.md`, `docs/rules/team-playbook.md`.
**Gone or changed**: the list of gates in `shell-gates.js` (E), `stop BLOCKED` for a moved branch (F), a report without `Not run:` (G), a spec over 3 build items without the new entries (C), a Design probe without `Loop:` (B)
**Old tests** (first search by hand; `tests old` repeats it after part C):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/helpers/spec-ready.js` | update | sample spec gets the entries and the loop row | B, C |
| `test/story/ready-check.test.js` | update | samples over 3 build items get the entries | C |
| `test/unit/mechanical-end-check.test.js` | keep | silent without entries | D |
| `test/unit/work-profiles.test.js` | update | one more setting | E |
| `test/install/hook-timeouts.test.js` | update | one more shell gate | E |
| `test/docs/faster-stories-rules.test.js` | update | a moved branch: new read | F |
| `test/story/fact-refusals.test.js` | update | reports carry "Not run" | G |

**Lanes**: story, unit, install, docs, ship. **Build items**: 21. **Route**: risky for A, E, F; else normal.
**In flight**: #1192 changes `cards.js` and `cli.js`: it merges first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One list before a start | 4 |
| B | Size at the commit, the loop row | 2 |
| C | Old tests found at spec time | 4 |
| D | Old tests settled before the push | 4 |
| E | No wide run by an agent | 2 |
| F | A reviewer's own copy | 3 |
| G | "Not run" in reports | 2 |

Order: C, D, A, E carry the goal; then B, F, G.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 1: one collector, hook and command | hook lists all: brief already written | checklist in the skill: goes stale | refused one by one |
| 3, 4: list, rows per part, search | today's line: unchecked, three slipped | all affected tests on the PC: minutes | a GitHub round lost |
| 5: fixed line, asked once | free words: left out | hook lists refused calls: misses the never tried | seen only as red |
| 6: own copy, new read | `git show`: no test runs there | the builder waits: time lost | reads moving files |
| 7: refuse, the user's terminal is free | a line in the rules: broken again and again | a chat pass: new hook, guarded file, clock | the PC slows, time lost |
| 8: one row, checked | a line in the playbook only | a doctor check per part: written each time | the same gap found by the user |

- Not taken for 6: an approval at an older commit; it weakens the gate.

## Design probe
Relies on it: Yes: every start, spec, ship and review. New checks fail open, start gates never.
Uncovered: Other test runners are not seen as wide → Not included
General form: "Everything missing, at once": one list per moment (start, spec, commit, ship); a new gate adds a row.
Wins: The search alone names two of #1192's three red tests; the third needs its route named.
Loop: the spec's list opens it, the ship's search closes it, a red on GitHub shows what both missed.
Cost: No new agent; one call before a brief, a search under 5 s.
Changeability: Wide-run spellings and the saved-answer folders are two lists.

## Rollout
- Agreed specs go on; value 4 is silent without the entries.
- `wideRun` has a default: no format step. A pinned copy that does not know the key must still read the config: tested.
- Each part is useful alone; undo is a revert of its PR, or `wideRun: allow`.

## Contract
- New: `story can-start`, `tests old` (read only); `worktree add`/`remove` with `--review --as --lens`; `--part` on check and ship; report line `Not run:`; profile key `wideRun`.
- Changed: several start refusals print as one list; the form of "Old tests" in new specs.
- Unchanged: verdict, tests-first and merge gates, secret scan.

## Test plan
Journey start-list (`test/story/start-list.test.js`):
  1. No agreed spec, no tests, cap full → command and hook print the same three lines; only the hook writes a fact.
  2. One reason → today's text. All settled → the start passes. A gate that throws → no start.
  3. Race: `can-start` says yes, another agent takes the last place → the hook refuses.
Journey small-gates (`test/unit/early-small-gates.test.js`):
  1. A staged spec over the limit → refused; a longer Critique passes; `warn` prints, `off` is silent.
  2. A new spec without the loop row → the ready check stops; an agreed one goes on.
Journey old-tests (`test/story/old-tests.test.js`):
  1. `story sweep` and `story set --tag` go, `/api/plan` changes → three tests named, one as `saved answers`.
  2. A file without a row, a `drop` without a reason → the ready check stops; an agreed spec goes on.
  3. One old call left → end check and ship refuse; an added "is gone" line, a `keep` row, another `--part` pass.
  4. A changed count the spec does not name → not found: the test states this limit.
  5. The word "sweep" in a title or a comment → no hit.
Journey wide-run (`test/install/wide-run.test.js`):
  1. `npm test`, `node --test test/`, 21 files, two lanes, behind `rtk`, in `bash -c` → refused, for the main conversation too.
  2. Passes: a named file, also with a name pattern; `npm test -- <file>` where the script holds no pattern; the words in a commit message, `grep` or `echo`; another repository's folder.
  3. `wideRun: allow` on the branch only → refused; in the clone's settings → passes; no GitHub checks → passes.
Journey review-copy (`test/ship/review-copy.test.js`):
  1. The builder commits → the copy stays; a verdict at the old commit counts as today, at the new head it counts.
  2. Two lenses of one role → two folders; moving one leaves the other's sha.
  3. Cleanup: removing one role's folder keeps the other and the linked content; a merge takes a forgotten one.
Rules (unit tests): word matching; `Not run:` asked for once; wide-run spellings.
Test files: `test/story/start-list.test.js`, `test/unit/early-small-gates.test.js`, `test/story/old-tests.test.js`, `test/install/wide-run.test.js`, `test/ship/review-copy.test.js`, `test/unit/early-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at 6ae10f06, 8 findings, all taken
- 1: a sub-command counts only as a whole string or after `story`; over 40 files asks for a more exact entry
- 2: the update's trial copy dropped (user, 23-12)
- 3: one copy per role and lens; the carry of approvals stays
- 4: parsed words only, this repository only, the project's own runner named, passing commands listed
- 5: no chat pass, the user's terminal is the way (user, 23-12); the setting is never read from the branch
- 6: "Gone or changed" names the things themselves, table searched again
- 7: value 1 names the three functions and the gates outside the list
- 8: the package.json rule dropped (user, 23-12); 7 parts, the ones that carry the goal first
Owner: agreed 23-12, values 2cc020b3, main dcc2f53f7

## Status
- 23-12: critic and Q&A done. Next: tests, after #1192 is merged.
