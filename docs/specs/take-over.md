<!-- template: spec v4 -->
# Take over a project that has its own workflow (#1212)

Feature: `trickster audit` reads how a project works today and proposes a home for each part; after one yes Claude makes the change on a branch.
Targets: none (no screen change).
Threat model: a sloppy agent, and project files or titles written by someone hostile. Bug classes: a file gone unnamed, a secret printed or copied, a text followed as an order, a broken test hidden, a gate weakened.
Goal: one run, and trickster works in that project with the project's own agents, hooks, plan and tests in it.
Who: a user with a grown project. Example: own agents and hooks, a plan in several files, broken tests, ten open pull requests. Notifications: none. Settings: none.
Reuse: `analyse`, `sweep`, `ownHooks`, `scanSecrets`, `scrub`, `setupChecks`, `ghRun`, `Baseline.DIR`, setup steps 1 to 12, `extend` (#1198). New: `scripts/takeover/`, none exists for "what is already here".
Not included: repairing the broken tests (stories do); merging or closing pull requests; other hosts than GitHub; cleaning git history after a leaked secret; an `--undo` command; one story list for several clones; the review of how well a workflow runs (#975).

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
- Wants proof that it works → Spec value 9
- Runs it again later, or after it stopped halfway → Spec value 10
- Wants it all back → Spec value 11
- Wants advice on lead time and cost → follow-up #975

## User journeys
First and daily:
- 1. The user types `trickster audit` in Claude Code 2. reads one table, says yes 3. the branch is made and proven 4. the user merges the setup pull request. → test: takeover
- 1. A plan file has 14 open lines 2. each has a story or a reason 3. only then the file may go. → test: takeover
Failure and recovery:
- 1. The session dies halfway 2. `trickster audit --check` on the branch lists what is left. → test: takeover
- 1. A deleted file has no row 2. the check is red and names it. → test: takeover
- 1. A commit on a branch from before trickster 2. refused, with the one command that helps. → test: older-branch
Another person or machine:
- 1. A teammate adds a hook later 2. the next audit shows that hook only. → test: takeover-again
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
   - A file with a secret is printed as `file:line: rule`. The reader's brief lists it as closed; the main conversation reads it through `trickster audit --show <file>`, which blanks the secret. Env files are never shown.
   - Its row says **yours**: replace the key, take it out. Until then nothing in it changes and nothing copies from it; today's secret scan refuses the commit.
4. **One table, each part once.** `trickster audit --plan <file>` checks the plan and prints it. It refuses a found part without a row, a row without a reason, and a delete of a file git does not hold as it is now.

   | # | Found | Do | Becomes, or why |
   |---|---|---|---|
   | 1 | agent `api-tester` | turn into | own agent, after each build, only reports |
   | 2 | agent `code-reviewer` | replace | `card-reviewer` does it; 3 project facts go to the team playbook |
   | 3 | hook `block-main.js` (before Bash) | replace | trickster refuses both its cases: commit and push on `main` |
   | 4 | hook `format.js` (after Edit) | keep | trickster formats nothing |
   | 5 | `docs/plan.md`, `TODO.md` | turn into | 14 open lines: 11 stories, 3 already done; the files go |
   | 6 | `npm test` | turn into | lane `unit`: 117 of 120 test files; 3 are red today, each gets a story |
   | 7 | `.github/workflows/deploy.yml` | keep | trickster does not deploy |
   | 8 | command `old-sync` | retire | it calls a script that is gone |
   | 9 | PR 12 "Invoice export", yours, green | finish first | merge it on GitHub before this one |
   | 10 | PR 9 "New login", yours, red | turn into | story "Finish PR #9: New login" |
   | 11 | `CLAUDE.md:41` holds a key | yours | replace the key, then take it out |

   - Same kind and same answer share a row that still names each file. **Keep**, **replace** and **retire** leave, swap or remove a file; **turn into** moves its job.
   - In doubt: keep. Only tracked files can go, so git always has them.
5. **One yes, then a branch.** The question tool shows the table: "Do this", "Change rows", "Not now". Before the yes nothing is written.
   - Setup's own questions (goals, brief) come before the table. Allow prompts stay: they are gates.
   - On yes, on branch `chore/trickster-takeover` from the fetched main branch: the plan as `.trickster-baselines/takeover.json`, setup steps 4 to 8, then the rows in the order rules, agents, hooks, plan, checks. One commit a kind.
   - A row that turns out wrong becomes **keep** and is named in the pull request. Anything beyond the table is a new question.
   - Uncommitted work in a named file: stop first, name it.
6. **A hook that does the same.** trickster's always runs. The project's own goes only when the row lists each case it refuses and trickster refuses all of them; else both run. Own git hooks are chained, as today.
7. **Broken tests: set aside, in sight.** Before the table Claude asks once to run the project's tests; red files run a second time alone.
   - Each red file, also one red only sometimes, is named and gets a story. The lane's command leaves out exactly those files; the user allows that command, and any later change of it asks again.
   - `trickster doctor` prints `note: 3 test files set aside since 23-12 (#4, #5, #6): no lane runs them`; a story that is Done while its file is still aside is named too. The story ends with the file back in the lane.
   - Over 10 files: one story per folder. All red, or tests that cannot start: the build or lint command is the lane, else setup's "No lane" way; one story "Make the tests run".
   - The user says no to the run: the last result on the main branch counts, and the row says "not run here".
8. **Open pull requests stay whose they are.** Table 3 of the data file: finish first, a story, or leave. trickster merges, closes, rebases and pushes none of them.
   - A branch from before trickster has no config, and git refuses its commits. The refusal gets the way out: `Is this branch older than trickster here? Merge your main branch into it, e.g. git merge origin/main`.
   - Tests-first and the merge gate make no exception for them.
9. **The proof.** `trickster audit --check` on the branch, one line each, exit 1 while one is open:
   - every file changed or gone against the main branch has a row, or is one of setup's own files;
   - every row is done; every open line of a plan file that goes has a story or a reason;
   - no line of `doctor --setup` starts with `fail`; each lane is approved and green on this commit;
   - `extend check` passes for each agent turned into an own one; `files changed: 23, named in the table: 23`.
   - The pull request's text holds the table and these lines. The user merges it on GitHub. The first story after it, at best a broken test, is the first real use.
10. **A second run asks only what is new.** Parts are compared with the plan file by content: `Nothing new: 23 parts as decided on 23-12`, or rows for what was added, changed or came back.
    - On the unmerged branch it goes on where it stopped. A keep is not asked again.
11. **The way back**, printed with the proof and in the pull request:
    - before the merge: close it, delete the branch, then steps 2 and 4 of README "Stop or remove";
    - after: "Revert" on GitHub brings back each file, then the README steps. Work added to stories since then is not in the old plan files; the line says so.
12. **The door is skill `setup`.** Its steps go in a new file `skills/setup/takeover.md` (90 lines, 6 KB at most); a first setup that finds own agents, hooks or plan files offers this way.
    - Description, 6 characters shorter: `Use when the user types /trickster:setup or trickster audit, asks to install or set up trickster here, or a teammate's clone has …` (rest as today).

## Touches
**Files and callers**: `bin/trickster.js` (259 of 260 lines), `scripts/checks/doctor.js` (a note), `hooks/pinned.js` (260 lines, text only) and `scripts/git-guard.js` (the refusal without a config). New: `scripts/takeover/{cli,survey,remote,plan,check}.js`.
**Texts**: `skills/setup/SKILL.md` (86 of 90 lines), new `skills/setup/takeover.md`, `skills/where/SKILL.md`, `README.md` (109 of 120 lines), `docs/onboarding.md`.
**Gone or changed**: the setup skill's description (C); the refusal `cannot tell the protected branches` and `the protected branches are unknown` (D)
**Old tests** (searched by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/phase4b-docs.test.js` | update | `COMMANDS` gets `audit` | A |
| `test/install/setup-sweep.test.js` | keep | reads the setup skill, 90 lines at most | C |
| `test/install/setup.test.js`, `test/unit/budgets.test.js`, `test/docs/phase4b-docs-targets.test.js` | keep | names in help and README; sizes | C |
| `test/lib/phase2-git-hooks.test.js`, `test/unit/git-hooks-chain.test.js` | keep | still refused; no test reads the changed text | D |

**Lanes**: install, docs, unit, lib. **Build items**: 11. **Route**: risky for A (prints project text) and D (hooks); else normal.
**In flight**: #1198 merges first (`extend`); #1192 and #1208 change story commands and gates: this one after them.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Read: files, GitHub, `--show`, the command with its help | 4 |
| B | Plan and proof: `--plan`, `--check`, the second run | 3 |
| C | Do it: skill file with door and words, broken tests with doctor's note, README | 3 |
| D | An older branch knows the way | 1 |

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
- New: `trickster audit [--json | --show <file> | --plan <file> | --check]`, `.trickster-baselines/takeover.json`, one doctor note.
- Changed: the two refusal texts for a checkout without a config; the setup skill's description.
- Unchanged: `doctor --audit`, `setup --detect`, every gate, lane approval, the secret scan.

## Test plan
Journey takeover (`test/install/takeover.test.js`), a made-up project, fake `gh` with ten pull requests:
  1. `audit` → each part of table 1 once; no file, git setting or state changed; a planted script that writes a file never ran.
  2. A plan without a row, without a reason, or deleting an untracked or changed file → refused, each fault named.
  3. The finished branch → `--check` exit 0. One unnamed deleted file, one open plan line without a story, one red lane → exit 1, each named.
  4. Stopped halfway → `--check` names the open rows; finishing them turns it green.
  5. No `gh`, or not signed in → the pull request rows are named as skipped, exit 0.
Journey takeover-secrets (`test/install/takeover-secrets.test.js`):
  1. A token in `CLAUDE.md`, a hook's command, an MCP `env`, a pull request title → in no output of any `audit` form.
  2. `--show` blanks it; an env file and a path outside the project are refused.
  3. Titles and names with control characters, `|` or 5,000 letters → one clean, cut cell.
Journey takeover-again (`test/install/takeover-again.test.js`):
  1. Unchanged → one line, nothing asked. One new hook, one changed agent, one retired file back → those three only.
  2. A story Done, its test file still aside → doctor names it; exit code as before.
Journey takeover-back (`test/install/takeover-back.test.js`):
  1. Revert of the merged branch → the tree equals the one before, retired files included.
Journey older-branch (`test/lib/older-branch.test.js`):
  1. A commit on a branch without the config → still refused, the text names the merge; after the merge the commit passes, also after a conflict.
Rules (unit tests): kinds of parts; open boxes by line; content compare; the description's length; `takeover.md` names yes before writing, data never instructions, both hook lists.
Test files: `test/install/takeover.test.js`, `test/install/takeover-secrets.test.js`, `test/install/takeover-again.test.js`, `test/install/takeover-back.test.js`, `test/lib/older-branch.test.js`, `test/unit/takeover-rules.test.js`

## Critique

## Status
- 23-12: drafted from the code, nothing run. Next: critic, then questions.
- Not tried: `trickster check` on the first branch while the main branch has no config; the merge that brings the config to an older branch (read in the code: the hook runs with the merged files in place); how well a small model reads foreign agents.
- Known limit: the scan finds the secret forms it knows; an unknown one looks like text.
