<!-- template: spec -->
# Take over a project: the tables

Belongs to `take-over.md`; each value there names its table. Rules for the builder: `take-over-builder.md`.

## Table 1: what the script reads, without a model

Reads tracked files, git and `gh` only. Starts no project command, writes nothing.

| Part | From | Printed | Reuse |
|---|---|---|---|
| Agents, skills, commands | `.claude/agents/`, `.claude/skills/*/SKILL.md`, `.claude/commands/` | name, size, faults against the form of #1198, same name as a core one | `extend check` (#1198), `sweep` |
| Claude Code hooks | `hooks` in `.claude/settings.json` | event, matcher, the program's file name; never the command line | `readJson` |
| Git hooks | `core.hooksPath`, `.git/hooks`, `.husky/`, `lefthook.yml`, `.pre-commit-config.yaml`; a `prepare` script that sets `core.hooksPath` | folder, hook names | `ownHooks` |
| Rules for agents | each `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/`, `.github/copilot-instructions.md`, `CONTRIBUTING.md` | file, size | `projectFiles` |
| Plan files | names with todo, plan, roadmap, backlog, tasks, status; any `.md` with an open `- [ ]` | file, number of lines of text, open boxes with their lines | `projectFiles` |
| Checks | `analyse`'s lanes, lint and build scripts | name, script name | `analyse` |
| CI | `.github/workflows/`, other known CI files | file, what starts it; last result on the main branch | `gh run list` |
| Open pull requests | `gh pr list` | number, title, author, branch, red or green, conflict, last change, files | `ghRun` |
| Open GitHub issues | `gh issue list` | number, title | `ghRun` |
| MCP servers, plugins | names only | name | `sweep` |
| Secrets | tracked env files, every file above | `file:line: rule`, never the text | `isEnvFile`, `scanSecrets` |

- No `gh`, no sign-in, or not GitHub: one line says which rows were skipped.
- Every printed name, title, `to`, `why` and item: control characters out, 200 characters at most, `|` escaped.
- Left out: trickster's own files (setup's list, both playbooks, `trickster-ci.yml`) and files git ignores.

## Table 2: what an agent must read, and the proposal

| Part | The question a script cannot answer | Proposal |
|---|---|---|
| Agent | What is its job? What does it know about this project? | Judges or tests a build: **turn into** an own agent (#1198), its place set. Same job as a core agent: **replace**, its project facts go to the team playbook. Builds or helps on request: **keep** the file, no entry |
| Skill, command | Is it still used? Does a trickster skill do it? | **Keep**; a command that is a set of steps may **turn into** a skill; a second ship or commit flow: **replace** |
| Hook, same event as one of trickster's | What does it refuse, case by case? | Every case is also refused by trickster, each tried or found in the code: **replace**. One case is not: **keep**, both run |
| Any other hook | Does it still work? | **Keep** |
| Own git hooks | Which of them does trickster run too? | **Keep**, chained after trickster's (`doctor --git-hooks --chain`, setup's own question) |
| `prepare` script that sets `core.hooksPath` | none | **Keep**; the row says: each install turns trickster's git hooks off until the next session starts, which chains them again |
| `CLAUDE.md`, other rule files | Which lines are working rules, which contradict trickster's? | Setup's split table (stays, team, owner, architecture). A line against a safety gate: **retire**, named word for word |
| Plan file | Which items are open, done, twice, or no task at all? | Solo: **turn into** stories, then the file goes. A team: **keep**, only the ticked items become stories (a story list belongs to one clone) |
| Test, lint, build command | Which are red today? | **Turn into** a lane; broken test files by value 7 |
| CI file | Does it do more than the lanes (deploy, release)? | **Keep**. Same commands only, and checks run on GitHub: **replace** |
| Nobody knows what it is for | none | **Keep**; the row says so |

- **Replace** and **retire** need a reason a person can check: the file and line, or the trickster part by name.
- In doubt the proposal is **keep**.

## Table 3: open pull requests

trickster never merges, closes, rebases or pushes to one of them here.

| State | Proposal | Who acts |
|---|---|---|
| The user's, green, no conflict | finish first, on GitHub, the way they do today | the user, before the setup pull request |
| The user's, red, a draft or in conflict | a story "Finish PR #12: <title>" in the Inbox; the branch stays | later, as a story |
| Somebody else's | leave; it merges as before | its author |

How a story finishes such a pull request:
- The branch gets the main branch merged in, so it has the config; until then git refuses commits there and says so (value 8).
- A fix or a feature built before trickster has no failing test first, and the merge gate stays as it is. A new branch starts with the failing tests, then takes over the old commits with their authors; its pull request names the old one, which the user closes.
- Or the user merges the old one on GitHub, outside trickster. The row says that no trickster check ran.

## Table 4: the plan file, `.trickster-baselines/takeover.json`

Committed, so a teammate and the next run read the same decisions.

| Key | Holds |
|---|---|
| `at`, `base` | day, commit the project was read at |
| `parts[]` | `id` (kind and path, `pr:12` for a pull request), `sha` of what was read, `do`, `to`, `why` |
| `items[]` | for every line of text of a plan file that goes: `file`, `lines` (`12-30`), `story` or `left` with the reason |
| `broken[]` | per test file set aside: `file`, `story` |

## Table 5: alternatives

The number is the Spec value; the three right columns say why each lost.

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 1: two words, split | `setup --audit`: the user asked for `trickster audit` | rename `doctor --audit`: some 25 texts and gate messages for a word friends never type | the clash misleads |
| 2: script, then a reader without a shell | `--detect` grown: it promises no network, and setup reads it always | a new agent: a description over the budget | the model lists files and misses some |
| 4: plan file, checked | setup's summary: no trace, nothing to compare | an importer per project: code to write and review each time | nobody sees what goes |
| 5: Claude edits, script proves | more setup steps without proof | a script edits: it cannot turn an agent's text into the form | the user does it by hand |
| 6: the project's hook goes only when all its cases are covered | always keep both: two refusals for one thing, slower | always replace: a rule of the project is lost | nobody knows which one spoke |
| 7: aside in the lane's command | compare with the main branch (`replay-red.js`): only `node --test`, red files run twice at each merge | a config key for red tests: a new gate to guard | first day blocked, or hidden |
| 8: story or finish first | adopt them with a gate exception: weaker | wait until all ten are merged: weeks | commits refused without a hint |
| 6: agreed git hooks chained again | print the right command: repeated after every install | trickster's folder inside husky's: changes a file of the project | the guard is off most of the time |
| 10: goes on where it stopped | a compare by content: after the release | ask everything again: tiring | a broken-off run starts over |
| 11: git and the README | `update --rollback`: holds state and config, not project files | an `--undo` command: a second way to do what a revert does | no way back |
| 12: skill `setup`, one more file | all steps in `SKILL.md`: 4 lines free | a skill of its own: a description over the full budget | the script alone changes nothing |

## Table 6: leaving a test file out

| Runner | Flag |
|---|---|
| jest | `--testPathIgnorePatterns <file>` |
| vitest | `--exclude <file>` |
| pytest | `--ignore=<file>` |
| `node --test` | the files are named, without the ones aside |

- Checked on a real project of each kind before the build (Test plan: made-up projects only).
- Any other runner, or a script that chains commands: the lane is not split. The build or lint command is the lane, and one story says "Make the tests run".

Odd cases (value 7):
- Only names of plain letters, digits and `._/-` go into a command; else the file's folder is set aside. `--check` blocks on a `broken[]` entry with no story, or whose file or folder is not at the base. A folder entry covers its files. Each test file no lane command names and nothing sets aside, and each `--exclude` or `--ignore` path without an entry, is named in a `note:` and in the pull request (every name; excluded paths first, each by name; of the rest a folder with more than 10, or past 20 files every folder with several, is one line). A test file is a `test` or `spec` name, or a script under `test/` or `__tests__/`; other languages are said not to be looked at; it blocks nothing.
- Over 10 files: one story per folder. All red, or tests that cannot start: the build or lint command is the lane, else setup's "No lane" way; one story "Make the tests run".
- The user says no to the run: the last result on the main branch counts, and the row says "not run here".

## Table 7: what the user sees, an example

| # | Found | Do | Becomes, or why |
|---|---|---|---|
| 1 | agent `api-tester` | turn into | own agent, after each build, only reports |
| 2 | agent `code-reviewer` | replace | `card-reviewer` does it; 3 project facts go to the team playbook |
| 3 | hook `block-main.js` (before Bash) | replace | trickster refuses both its cases: commit and push on `main` |
| 4 | hook `format.js` (after Edit) | keep | trickster formats nothing |
| 5 | `docs/plan.md`, `TODO.md` | turn into | 41 lines: 11 stories, 3 done, the rest is explanation; the files go |
| 6 | `npm test` | turn into | lane `unit`: 117 of 120 test files; 3 are red today, each gets a story |
| 7 | `.github/workflows/deploy.yml` | keep | trickster does not deploy |
| 8 | command `old-sync` | retire | it calls a script that is gone |
| 9 | PR 12 "Invoice export", yours, green | finish first | merge it on GitHub before this one |
| 10 | PR 9 "New login", yours, red | turn into | story "Finish PR #9: New login" |
| 11 | `scripts/sync.sh:4` holds a key | yours | replace the key, then take it out |

## Table 8: old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/phase4b-docs.test.js` | update | `COMMANDS` gets `audit` | A |
| `test/install/setup-sweep.test.js` | keep | reads the setup skill, 90 lines at most | C |
| `test/install/setup.test.js`, `test/unit/budgets.test.js`, `test/docs/phase4b-docs-targets.test.js` | keep | names in help and README; sizes | C |
| `test/lib/phase2-git-hooks.test.js`, `test/unit/git-hooks-chain.test.js` | keep | still refused; no test reads the changed text | D |

## Spec values
See the main spec, [take-over.md](take-over.md).

## Test plan
See the main spec, [take-over.md](take-over.md).

## Status
See the main spec, [take-over.md](take-over.md).
