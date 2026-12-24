<!-- template: spec v4 -->
# Moving onto trickster loses no tests, shows no secrets and waits less (#1274)

Feature: a deleted test needs a reason, no offered permission prints a `.env`, a long check says what it does.
Targets: none (no screen change).
Goal: a project moves over without losing a test, showing a key or waiting hours for nothing.
Who: any project at its move (issue 648), then at every check. Notifications: none new. Settings: none new in `trickster.config.json`.
Reuse: `scan` (`import-map.js`), `rowsOf` (`old-tests.js`), `isTestSource`, `isEnvFile`, `scrub`, `parse` and `commandOf` (`trust-guard.js`), `REPAIRS`, the tail in `check-record.js`.
Not included:
- A test group per target branch (point 7): see Alternatives.
- A test made weaker, not deleted: rule `test-quality`.
- Other secret files (`*.pem`): the user adds a `Read(...)` deny rule.

**Root causes**

| Point | Cause |
|---|---|
| 1 | A deleted test is seen only when a spec names what it calls |
| 3 | Kept rule files are judged before the change, never read again after it |
| 17 | The offered list was chosen by "changes nothing"; what a command *shows* was never asked |
| 4 | A config edit selects by "changed or new" and never looks at `files: []` |
| 5 | The tail goes to the dashboard's record, never to the terminal |
| 6 | Evidence is counted per file, though the cause was one run |

**Checked for point 17** (24-12, made-up `.env`):
- trickster's hooks let `Get-Content`, `Select-String`, `cat` and `grep` on `.env` through (run).
- By Claude Code's docs Bash `cat`, `grep` and the Read tool have the same hole. A `Read(...)` deny rule covers them when they name the file; PowerShell is not promised.
- Not measured in Claude Code: a trial run got no answer from the API. Part B starts with it (Test plan 11).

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
- 1. A kept rule file was not read again 2. `trickster audit --check` names it. → test: takeover-docs
Another person or machine:
- 1. A teammate updates an older install 2. the two readers are gone, said in one line. → test: secret-reads
Leaving and off:
- 1. A user wants the readers back 2. puts them into `.claude/settings.local.json`. → test: secret-reads

## Spec values
**Part A: no test and no old rule is lost from sight**
1. **A deleted test needs a reason.** `trickster check`, GitHub's plan job included, compares the branch with its merge base. A moved test (git's rename detection) is not deleted.
   - What it tested: the project files its imports name at the merge base, also through test helpers. Where imports are not read: a file of the same name (`test_cart.py`, `cart.py`).

   | What it tested | Result |
   |---|---|
   | Found by import, all gone | fine, not listed |
   | At least one still there | needs a reason: `test/cart.test.js: src/cart.js is still there` |
   | Unclear: nothing found, a computed import, a started command, only a same name that is gone | needs a reason: `not clear what it tested` |

   - A reason is a line in a commit message of the branch, `Test dropped: <file>: <reason>`, or a `drop` or `merge` row in the spec's Old tests table. It has at least 4 words; a `merge` row names a test that exists instead.
   - A folder with `/**` may stand for unclear files only.
   - Without one the check is red, names every file at once and prints: `fix: bring it back, or git commit --allow-empty -m "Test dropped: …"`.
2. **The reviewer judges the reason.** `trickster story card review` prints each such file, what is still there and the reason, then: `Judge each reason against the code; one that is not true is blocking.`
3. **A last read of the old docs** closes a take over (`takeover.md`, after the rows, before `--check`). `trickster:explore-cheap` reads each kept rule file, skill and command beside trickster's rules:

   | Group | What happens |
   |---|---|
   | Deprecated, or doubled by a core rule | the line goes |
   | Wrong place | moves to the team playbook |
   | Contradiction | the user chooses; a line against a safety gate goes |

   - All finds are one question to the user. A changed file becomes a **turn into** row with its `items`.
   - Each kept `rules`, `skill` and `command` row gets `read: "<what was found, or fine>"`. Without it `--check` prints `open: <file>: not read again`.

**Part B: no offered permission shows a secret**
4. **Settings.** The offered list loses `PowerShell(Get-Content *)` and `PowerShell(Select-String *)`. Setup and update write deny rules `Read(**/.env)` and `Read(**/.env.*)`, with `Read(!**/.env.example)`, `.sample` and `.template` after them.
   - An update takes the two rules out of `.claude/settings.json` by a step in `REPAIRS` and says so. Only these two texts; `settings.local.json` is never touched.
   - Claude Code then also refuses to *write* a `.env`: the user does that. No `Bash(...)` deny rule: one switches the PowerShell tool off.
5. **A gate in `shell-gates`** refuses, in both shells and for everyone, a command that prints a named env file, and a listing of all environment values (`Get-ChildItem Env:`, `env`, `printenv` alone).
   - Printing: `cat`, `Get-Content`, `head`, `tail`, `less`, `more`, `grep`, `rg`, `Select-String`, `findstr`, `sed`, `awk`, their aliases, and `<`.
   - Passes: the three templates of value 4; the name as a *search pattern* (`grep -rn ".env" src`); `grep -c`, `-l`, `-q`; `cp .env.example .env`; `env NAME=x command`.
   - Text: `Blocked: this prints the secrets in .env. Read .env.example, or ask the user which names are set.`
   - Known limits: a variable, a script, `grep -r` over the folder.
6. **Ship and merge are their own question**, at setup and in `/trickster:settings`: "May trickster open and merge pull requests without asking you each time?"
   - Yes: as today. No: `trickster setup --ship ask` writes ask rules for `trickster ship` and `trickster merge` in both shells; `--ship free` takes exactly these out.
   - The question says: "No" stops a night run at its first pull request, and not what auto merge starts by itself.
   - Existing installs keep their yes.

**Part C: less waiting, one note**
7. **`files: []` means only in the full run, also on a config edit.** No new setting. The check, the plan job and the merge gate leave such a group out and print: `left out: release (files: [], only with --all). Try it: trickster check --lane release`.
   - Not left out: a group with `testGlob`, the `fallbackLane`, a group that had files at the merge base (nobody empties `files` to escape a check), and every group when the base's config is unreadable.
   - "Nothing selected, so everything runs" leaves them out too, unless there is no other group.
8. **A sign of life.** After 2 minutes, then every 5: `release: 12 min (usually 110), last: "seed 41 of 200"`.
   - Usually: the middle of this clone's last 5 green full runs; none: left out.
   - The last line passes the secret scrub and is cut at 120, without control characters.
9. **One bad run is one note.** When more than 5 files count as flaky because of the same red run, one idea `flaky: whole run of lane <name>` holds the count, the time and the first 10 files.
   - That red run then no longer counts against its files. One that turns red alone later gets its own note.

## Touches
**Files and callers**:
- A: new `scripts/checks/deleted-tests.js` for `scripts/checks/cheap-gates.js` and `scripts/story/cli-cards.js`; new `scripts/takeover/docs-pass.js` for `scripts/takeover/check.js`; `skills/setup/takeover.md`
- B: `scripts/install/plugin-settings.js`, `scripts/install/update.js`; new `scripts/lib/secret-rules.js` (the repair) for `scripts/lib/migrations.js`; new `scripts/hooks/secret-read.js` for `scripts/hooks/shell-gates.js`; `scripts/hooks/trust-guard.js` (exports only); new `scripts/install/ship-ask.js` for `scripts/install/setup.js`; `scripts/lib/usage.js`; `skills/setup/SKILL.md`, `skills/setup/reference.md`, `skills/settings/SKILL.md`
- C: `scripts/lanes/plan.js`, `scripts/lanes/unapproved.js`; their callers `scripts/lanes/check.js`, `scripts/lanes/plan-line.js`, `scripts/codex/collect.js`, `scripts/ship/merge-gate.js`; new `scripts/lanes/heartbeat.js` for `scripts/lanes/check-record.js`; `scripts/lanes/history.js`
- `migrations.js` and `setup.js` are full (260 lines). Texts: `docs/checks.md`, a changelog fragment a part.

**Gone or changed**: gone `Get-Content *` (B); gone `Select-String *` (B)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/takeover-rules.test.js` | update | kept rows carry `read` | A |
| `test/unit/takeover-fixes.test.js` | update | the same | A |
| `test/install/setup.test.js` | update | its own copy of the offered list | B |
| `test/lib/test-health-rules.test.js` | update | more than 5 files of one run | C |
| `test/merge/lane-reuse-guards.test.js` | keep | only such groups: all run | C |

**Lanes**: story, install, unit, lib, merge, docs. **Build items**: 9. **Route**: risky (B: a hook and permissions; C: the merge gate's plan).
**In flight**: 1252 changes `scripts/story/cli-cards.js` and merges before part A; 689 lists that file too, the second one merges main. Nothing shared with 1265, 1190 (`agents/card-reviewer.md` stays untouched) and 1272 (the config).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | No test and no old rule is lost from sight | 3 |
| B | No offered permission shows a secret | 3 |
| C | Less waiting, one note for one bad run | 3 |

| Part | Opens | Closes | Who notices if not |
|---|---|---|---|
| A | a deleted test; a kept rule file | back or a reason; its `read` | the red check and the reviewer; `audit --check` |
| B | an offered rule or a read that shows a key | rule gone, read refused | the test over the whole offered list |
| C | a group left out; a silent run; a mass flip | the full run; the group's end; one idea | the printed line; the nightly run |

## Alternatives and non-goals

| Point | Taken | Tune | Drop it |
|---|---|---|---|
| 1 | the check lists, the reviewer judges | a line in the reviewer's text: lost in a big diff | found by luck |
| 3 | a last read, proven by `--check` | more rows before the yes: overlap not known | two rule sets |
| 17 | rules out, deny rules, a gate | only rules out: Bash still prints it | `Select-String KEY *` prints a key |
| 17 ship | an own question | split `trickster *`: new commands prompt | one yes covers a merge |
| 4 | `files: []` as it is meant | `releaseOnly: true`: a second word for it | two hours a config edit |
| 5 | one line every 5 minutes | all output: thousands of lines | the dashboard only |
| 6 | group by the red run | a limit on notes: hides real ones | 354 notes |

Point 7, `lanes[].bases`, is an own story. A pull request pointed at another branch later starts no new GitHub run and would merge without the extra group; doing it right changes every project's workflow file and the merge gate. Until then a group's command can read `GITHUB_BASE_REF` (`env.pass`), on GitHub only.

**Extra prompts a day** (this project, 15-12 to 24-12, one a call):
- Deny rules and the gate: 0, they refuse and never ask.
- The two readers out: at most 31 on average, 77 on the worst day; more where PowerShell is the main shell.
- Ship and merge: Yes 0; No about 39 and 29.

## Design probe
Uncovered: a test emptied, not deleted, and tests per target branch → Not included.
General form: what a branch takes away needs a reason in the branch.
Wins: a lost test shows on the day it goes.
Cost: one git comparison a check; the heartbeat about 25 tokens every 5 minutes.
Changeability: env file names stay in `isEnvFile`, the offered list in `plugin-settings.js`.
Loop: a deleted test opens it, a reason or its return closes it, the red check notices.

## Rollout
- No config format step. The update names `.claude/settings.json` for a pull request, as today.
- An open branch with deleted tests goes red until it has its reasons.
- Undo: revert the part. An older copy ignores the new field in the test history.

## Contract
- New: the commit line `Test dropped: <file or folder/**>: <reason>`; `read` on kept rows of `takeover.json`; `trickster setup --ship ask|free` (asks first, as every `setup`); the check lines of values 1, 7 and 8.

## Test plan
Journey deleted-tests (new `test/story/deleted-tests.test.js`):
  1. module there → red with its name; module gone → green; moved test → green
  2. through a helper, each unclear case, a Python file → as in value 1
  3. a reason in a commit or a spec row → green; 3 words, another file's name, `folder/**` for living code → red
  4. `card review` prints file, module and cleaned reason
Journey takeover-docs (new `test/install/takeover-docs.test.js`):
  5. a kept rule without `read` → `open:`, exit 1; with it → closed
Journey secret-reads (new `test/install/secret-reads.test.js`):
  6. an old install updated → the two rules gone, the user's own kept; a second update changes nothing
  7. each offered rule against the list of printing commands → none matches
  8. `--ship ask` and `free` touch only their own rules
Gate (new `test/unit/secret-read-gate.test.js`):
  9. each printing command and alias, both shells, quotes, capitals, a pipe, `<`, behind rtk → refused, for a subagent too
  10. every "Passes" line of value 5 → silent
Real run (part B, before its code and after):
  11. Claude Code in a trusted trial folder, made-up `.env`: Read, `cat`, `grep`, `Get-Content`, `Select-String` with no rule, today's and the new ones. A failing exception rule becomes a list of names.
Journey release-lane (new `test/unit/release-lane.test.js`):
  12. a new `files: []` group, also beside another config change → left out, named; each "Not left out" case → runs
  13. only such groups → all run; the merge gate and the plan job agree with the check
Journey heartbeat (new `test/unit/check-heartbeat.test.js`):
  14. a made-up clock: silent at 1 min, a line at 2 and 7, none after the end; a key is scrubbed
Journey test-health (`test/lib/test-health-rules.test.js`):
  15. 5 files → 5 notes; 6 of one run → one note; a lone flip later → its own note

## Critique
Not read yet: `trickster:spec-reviewer` next.

## Status
- 24-12: drafted from the code of 0.1.4-dev.453. Not done: the critic, the user's answers, the real run (Test plan 11).
- Open for the user: the two readers (value 4), ship and merge (value 6), the target branch (Not included).
