<!-- template: spec -->
# Take over a project: the tables (#1212)

The tables of [take-over.md](take-over.md); each value there names its table.

## Table 1: what the script reads, without a model

Reads tracked files, git and `gh` only. Starts no project command, writes nothing.

| Part | From | Printed | Reuse |
|---|---|---|---|
| Agents, skills, commands | `.claude/agents/`, `.claude/skills/*/SKILL.md`, `.claude/commands/` | name, size, faults against the form of #1198, same name as a core one | `extend check` (#1198), `sweep` |
| Claude Code hooks | `hooks` in `.claude/settings.json` | event, matcher, the program's file name; never the command line | `readJson` |
| Git hooks | `core.hooksPath`, `.git/hooks`, `.husky/`, `lefthook.yml`, `.pre-commit-config.yaml`; a `prepare` script that sets `core.hooksPath` | folder, hook names | `ownHooks` |
| Rules for agents | each `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/`, `.github/copilot-instructions.md`, `CONTRIBUTING.md` | file, size | `projectFiles` |
| Plan files | names with todo, plan, roadmap, backlog, tasks, status; any `.md` with an open `- [ ]` | file, number of open boxes with their lines | `projectFiles` |
| Checks | `analyse`'s lanes, lint and build scripts | name, script name | `analyse` |
| CI | `.github/workflows/`, other known CI files | file, what starts it; last result on the main branch | `gh run list` |
| Open pull requests | `gh pr list` | number, title, author, branch, red or green, conflict, last change, files | `ghRun` |
| MCP servers, plugins | names only | name | `sweep` |
| Secrets | tracked env files, every file above | `file:line: rule`, never the text | `isEnvFile`, `scanSecrets` |

- No `gh`, no sign-in, or not GitHub: one line says which rows were skipped.
- Every printed name or title: control characters out, 200 characters at most, `|` escaped.
- Left out: trickster's own files (setup's list, both playbooks, `trickster-ci.yml`) and files git ignores.

## Table 2: what an agent must read, and the proposal

| Part | The question a script cannot answer | Proposal |
|---|---|---|
| Agent | What is its job? What does it know about this project? | Judges or tests a build: **turn into** an own agent (#1198), its place set. Same job as a core agent: **replace**, its project facts go to the team playbook. Builds or helps on request: **keep** the file, no entry |
| Skill, command | Is it still used? Does a trickster skill do it? | **Keep**; a command that is a set of steps may **turn into** a skill; a second ship or commit flow: **replace** |
| Hook, same event as one of trickster's | What does it refuse, case by case? | Every case is also refused by trickster, each tried or found in the code: **replace**. One case is not: **keep**, both run |
| Any other hook | Does it still work? | **Keep** |
| Own git hooks | Which of them does trickster run too? | **Keep**, chained after trickster's (`doctor --git-hooks --chain`, setup's own question) |
| `prepare` script that sets `core.hooksPath` | none | **Keep**; the row says: each install turns trickster's git hooks off, session start names it with the fix |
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
| No change for 90 days | leave; the row asks "still wanted?" | the user |
| Changes a file the takeover changes too | named in both rows, so the order is chosen | the user |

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
| `items[]` | per open line of a plan file that goes: `file`, `line`, `story` or `left` with the reason |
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
| 10: decisions in a committed file | compare with setup's config: holds no keep or retire | ask everything again: tiring, so nobody runs it | new hooks and agents stay unseen |
| 11: git and the README | `update --rollback`: holds state and config, not project files | an `--undo` command: a second way to do what a revert does | no way back |
| 12: skill `setup`, one more file | all steps in `SKILL.md`: 4 lines free | a skill of its own: a description over the full budget | the script alone changes nothing |
