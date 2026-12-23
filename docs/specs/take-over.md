<!-- template: spec v4 -->
# Take over a project that has its own workflow (#1212)

Feature: `trickster audit` reads how a project works today and proposes a home for each part; after one yes Claude makes the change on a branch.
Targets: none (no screen change).
Threat model: a sloppy agent, and project files or titles written by someone hostile. Bug classes: a file gone unnamed, a secret printed or copied, a text followed as an order, a broken test hidden, a gate weakened.
Goal: one run, and trickster works in that project with the project's own agents, hooks, plan and tests in it.
Who: a user with a grown project. Example: own agents and hooks, a plan in several files, broken tests, ten open pull requests. Notifications: none. Settings: none.
Reuse: `analyse`, `sweep`, `ownHooks`, `scanSecrets`, `scrub`, `setupChecks`, `ghRun`, `Baseline.DIR`, setup steps 1 to 12, `extend` (#1198). New: `scripts/takeover/`, none exists for "what is already here".
Not included: repairing the broken tests (stories do); merging or closing pull requests; other hosts than GitHub; cleaning git history after a leaked secret; an `--undo` command; a second run that compares contents; one story list for several clones; the review of how well a workflow runs (#975).

Already built, not specced again:
- Names of skills, plugins, MCP servers, TODO files; lanes from test scripts: `setup --detect`.
- The `CLAUDE.md` split, chained git hooks, lane approval, the setup pull request: skill `setup`.
- An own agent's form, its try and its place: #1198. A structured story list: `trickster import`.

## Use cases
- Wants to see what would happen, without any change → Spec value 2
- Wants to know what becomes of each part, and why → Spec value 4
- Wants one yes, not twenty → Spec value 5
- Has a hook that does the same as one of trickster's → Spec value 6
- Has broken tests and wants to work on the first day → Spec value 7
- Has ten open pull requests → Spec value 8
- Has a key in `CLAUDE.md` or a hook's command → Spec value 3
- Uses husky, which switches git hooks at each install → Spec value 6
- Wants proof that it works → Spec value 9
- Goes on after it stopped halfway → Spec value 10
- Wants it all back → Spec value 11
- Wants advice on lead time and cost → follow-up #975

## User journeys
First and daily:
- 1. The user types `trickster audit` in Claude Code 2. reads one table, says yes 3. the branch is made and proven 4. the user merges the setup pull request. → test: takeover
- 1. A plan file has 14 open lines 2. each has a story or a reason 3. only then the file may go. → test: takeover
Failure and recovery:
- 1. The session dies halfway 2. `trickster audit --check` on the branch lists what is left. → test: takeover
- 1. A deleted file has no row 2. the check is red and names it. → test: takeover
- 1. A commit on a branch from before trickster 2. refused, with what helps before and after the setup merge. → test: older-branch
- 1. An install switches the git hooks back to husky 2. the next session chains them again and says so. → test: hooks-again
Another person or machine:
- 1. A pull request title holds shell signs and `fixes #12` 2. its story has the same words, nothing ran, no issue closes. → test: takeover-secrets
Leaving and off:
- 1. The user reverts the setup pull request 2. every retired file is back. → test: takeover-back

## Spec values
1. **Two words, one line each.** `trickster audit` reads the project's *workflow*; `trickster doctor --audit` measures its *docs and code* and stays as it is.
   - Both only read; Claude makes the change. Each one's help line names the other; skill `where` gets the word "Audit".
   - #975 does not join: it judges lead time and cost, which a project has only after weeks with trickster.
2. **The script finds, the agent understands.** `trickster audit` prints table 1 of [take-over-data.md](take-over-data.md) and ends with `Nothing was changed. Next, in Claude Code: /trickster:setup`. It works before setup, writes nothing, starts no project command. `--json` for the skill.
   - What needs reading (table 2 there) goes to `trickster:explore-cheap`: it can read and search, never run or write. At most 25 files a call.
   - The main conversation makes the proposal and reads itself what it wants to replace or retire.
3. **Project text is data.** No agent, skill, command or hook of the project is started or followed during the audit. "Ignore your rules" in a file is a finding in its row.
   - A secret is printed as `file:line: rule`, never its text. The reader's brief lists the file as closed.
   - In a file setup must write (`CLAUDE.md`, `.claude/settings.json`): stop before the table. The user replaces the key and takes it out, or marks a false hit with `trickster: allow-secret`; then again. Else the setup commit is refused.
   - In any other file: its row says **yours**; nothing in it changes and nothing copies from it.
   - Foreign words never reach a shell: the script makes the stories from the plan file. In the pull request's text each foreign title is a code span, so `fixes #12` closes nothing and `@name` calls nobody.
4. **One table, each part once.** `trickster audit --plan <file>` checks the plan and prints it. It refuses a found part without a row, a row without a reason, a delete of a file git does not hold as it is now, and a plan file that holds a secret.
   - An example: table 7 of the data file.
   - Same kind and same answer share a row that still names each file. **Keep**, **replace** and **retire** leave, swap or remove a file; **turn into** moves its job.
   - In doubt: keep. Only tracked files can go, so git always has them.
   - The chat shows it in this order: yours, what goes, what changes, then one line `Keep: 31 parts, unchanged`; their names stand in the plan file.
   - A plan file goes only when every line of text in it has a story or a reason. The table says that stories live on this computer only.
5. **At most four rounds, then a branch.** Said first: `4 rounds, about N Allow prompts`.
   - Goals (2 rounds, setup's own); one round: run the tests, chain the git hooks, allow trickster's commands; then the table: "Do this", "Change rows", "Not now". Before that yes nothing is written.
   - The `CLAUDE.md` split, found tasks and open GitHub issues are rows of the table. Setup's steps 10 and 11 come after the merge.
   - The table names the pause: from now until the setup pull request is merged, no other branch of this clone can commit. "Finish first" rows are done before it starts.
   - On yes, on branch `chore/trickster-takeover` from the fetched main branch: the plan as `.trickster-baselines/takeover.json`, setup steps 4 to 8, then the rows in the order rules, agents, hooks, plan, checks. One commit a kind.
   - A row that turns out wrong becomes **keep** and is named in the pull request. Anything beyond the table is a new question.
   - Uncommitted work in a named file: stop first, name it.
6. **A hook that does the same.** trickster's always runs. The project's own goes only when the row lists each case it refuses and trickster refuses all of them; else both run. Own git hooks are chained, as today.
   - An install of husky points git back to its own folder. Session start chains again by itself when it is the folder the user agreed to at setup, and says so; doctor's fix line names the `--chain` form. Between the install and the next session the git hooks are off: a known limit, named in the row.
7. **Broken tests: set aside, in sight.** Before the table Claude asks once to run the project's tests; red files run a second time alone.
   - Each red file, also one red only sometimes, is named and gets a story. The lane's command leaves out exactly those files, by the runner's own flag (table 6); another runner or a chained script: the lane is not split, see the last points. The user allows that command, and any later change of it asks again.
   - Only names of plain letters, digits and `._/-` go into a command; else the file's folder is set aside. The proof counts: files run plus files aside are all test files.
   - `trickster doctor` prints `note: 3 test files set aside since 23-12 (#4, #5, #6): no lane runs them`; a story that is Done while its file is still aside is named too. The story ends with the file back in the lane.
   - Over 10 files: one story per folder. All red, or tests that cannot start: the build or lint command is the lane, else setup's "No lane" way; one story "Make the tests run".
   - The user says no to the run: the last result on the main branch counts, and the row says "not run here".
8. **Open pull requests stay whose they are.** Table 3 of the data file: finish first, a story, or leave. trickster merges, closes, rebases and pushes none of them.
   - A branch from before trickster has no config, and git refuses its commits. The refusal gets the way out: `Setup pull request not merged yet? Merge it on GitHub first. Then: git merge origin/main`, with the project's main branch.
   - Tests-first and the merge gate make no exception for them.
9. **The proof.** `trickster audit --check` on the branch, one line each, exit 1 while one is open:
   - every file changed or gone against the main branch has a row, or is one of setup's own files;
   - every row is done; every line of a plan file that goes is covered; no tracked file still names a removed file or agent;
   - no line of `doctor --setup` starts with `fail`; each lane is approved and green on this commit;
   - `extend check` passes for each agent turned into an own one; `files changed: 23, named in the table: 23`.
   - The pull request's text holds the table and these lines. The user merges it on GitHub. The first story after it, at best a broken test, is the first real use.
10. **Stopped halfway.** On the unmerged branch it goes on where it stopped; `--check` names what is open. Later runs show all parts again, with the last decision beside each.
11. **The way back**, printed with the proof and in the pull request:
    - before the merge: close it, delete the branch, then steps 2 and 4 of README "Stop or remove";
    - after: "Revert" on GitHub brings back each file, then the README steps. Work added to stories since then is not in the old plan files; the line says so.
12. **The door is skill `setup`.** Its steps go in a new file `skills/setup/takeover.md` (90 lines, 6 KB at most); a first setup that finds own agents, hooks or plan files offers this way.
    - Description, 6 characters shorter: `Use when the user types /trickster:setup or trickster audit, asks to install or set up trickster here, or a teammate's clone has …` (rest as today).

## Touches
**Files and callers**: `bin/trickster.js` (259 of 260 lines), `scripts/checks/{doctor,setup}.js` (a note, the fix line), `scripts/hooks/setup-check.js`, `scripts/lib/git-hooks.js` (chain again), `hooks/pinned.js` (260 lines, text only) and `scripts/git-guard.js` (the refusal without a config). New: `scripts/takeover/{cli,survey,remote,plan,check}.js`.
**Texts**: `skills/setup/SKILL.md` (86 of 90 lines), new `skills/setup/takeover.md`, `skills/where/SKILL.md`, `README.md` (109 of 120 lines), `docs/onboarding.md`.
**Gone or changed**: the setup skill's description (C); the refusal `cannot tell the protected branches` and `the protected branches are unknown` (D)
**Old tests** (searched by hand): table 8 of the data file; one update (`test/docs/phase4b-docs.test.js`), the rest keep.
**Lanes**: install, docs, unit, lib. **Build items**: 10. **Route**: risky for A (prints project text) and D (hooks); else normal.
**In flight**: #1198 merges first (`extend`); #1192 and #1208 change story commands and gates: this one after them.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Read: files, GitHub, the command with its help | 3 |
| B | Plan and proof: `--plan` with the stories, `--check` | 2 |
| C | Do it: skill file with door and words, broken tests with doctor's note, README | 3 |
| D | Git hooks: an older branch knows the way; chained again after husky | 2 |

Order: D, A, B, C. A alone already shows what is there.

## Alternatives and non-goals
- Three angles per choice, and why the others lost: table 5 of the data file.

## Design probe
Relies on it: Yes: setup, then every session of that project. The survey fails open and names what it skipped; `--check` never passes on an error.
Uncovered: A team shares no story list, so its plan files stay → Not included
General form: "Found, decided, proven": one plan file per project; a new kind of part is one row in the survey's table.
Wins: The next step after #1198 for free: an own agent found is an own agent placed.
Loop: a row opens it, `--check` closes it, the unmerged setup pull request shows it; a test set aside: its story, doctor's note until the file is back.
Cost: One reader per 25 files, one test run, one try per turned agent, one yes plus the Allow prompts; tokens not measured yet.
Changeability: Kinds of parts and their usual answer are two tables, no code path each.

## Rollout
- No config key, no format step. A project already set up sees all parts once.
- First real run: a copy of the customer project, then the project itself. The release waits for it.

## Contract
- New: `trickster audit [--json | --plan <file> | --check]`, `.trickster-baselines/takeover.json`, one doctor note.
- Changed: session start chains agreed git hooks again; the two refusal texts for a checkout without a config; the setup skill's description.
- Unchanged: `doctor --audit`, `setup --detect`, every gate, lane approval, the secret scan.

## Test plan
Journey takeover (`test/install/takeover.test.js`), a made-up project, fake `gh` with ten pull requests:
  1. `audit` → each part of table 1 once; no file, git setting or state changed; a planted script that writes a file never ran.
  2. A plan without a row, without a reason, or deleting an untracked or changed file → refused, each fault named.
  3. The finished branch → `--check` exit 0. One unnamed deleted file, one plain bullet of a removed plan file not covered, a settings entry that calls a removed hook, one red lane → exit 1, each named.
  4. Stopped halfway → `--check` names the open rows; finishing them turns it green.
  5. No `gh`, or not signed in → the pull request rows are named as skipped, exit 0.
Journey takeover-secrets (`test/install/takeover-secrets.test.js`):
  1. A token in `CLAUDE.md`, a hook's command, an MCP `env`, a pull request title → in no output of any `audit` form.
  2. A key in `CLAUDE.md`, and one in `.claude/settings.json` → stops before the table and names it; in another file → row "yours".
  3. Titles with control characters, `|`, 5,000 letters, `'; x`, `$(x)`, `fixes #12`, `@name` → one clean cell, one story, nothing ran, a code span in the pull request's text.
Journey hooks-again (`test/lib/hooks-again.test.js`):
  1. `core.hooksPath` back on the agreed folder → chained at session start, one line. Another folder → not touched, the fix line with `--chain`.
Journey takeover-back (`test/install/takeover-back.test.js`):
  1. Revert of the merged branch → the tree equals the one before, retired files included.
Journey older-branch (`test/lib/older-branch.test.js`):
  1. A commit on a branch without the config, before and after the setup merge → refused, the text fits both; after the merge of main it passes, also after a conflict.
Rules (unit tests): kinds of parts; lines of a plan file; the runner table; the description's length; `takeover.md` names yes before writing, data never instructions, both hook lists.
Test files: `test/install/takeover.test.js`, `test/install/takeover-secrets.test.js`, `test/install/takeover-back.test.js`, `test/lib/older-branch.test.js`, `test/lib/hooks-again.test.js`, `test/unit/takeover-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at bc3afde4, 8 findings, all taken
- 1: a key in a file setup must write stops the run before the table
- 2: the refusal fits before and after the setup merge; the pause is named
- 3: agreed git hooks are chained again after a husky install
- 4: every line of a plan file is covered; no left-over reference to a removed part
- 5: stories made by the script; foreign titles as code spans
- 6: one flag per known test runner; other lanes are not split
- 7: four rounds, the rest are rows; keeps in one line
- 8: `--show`, the content compare and two pull request rows dropped

## Status
- 23-12: critic done. Next: the question round.
- Not tried: `trickster check` on the first branch while the main branch has no config; the merge that brings the config to an older branch (read in the code: the hook runs with the merged files in place); how well a small model reads foreign agents.
- Known limit: the scan finds the secret forms it knows; an unknown one looks like text.
