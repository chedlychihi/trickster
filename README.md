# trickster

## Get started

trickster is a workflow for [Claude Code](https://claude.com/claude-code). Each change is a story: a short spec Q&A,
failing tests first, then agents build and review it, local checks pass, and a merge train merges it. A local
dashboard shows every story's stage.

### Install (Windows, PowerShell)

You need Node 22 or later, git, Claude Code 2.1.275 or later, and the GitHub CLI signed in (`gh auth login`).
Your project is a git repository with a GitHub `origin`. Setup proposes test commands for JavaScript/TypeScript and
Python; for another language, tell Claude the command.

1. In PowerShell at your project's root, one of these two pairs
   (`--sparse` leaves out tests and docs; a Claude Code that refuses it: drop it).
   The latest stable release (from release 0.1.4 on):
   ```powershell
   claude plugin marketplace add chedlychihi/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
   claude plugin install trickster@trickster --scope project
   # or the newest development version:
   claude plugin marketplace add chedlychihi/trickster#main --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
   claude plugin install trickster@trickster --scope project
   ```
2. Start Claude Code in the project and type `/trickster:setup`. Claude reads the repository and asks about your
   goals: solo or team, live or not, speed or safety first, where checks run (this PC or GitHub CI). It proposes a
   check profile from the answers, then shows one summary (branches, test commands); nothing is written before your OK.
   It then writes `trickster.config.json`, saves the pinned copy, installs the git safety hooks (if the project has its
   own hooks, it asks before chaining them) and asks you to Allow each test command once (and whether to allow
   trickster's own commands). From a development version, it sets the dev channel.
3. Check it: ask Claude to run `trickster doctor --setup`; every line should be `ok`. Setup offers to put `trickster`
   on your own PATH (`trickster setup --shim`) so you can run `trickster doctor` in PowerShell too.
4. Commit `trickster.config.json`, `.gitignore`, `.claude/settings.json`, `CLAUDE.md` and both playbooks in one PR and
   merge it on GitHub.

Setup and update create missing team and owner playbooks: commit them; session start and `trickster doctor` name a deleted one with `Playbook missing: <file>: run trickster update` (owner file on the owner's clone only).

With GitHub CI, setup writes `.github/workflows/trickster-ci.yml`: commit it with the config. Update refreshes its
pin (dev channel: `trickster update --workflow`); commit that diff in a PR. Follow [Checks](docs/checks.md) for the remaining hosted-run setup.

### How it works

One story: idea → spec Q&A (Claude asks, you pick) → failing tests committed first → a builder agent writes the code →
a reviewer agent approves or sends it back → `trickster ship` checks locally and opens the PR → the merge train merges
the ready PRs. Modes (say the word to switch):
- **Light**: one story at a time, built by the main conversation.
- **Normal** (default): up to 2 builder agents at once.
- **Turbo**: every free slot proposed at once.
- **Away**: you leave; Claude works on unattended and may merge an approved PR as `work.awayMerge` allows (default `any`; `train`
  or `none` hold more). Say "away" / "brb" to keep the current plan going (at most 24 h), or pick a length with an end time.

A **night run** is no mode: type "night run until 12:00" and your own profile runs on, unattended, until that time.
"night run until 12:00, cap 75%" also stops new work at 75% of the weekly plan limit, for that night only. The weekly stop (85% unless the team
sets another) can be changed per clone: `trickster set modes.usageCap off` or a number. `trickster story orchestrate --limits` prints both.

Merging by itself is your switch: `trickster switch autoMerge on` lets the session merge a green approved PR with `trickster merge <pr> --auto` (a risky PR waits for you by day); `trickster switch nightRun <HH:MM>` lets risky ones merge too until that time. Both pass in Away. A config, workflow or permission-rule (`.claude/settings*.json`) change is always yours to merge.

### The daily loop

1. Open Claude Code in the project and type `orchestrate`. Claude says the mode and starts the dashboard
   (`trickster dashboard --ensure`); open the address it prints (each clone gets its own port from 7777 to 8776; `trickster dashboard --address` prints it).
2. Answer its questions ("Needs you": merges, specs, triage) with the buttons.
3. Watch the Board while agents build, review and ship.
4. Leaving? Say "going afk" or "done for today": Claude runs the Needs-you block, then offers a night run until a clock time, or Away
   for 1 h / 3 h / 5 h. Say "back", "stop away" or "normal mode" when you return; any other message keeps Away.

### Examples

- "Add a CSV export to the report page": a feature story, spec Q&A, failing tests, build, review, ship.
- "Fix: the login form accepts an empty password": a short spec, one failing regression test, then the fix.
- "Where do things stand?" (or `/trickster:where`): the stories in flight and what needs you; the dashboard shows the
  same.
- `/trickster:update`: Claude moves the plugin to the newest release (dev channel: newest dev tag) and saves the pinned copy; then
  `/reload-plugins`.

### Help

- `trickster doctor` (and `trickster doctor --setup`) names each problem with its fix.
- Something wrong with the workflow itself? Open a GitHub issue on `chedlychihi/trickster` labelled `feedback`.
- Full install guide: [docs/onboarding.md](docs/onboarding.md).

## Reference

trickster is a development workflow for [Claude Code](https://claude.com/claude-code) that works on any repository.
It comes in two parts: a Claude Code plugin (agents, skills, rules, hooks) and an npm package (the `trickster` CLI).
Your project keeps only its `trickster.config.json` and a gitignored `.trickster/` state folder.

### Commands

`trickster --help` is the full list; the main ones:

- `setup`, `update`, `doctor` (`--setup`, `--audit`, `--secrets`, `--packages`, `--specs`, `--docs-impact`, `--git-hooks`,
  `--restore`): install, pin, migrate and check this clone.
- `setup --statusline` (`--replace` over your own): Claude Code's status line shows the running agents in this clone.
- `story` (list, add, set, show, card, plan, check, fact, watch, undo, …): the stories, their facts and job cards.
- `check` (`--light`, `--all`, `--lane <name>`), `approve <lane>`: the local gates and lane approvals.
- `profile [<name> | --clear] [--story <id>]`: inspect or choose `quick`, `standard`, `strict`; every call asks Claude Code's Allow prompt, printing too ([Checks](docs/checks.md#choosing-a-check-profile)).
- `ship`, `merge <pr>` (`--train`): sync, check, push and open a PR; the local merge gate.
- `dashboard` (`--port`, `--restart`, `--ensure`), `runs`, `changes`, `shot <url> <out.png> [--breaks]` (`shot --diff <built.png> <target.png>`):
  the local dashboard, run history, merged work, screenshots and their differences.
- `codex run|collect <story>`, `references`, `traps`, `rule`, `tools`, `import --from <adapter>`: optional Codex jobs,
  picked references, agent traps, rules as agents read them, suggested tools, importing another workflow's stories.

### Config

`trickster.config.json` is checked against its schema; `trickster doctor` names a bad key. The main keys:
`branches` (base and protected branches), `lanes` (the check commands and the files that trigger them), `prGate`
(PR template, status name, required checks, router), `channel`, `ui`, `codex`, `planner`, `stories`, `dashboard`,
`tools`, `runtime.docsMap` and `extensions` (a project's own story and fact kinds). Details: the
[spec](docs/specs/trickster.md) and the specs under `docs/specs/`.

### More

- Checks (PR checks, the local gate, the release run): [docs/checks.md](docs/checks.md)
- Setup and update guide: [docs/onboarding.md](docs/onboarding.md)
- Spec and phase plan: [docs/specs/trickster.md](docs/specs/trickster.md)
- Build history: [CHANGELOG.md](CHANGELOG.md) and the new entries in [docs/changes](docs/changes)
- Tests: `npm test` (Node 22 or later, no dependencies). The `trickster-ci` workflow runs on every PR, on Ubuntu and Windows (#672);
  a merge waits for the Ubuntu run; the Windows run is not a gate yet ([docs/checks.md](docs/checks.md); [CLAUDE.md](CLAUDE.md), the rules for
  developing trickster).
