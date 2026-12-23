<!-- template: spec v4 -->
# Refuse early, and agents report what they could not do (#1208)

Feature: what stops work is said at the first moment it can be known, all at once; an agent says what it did not run.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a gate weakened by being collected, an agent that lifts the limit on its own branch, an approval of unread commits, a false "all clear".
Goal: no brief written twice, no spec cut down late, no old test found red on GitHub, no PC slowed by a run nobody asked for.
Who: the main conversation, builders, test-writers, reviewers. Notifications: none new. Settings: one, `wideRun`.
Reuse: `startGates`, `agent-slots.js take`, `Ready.check`, `measured`, `import-map.js scan`, `staticGreen`, `parse` of `shell-traps.js`, `probe-section.js`, `worktrees.js add`.
Not included: proof of what a test pins; a limit in the user's own terminal or in CI; an update tried on a copy; tests picked by a package.json change.
Already built: 260 lines refused at the commit (`staged-lint.js`), the spec's stops listed at once (`ready-check.js`).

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
- Wants the new dashboard at once after an update → Spec value 9
- Wants a whole run now: types it in the own terminal → Not included

## User journeys
First and daily:
- 1. A story lacks its spec's yes, tests and a free place 2. `can-start` prints three lines 3. settled, it starts. → test: start-list
- 1. A spec removes a command 2. the ready check names two unlisted old tests 3. the builder changes them with the code. → test: old-tests
- 1. The builder commits during a review 2. the reviewer reads the difference, approves the new head. → test: review-copy
Failure and recovery:
- 1. A builder forgets one old test 2. the ship is refused with file and line, before the push. → test: old-tests
- 1. A 15.6 KB spec is committed 2. refused with size and limit. → test: small-gates
- 1. An old dashboard holds the port after an update 2. the new one takes over. → test: old-dashboard
Another person or machine:
- 1. An agent runs `npm test` 2. refused, also with `allow` set on its own branch. → test: wide-run
Leaving and off:
- 1. `wideRun` is `allow`, or there are no GitHub checks 2. nothing is refused. → test: wide-run

## Spec values
1. **One list before a start.** New `start-list.js` asks every gate of today (round cap, below the line, spec, builder's read, tests-written, in-flight cap, place, model, effort) and returns all reasons.
   - For `builder` and `test-writer` only; another role is a usage error. The route comes from the story, `--stronger` stands for the brief's line.
   - The Agent hook refuses with `Blocked: 3 things are missing for a builder on #12:` and today's text of each. One reason prints as today.
   - `trickster story can-start <id> --as <role> [--model <m>] [--effort <e>] [--stronger]` prints the same list (exit 1) or `can start (not checked: Away, the brief)` (exit 0). It writes nothing, takes no place; the hook still decides. Skill `orchestrate`: ask it before writing a brief.
   - How it is built, and the gates outside the list: `refuse-early-data.md`.
   - A gate that handles its own error (a locked list, an unreadable file) keeps today's answer; an error no gate handles is a reason. A recovering agent skips what it skips today.
   - `cards.js` still names the removed `story triage`: it says `story accept <id>`.
2. **Size at the commit.** `staged-lint` measures staged docs with the function, limits, room (400 bytes) and `docs.growth` setting of the check, against the fetched base's tip. Out of its 3 s, the check still judges.
3. **Old tests are known at spec time.** Two entries in Touches; rows may stand in the spec's `<name>-data.md`:
   - `**Gone or changed**:` entries that start with `gone` or `changed`: a command, flag, field, route or text in backticks, with its part; the thing itself, never its area or file; or `none: <reason>`.
   - `**Old tests**:` a table `| Test file | Do | What, or into which test | Part |`; Do is `update`, `drop`, `merge` or `keep`.
   - `trickster tests old <story>` searches `test/` at the spec branch's commit (`git grep`), with helpers and the tests that load them, and prints each unlisted file and line. What counts as a hit: `refuse-early-data.md`.
   - A test that names a changed route or command and opens a `fixtures` or `snapshots` file is marked `saved answers`.
   - The ready check stops a spec not agreed yet: over 3 build items without the first entry, a found file without a row, `drop` or `merge` without reason or target. Over 40 files for one entry: "too wide, name it more exactly" instead of the stop.
4. **Old tests are settled with the code.** A row belongs to the part that changes the behaviour: same commit, never a part of its own.
   - The end check runs the files of its part's rows, `keep` too; over 20 files it names them and GitHub runs them.
   - A search (5 s at most, starts no test) runs in every end check and in the ship before the push. It refuses each line that still calls something `gone`; `changed` only asks for a row: `test/a.test.js:43 still calls "story sweep": update, drop or merge it, or give it a keep row`. Lines the branch added and `keep` files pass. Out of time: it says so and refuses nothing.
   - `--part <letters>` on the check judges those parts only; its run is stored with them and counts as `built` only while another part is open.
   - A part's ship (`ship --part`) judges only its own part's entries; the whole story's, or its last open part's, judges all. A letter no part step has is refused; a dropped step is not open.
   - What the search cannot find, and who covers it: `refuse-early-data.md`.
5. **"Not run" in a builder's and test-writer's report**, before `probe:`: `Not run: <test files or lanes>: <why>` or `Not run: none`. The hook that asks for a missing fact line asks builders and test-writers once.
6. **A reviewer has its own copy.** `trickster worktree add <story> --review <sha> --as <role> [--lens <name>]` makes a detached folder `<ref>-review-<role>[-<lens>]`, shared folders linked. `worktree remove` with the same flags removes it, refused only for changed files or a commit no branch has. Files of the profile's `handoffDir` move to the main checkout, never over one and never through a link. `trickster cleanup` takes a forgotten one.
   - A copy that stands at another commit is refused: exit 1, both shas, the ways out.
   - A branch that moved on: the reviewer moves its copy, reads `git diff <read>..<head>` and gives the verdict at the new head. After two such reads: `BLOCKED: the branch keeps moving`. A move that today's carry accepts (`approval-carry.js`) counts as none.
   - Before its verdict the reviewer compares the copy's sha with the one it read.
7. **No wide run by an agent or the main conversation.** With `prGate.ci: github` on the base, a new gate in `shell-gates.js` refuses, only for this repository's folders: `npm test` and `npm run test` without a named file (with one too when the script holds its own pattern), `node --test` without a file or with a folder or pattern, over 20 named files, two whole lanes in one command (a `testGlob` lane counts the files of its glob), `trickster check --all` that would run on this PC.
   - `Blocked: a whole test run on this PC. Run the affected files, then ship: GitHub runs the rest. A whole run is the user's, in their own terminal.` The message names the project's own runner, not always `node --test`.
   - It judges parsed command words, never raw text: a commit message, `grep`, `echo` or a file name that holds the words passes.
   - Free: named files, also with `--test-name-pattern`; one lane; `check --all` sent to GitHub; the end check when the user's profile says `builderCheck: all`.
   - `wideRun` per work profile: `refuse` (default) or `allow`, read from the base's config and the clone's settings, never from the branch. A cheap word test comes first; only a wide command reads `origin/<base>`, without a fetch. An unreadable config refuses nothing: this gate saves time, it protects no branch.
   - Known limit: one lane after another, or a script that starts the tests, is not seen.
8. **Every loop is closed on paper.** The Design probe has a row `Loop:` with three answers: what opens it, what closes it, who notices when it stays open; or `none: <reason>`. The ready check stops a new spec without it; for the doc lint the label is optional, so older specs stay valid. The spec-reviewer judges the answers.
9. **An old dashboard never keeps the new one waiting.** Reproduced in a test first, then the existing part is fixed, no second one.

## Touches
**Files and callers**: `scripts/hooks/{agents-status,agents-status-recover,agent-slots,shell-gates}.js`, `scripts/story/{cards,cli-cards,cli,ready-check,probe-section,fact-check,worktrees,worktree-do}.js`, `scripts/codex/jobs.js`, `scripts/checks/{staged-lint,doc-growth}.js`, `scripts/lanes/{test-files,end-check}.js`, `scripts/ship/ship.js`, `scripts/lib/config-work.js`, `bin/trickster.js` (`tests`), `scripts/lanes/{check-options,check}.js`, `scripts/hooks/{fact-refusals,built-gate}.js`, `scripts/dashboard/{self-update,ensure}.js`. New: `hooks/start-list`, `hooks/wide-run`, `checks/old-tests`.
**Texts**: rules `feature-spec`, `design-probe`, `agent-reports`, `agent-traps`; agents `builder`, `test-writer`, `spec-reviewer`, `card-reviewer`, `security-reviewer`, `ci-fixer`; skills `orchestrate`, `worktree`; `docs/checks.md`, `docs/rules/team-playbook.md`.
**Also**: `agents/builder.md`, `agents/test-writer.md`, `agents/pr-shipper.md`, `skills/ship-a-branch/SKILL.md`, `test/unit/work-profiles.test.js`, `test/unit/ready-sets-rules.test.js`, `test/install/wide-run.test.js`, `test/helpers/built-hook.js`, `test/helpers/fact-refusals.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/spec-reviewer.md`, `skills/orchestrate/notice.md`, `skills/worktree/SKILL.md`, `test/dashboard/old-steps-aside.test.js`, `test/docs/faster-stories-rules.test.js`, `test/docs/phase4b-docs.test.js`, `test/helpers/parts-board.js`, `test/helpers/probe-spec.js`, `test/merge/builder-check-github.test.js`, `test/merge/merge-waits.test.js`, `test/ship/review-copy.test.js`, `test/story/fact-recording-profiles.test.js`, `test/story/gaps-run-22-12-loops.test.js`, `test/story/gaps-run-22-12-starts.test.js`, `test/story/next-start.test.js`, `test/story/old-tests-reviews.test.js`, `test/story/old-tests.test.js`, `test/story/ready-check.test.js`, `test/story/start-list.test.js`, `test/story/story-facts-by-tool.test.js`, `test/story/story-screens.test.js`, `test/unit/builder-end-check-hook.test.js`, `test/unit/design-probe-lint.test.js`, `test/unit/early-rules.test.js`, `test/unit/early-small-gates.test.js`, `test/unit/lane-folders.test.js`, `test/unit/lost-worktree-journey.test.js`.
**Gone or changed**: changed `stop BLOCKED` for a moved branch (F); changed a report without `Not run:` (G); changed a spec over 3 build items without `**Gone or changed**:` (C); changed a Design probe without `Loop:` (B); gone `story triage` in the below-the-line text (A)
**Old tests**: the table in `refuse-early-data.md`
**Lanes**: story, unit, install, docs, ship. **Build items**: 24. **Route**: risky for A, E, F; else normal.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One list before a start | 4 |
| B | Size at the commit, the loop row | 2 |
| C | Old tests found at spec time | 4 |
| D | Old tests settled before the push | 4 |
| E | No wide run by an agent: the key, the word test, the gate, the texts | 4 |
| F | A reviewer's own copy | 3 |
| G | "Not run" in reports | 2 |
| H | An old dashboard steps aside | 1 |

## Alternatives and non-goals

- The four ways compared per value: `refuse-early-data.md`.
- Not taken for 6: an approval at an older commit; it weakens the gate.

## Design probe
Relies on it: Yes: every start, spec, ship and review. New checks fail open; start gates keep today's answer on an error.
Uncovered: Other test runners are not seen as wide → Not included
General form: "Everything missing, at once": one list per moment (start, spec, commit, ship); a new gate adds a row.
Wins: The search alone names two of #1192's three red tests; the third needs its route named.
Cost: No new agent; one call before a brief, a search under 5 s.
Changeability: Wide-run spellings and the saved-answer folders are two lists.
Loop: the spec's list opens it, the ship's search closes it, a red on GitHub shows what both missed.

## Rollout
- Agreed specs go on; value 4 is silent without the entries.
- `wideRun` has a default: no format step. An older copy refuses a key it does not know: the key goes into a project's config only after every clone has the version, before that into the clone's settings.
- Each part is useful alone; undo is a revert of its PR, or `wideRun: allow`.

## Contract
- New: `story can-start`, `tests old` (read only); `worktree add`/`remove` with `--review --as --lens`; `--part` on check; report line `Not run:`; profile key `wideRun`.
- Changed: several start refusals print as one list; the form of "Old tests" in new specs.
- Unchanged: verdict, tests-first and merge gates, secret scan.

## Test plan
Journey start-list (`test/story/start-list.test.js`):
  1. No agreed spec, no tests, cap full → command and hook print the same three lines; only the hook writes a fact.
  2. One reason → today's text. All settled → the start passes. A locked list → today's answer; an unhandled error → no start. `--as card-reviewer` → usage error.
  3. Race: `can-start` says yes, another agent takes the last place → the hook refuses.
Journey small-gates (`test/unit/early-small-gates.test.js`):
  1. A staged spec over the limit → refused; a longer Critique passes; `warn` prints, `off` is silent.
  2. A new spec without the loop row → the ready check stops; an agreed one goes on.
Journey old-tests (`test/story/old-tests.test.js`):
  1. `story sweep` and `story set --tag` go, `/api/plan` changes → three tests named, one as `saved answers`.
  2. A file without a row, a `drop` without a reason → the ready check stops; an agreed spec goes on.
  3. One old call left → end check and ship refuse; an added "is gone" line, a `keep` row, another `--part` pass.
  4. A changed count the spec does not name → not found: the test states this limit.
  5. The word "sweep" in a title or a comment, `res.on("end", …)` for a gone `end` → no hit; a `changed` entry with a row → no line refused.
  6. `check --part C` green → `built` only while another part is open.
Journey wide-run (`test/install/wide-run.test.js`):
  1. `npm test`, `node --test test/`, 21 files, two lanes, behind `rtk`, in `bash -c` → refused, for the main conversation too.
  2. Passes: a named file, also with a name pattern; `npm test -- <file>` where the script holds no pattern; the words in a commit message, `grep` or `echo`; another repository's folder.
  3. `wideRun: allow` on the branch only → refused; in the clone's settings → passes; no GitHub checks → passes.
Journey review-copy (`test/ship/review-copy.test.js`):
  1. The builder commits → the copy stays; a verdict at the old commit counts as today, at the new head it counts.
  2. Two lenses of one role → two folders; moving one leaves the other's sha.
  3. Cleanup: removing one role's folder keeps the other and the linked content; `trickster cleanup` takes a forgotten one.
Journey old-dashboard (`test/dashboard/old-steps-aside.test.js`):
  1. An old server holds the port, a newer version starts → the new one answers within 5 s.
Rules (unit tests): word matching; `Not run:` asked for once; wide-run spellings.
Test files: `test/story/start-list.test.js`, `test/unit/early-small-gates.test.js`, `test/story/old-tests.test.js`, `test/install/wide-run.test.js`, `test/ship/review-copy.test.js`, `test/unit/early-rules.test.js`, `test/dashboard/old-steps-aside.test.js`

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
Second read (builder) 23-12 at acbd95c7, 8 findings, all taken
- 1: `gone` and `changed` are two kinds → value 3, 4
- 2: handled errors keep today's answer → value 1
- 3: two roles, `--stronger`, the dead command → value 1
- 4: what counts as a hit, the branch's commit → data file
- 5: rollout of the key, word test first → value 7
- 6: the old dashboard comes back (user's note, 23-12) → value 9, part H
- 7: `Loop:` optional for the lint; files added → value 8, Touches
- 8: folder name and removal → value 6
Owner: agreed 23-12, values 57c6dec0, main ae7293d90

## Status
- 23-12: critic and Q&A done. Second read in.
- 23-12: tests first: the "Tests first: refuse early" commit, parts A to H. Next: build C, D, A, E.
- 23-12: built, parts A to H.
