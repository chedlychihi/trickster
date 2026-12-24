<!-- template: spec v4 -->
# Moving onto trickster loses no tests, shows no secrets and waits less (#1274)

Feature: a deleted test needs a reason, a `.env` is not printed, a long check says what it does.
Targets: none (no screen change).
Goal: a project moves over without losing a test, showing a key or waiting for nothing.
Who: any project at its move (issue 648), then at every check. Notifications: none new. Settings: none new in `trickster.config.json`.
Reuse: `scan` (`import-map.js`), `rowsOf` (`old-tests.js`), `isTestSource`, `isEnvFile`, `scrub`, `parse` and `commandOf` (`trust-guard.js`), the tail in `check-record.js`.
Not included:
- A test group per target branch (point 7): see Alternatives.
- A test made weaker, not deleted: rule `test-quality`.
- Other secret files (`*.pem`).

**Root causes**

| Point | Cause |
|---|---|
| 1 | A deleted test is seen only when a spec names what it calls |
| 3 | Kept rule files are judged before the change, never read again after it |
| 17 | Commands were offered because they change nothing; what they *show* was never asked |
| 4 | A config edit selects by "changed or new" and never looks at `files: []` |
| 5 | The tail goes to the dashboard's record, never to the terminal |
| 6 | Evidence is counted per file, though the cause was one run |

**Checked for point 17** (24-12, made-up `.env`):
- trickster's hooks let `Get-Content`, `Select-String`, `cat` and `grep` on `.env` through (run).
- By Claude Code's docs Bash `cat`, `grep` and the Read tool run without a prompt too.
- Claude Code itself: not measured, the API refused the trial run (Test plan 10).

## Use cases
- Deletes old tests, and one covers code that stays → Spec value 1
- Reviews such a branch → Spec value 2
- Kept old rules that contradict trickster's → Spec value 3
- Said yes to the offered commands, has keys in `.env` → Spec value 4
- Wants to be asked before a merge → Spec value 6
- Adds a two-hour release test group → Spec value 7
- Waits an hour in front of one line → Spec value 8
- Has one bad run with hundreds of red files → Spec value 9

## User journeys
First and daily:
- 1. A builder deletes 12 tests 2. the check names 2 whose code stays 3. one comes back, one gets a reason. → test: deleted-tests
- 1. The user adds a release test group 2. the check says it was left out. → test: release-lane
- 1. A long group runs 2. a line every five minutes says how long. → test: heartbeat
Failure and recovery:
- 1. A run goes red at once 2. the next is green 3. one note names the run. → test: test-health
- 1. An agent wants to print `.env` 2. it is refused and told what it may read. → test: secret-reads
Another person or machine: none: each clone has its own gate
Leaving and off:
- 1. The user no longer wants to be asked before a merge 2. `trickster setup --ship free`. → test: ship-question

## Spec values
**Part A: no test and no old rule is lost from sight**
1. **A deleted test needs a reason.** `trickster check`, GitHub's plan job included, compares the branch with its merge base. A moved test (git's rename detection) is not deleted.
   - What it tested: the project files the test itself imports, at the merge base. Only without one do these count: imports through a test helper, or a file of the same name (`test_cart.py`, `cart.py`).
   - Imports resolve in the merge base's file list, also `.ts`, `.tsx`, `.jsx`, `.mts`, `.cts`. A module the branch renamed is still there, under its new name. Files `isTestFile` accepts are not own imports.

   | What it tested | Result |
   |---|---|
   | Its own imports, all gone | fine, not listed |
   | An own import still there | needs its own reason: `test/cart.test.js: src/cart.js is still there` |
   | Unclear: only a helper's import or a same name, an own import that resolves to no file there, a computed import, a started command, nothing | needs a reason, one for a folder is enough: `not clear what it tested` |

   - A reason is a line in a commit message of the branch, `Test dropped: <file>: <reason>`, or a `drop` or `merge` row in the spec's Old tests table. It has at least 4 words; a `merge` row names a test that exists instead.
   - The folder form is `<folder>/**`; it never covers a file with an own import still there.
   - Without one the check is red, names every file and prints: `fix: bring it back, or git commit --allow-empty -m "Test dropped: …"`.
2. **The reviewer judges the reason.** `trickster story card review` prints each such file, what is still there and the reason, then: `Judge each reason against the code; one that is not true is blocking.`
3. **A last read of the old docs** closes a take over (`takeover.md`, after the rows, before `--check`). `trickster:explore-cheap` reads each kept rule file, skill and command beside trickster's rules:

   | Group | What happens |
   |---|---|
   | Deprecated, or doubled by a core rule | the line goes |
   | Wrong place | moves to the team playbook |
   | Contradiction | the user chooses; a line against a safety gate goes |

   - All finds are one question to the user. A changed file becomes a **turn into** row with its `items`.

**Part B: no command shows a secret**
4. **A gate in `shell-gates`** refuses, in both shells and for everyone, a command that names an env file, also by a pattern that can match one, unless every place that names it is a harmless use, and a command that lists all environment values.
   - Each row, what passes, the text and the known limits: `docs/specs/moving-project-env-gate.md`.
5. **The Read tool** gets the same gate for env files, by a hook that starts only for them: `if: Read(//**/.env*)`. The form `**/.env*` is relative to the session's folder and would miss other worktrees (not measured yet: Test plan 10).
   - A new `.env` can be written with Write. An existing one is changed through the shell (`>>`, `sed -i`), and the refusal says so.
   - The offered list stays as it is.
   - trickster writes no `Read(...)` deny rule: it also stops writing the file. A user who wrote one keeps it.
6. **Ship and merge are their own question**, at setup and in `/trickster:settings`: "May trickster open and merge pull requests without asking you each time?"
   - Yes: as today. No: `trickster setup --ship ask` writes ask rules for `trickster ship` and `trickster merge` in both shells; `--ship free` takes exactly these out.
   - The question says: "No" stops a night run at its first pull request, and not what auto merge starts by itself.
   - Existing installs keep their yes, unasked.

**Part C: less waiting, one note**
7. **`files: []` means only in the full run, also on a config edit.** No new setting. The check, the plan job and the merge gate leave such a group out and print: `left out: release (files: [], only with --all). Try it: trickster check --lane release`.
   - Not left out: a group that is the `fallbackLane` now or was at the merge base, one with `testGlob` now, one that had `files` or `testGlob` there, any group when the base's config is unreadable.
   - "Nothing selected, so all run" leaves them out too, unless there is no other group.
   - The rule stands once, inside `makePlan`; merge gate and ready check use it. It gets `baseConfig`, the config at the merge base (null: unreadable); `configLanes` keeps its meaning. The ready check passes the config it reads.
   - **Never first at the release:** `trickster doctor`, `check --all` before it starts, and the left-out line name each such group without a green run of its present command: `release: never green with this command`. They read this clone's records, so not on GitHub.
   - Its usual time (never run: its own `timeoutMinutes`) over the job limit `ci.minutes`: `warning: release takes 130 min, a GitHub job stops at 60`.
8. **A sign of life.** After 2 minutes, then every 5: `release: 12 min (usually 110), last: "seed 41 of 200"`.
   - Usually: the middle of this clone's last 5 green full runs; none: left out.
   - The last line passes the secret scrub and is cut at 120, without control characters.
9. **One bad run is one note.** When more than 5 files count as flaky because of the same red run, one idea `flaky: whole run of lane <name>` holds the count, the time and the first 10 files.
   - That red run then no longer counts against its files. One that turns red alone later gets its own note.

## Touches
**Files and callers**:
- B: new `scripts/hooks/secret-read.js` (with `scripts/hooks/secret-words.js`) for `scripts/hooks/shell-gates.js` and `hooks/hooks.json`; `scripts/hooks/trust-guard.js` (exports only); new `scripts/install/ship-ask.js` for `scripts/install/setup.js` (full: 260 lines); `scripts/lib/usage.js`; `skills/setup/SKILL.md`, `skills/setup/reference.md`, `skills/settings/SKILL.md`
- C: `scripts/lanes/plan.js` (the rule), `scripts/lanes/unapproved.js`, `scripts/lanes/check.js`, `scripts/lanes/plan-line.js`, `scripts/codex/collect.js`, `scripts/ship/merge-gate.js`, `scripts/story/ready-check.js`, `scripts/checks/doctor.js`; new `scripts/lanes/heartbeat.js` for `scripts/lanes/check-record.js`; `scripts/lanes/history.js`
- A: new `scripts/checks/deleted-tests.js` for `scripts/checks/cheap-gates.js` and `scripts/story/cli-cards.js`; `scripts/checks/old-tests.js` (one export), `scripts/checks/secrets.js`; `skills/setup/takeover.md`
- Texts: `docs/checks.md`, one changelog fragment.

**Gone or changed**: none: no command, flag or text goes away
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/install/fast-hooks-count.test.js` | update | one row for the Read tool | B |
| `test/lib/test-health-rules.test.js` | update | more than 5 files of one run | C |
| `test/merge/lane-reuse-guards.test.js` | keep | only such groups: all run | C |
| `test/unit/rerun-failed.test.js` | update | its deleted test now gives a reason | A |

**Lanes**: story, install, unit, lib, merge, docs. **Build items**: 9. **Route**: risky (B: a hook and permissions; C: the merge gate's plan).
**In flight**: 1252 changes cli-cards.js, ready-check.js and doctor.js: these three came last, after its merge. 1190 also changes doctor.js: the second merges main. 689 (on hold, tests but no code) will change cli-cards.js: it merges main. Nothing shared with 1265 and 1272.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | No test and no old rule is lost from sight | 3 |
| B | No command shows a secret | 3 |
| C | Less waiting, one note for one bad run | 3 |

Opened by; closed by; noticed by:
- **A**: a deleted test, a kept rule file; back or a reason, the last question; the red check and the reviewer, nobody but the user.
- **B**: a command or Read that shows a key; refused; the refusal, the tests over every offered rule.
- **C**: a group left out, a silent run, a mass flip; a green full run, the group's end, one idea; doctor and `check --all`.

One branch, one pull request, built in the order B, C, A.

## Alternatives and non-goals

| Point | Taken | Tune | Drop it |
|---|---|---|---|
| 1 | the check lists, the reviewer judges | only a reviewer's line: lost in a big diff | found by luck |
| 3 | a last read, one question | more rows before the yes: overlap not known | two rule sets |
| 17 | a gate | the readers out: 31 prompts a day, closes no more; deny rules: stop writing too | a key is printed |
| 17 ship | an own question | split `trickster *`: new commands prompt | one yes covers a merge |
| 4 | `files: []` as it is meant | `releaseOnly: true`: a second word for it | two hours a config edit |
| 5 | one line every 5 minutes | all output: thousands of lines | the dashboard only |
| 6 | group by the red run | a limit on notes: hides real ones | 354 notes |

Point 7, `lanes[].bases`, is an own story: a pull request pointed at another branch later starts no new GitHub run and would merge without the extra group. It changes every project's workflow file. Until then a group's command can read `GITHUB_BASE_REF` (`env.pass`).

**Extra prompts a day** (this project, 15-12 to 24-12): the gate 0; it would have refused 2 of 814 PowerShell calls. Ship and merge: Yes 0; No about 39 and 29.

## Design probe
Uncovered: a test emptied, not deleted, and tests per target branch → Not included.
General form: what a branch takes away needs a reason in the branch.
Wins: a lost test shows at once.
Cost: of the last 100 merges 5 deleted 22 test files, 10 with a living own import. The heartbeat: 25 tokens every 5 minutes.
Changeability: env file names stay in `isEnvFile`, harmless uses in one place (`scripts/hooks/secret-words.js`).
Loop: a deleted test opens it, a reason or its return closes it, the red check notices.

## Rollout
- No config step, no change to anybody's settings.
- An open branch with deleted tests is red until it has reasons.
- Undo: revert.

## Contract
- New: the commit line `Test dropped: <file or folder/**>: <reason>`; `trickster setup --ship ask|free` (asks first, as every `setup`); the lines of values 1, 7 and 8.

## Test plan
Journey deleted-tests (new `test/story/deleted-tests.test.js`):
  1. module there → red with its name; module gone → green; moved test → green; module renamed → red with the new name
  2. an own import beside a helper's → the own one decides; only a helper's, each unclear case, a Python file → unclear; a `.ts` import → found
  3. a reason in a commit or a spec row → green; 3 words, another file's name, `folder/**` for living code → red
  4. `card review` prints file, module and cleaned reason
Journey secret-reads (new `test/unit/secret-read-gate.test.js`):
  5. each "Refused" row of the side file, every command and alias, both shells, quotes, capitals, behind rtk → refused, for a subagent too
  6. every "Passes" line → silent; Read of `.env` and `.env.local` → refused, of `.env.example` → silent; Write of a new `.env` → silent; a broken line → judged by its words
  7. each offered rule that matches a printing command is refused by the gate
Journey ship-question (new `test/install/ship-question.test.js`):
  8. `--ship ask` and `free` touch only their own rules, the user's stay
  9. not answered, or an update → nothing changes
Real run (part B, before its code and after):
  10. Claude Code in a trusted trial folder, made-up `.env`: Read, Write, `cat`, `grep`, `Get-Content`, `Select-String`; also Write and Edit of an existing `.env`, and that the `if` line starts the hook, in a worktree outside the session folder too
Journey release-lane (new `test/unit/release-lane.test.js`):
  11. a new `files: []` group, also beside another config change → left out, named; each "Not left out" case → runs; a branch that clears `fallbackLane` → the old fallback group runs
  12. only such groups → all run; merge gate, plan job and ready check agree
  13. never green, green with an older command, green now → named, named, silent; over the job limit → the warning
Journey heartbeat (new `test/unit/check-heartbeat.test.js`):
  14. a made-up clock: silent at 1 min, a line at 2 and 7, none after the end; a key is scrubbed
Journey test-health (`test/lib/test-health-rules.test.js`):
  15. 5 files → 5 notes; 6 of one run → one note; a lone flip later → its own note

## Critique
Critic: spec-reviewer 24-12 at a81c0339, 8 findings
- 1: taken, both readers stay offered, no repair step, known limits named → Spec value 4 and 5
- 2: taken, patterns and unfiltered pipes are refused, the text names the way out → Spec value 4
- 3: taken, the own imports decide, a helper's import is unclear → Spec value 1
- 4: taken, doctor, the full run and the left-out line name what was never green, with the job limit → Spec value 7
- 5: taken, one rule in `makePlan`, merge gate and ready check use it → Spec value 7
- 6: taken, Test plan 7 asks the gate, not the list → Spec value 4; its second half (the take over trap) went with the repair step
- 7: taken, no deny rules, the gate covers the Read tool → Spec value 5
- 8: taken, one pull request in the order B, C, A, no `read` field, line on 689 corrected → Spec value 3

Builder's read (`Pass: builder`) 24-12 at 5112d0ef, 5 findings, all taken
- 1: taken, narrower refusals and the list of what passes → Spec value 4, side file
- 2: taken, `Read(//**/.env*)`, an existing `.env` is changed through the shell, both measured → Spec value 5
- 3: taken, `isEnvFile`, `env` alone, nested commands and broken lines → Spec value 4, side file
- 4: taken, imports resolved at the merge base, unresolved is unclear, renamed is still there → Spec value 1
- 5: taken, `baseConfig` for `makePlan`, the old fallback group still runs → Spec value 7
Owner: recommended answers, unattended 24-12, values f7e4e32a, main 4e910a964

## Status
- 24-12: drafted, the critic read it, all 8 findings written in. The two PowerShell readers are settled: they stay.
- Open for the user: ship and merge as their own question (value 6), a test group per target branch as an own story.
- The builder's read is written in. Next: the user's answers, then the real run (Test plan 10) and the tests.
- 24-12: tests first: the commit "Tests first: moving project (failing)". Not written: Test plan 10 (by hand).
