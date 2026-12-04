# trickster

## Get started

trickster is a workflow for [Claude Code](https://claude.com/claude-code). Each change is a story: a short spec Q&A,
failing tests first, then agents build and review it, local checks pass, and a merge train merges it. A local
dashboard shows every story's stage.

### Install (Windows, PowerShell)

You need Node 22 or later, git, the GitHub CLI (`gh`), Claude Code, and access to the private
`chedlychihi/trickster` repository. Run steps 1-4 in PowerShell at your project's root (a git repository).

1. Let git reach the private repository (once per PC):
   ```powershell
   gh auth login
   gh auth setup-git
   ```
2. Find the newest dev tag (the first line, for example `refs/tags/v0.1.4-dev.94`):
   ```powershell
   git ls-remote --tags --refs --sort=-v:refname https://github.com/chedlychihi/trickster.git "v*-dev.*"
   ```
3. Add the marketplace at that tag, for this project only:
   ```powershell
   claude plugin marketplace add "chedlychihi/trickster#v0.1.4-dev.94" --scope project
   ```
4. Install the plugin for this project:
   ```powershell
   claude plugin install trickster@trickster --scope project
   ```
5. Start Claude Code in the project and type `/trickster:setup`. Claude reads the repository and shows one summary
   (branches, test commands); nothing is written before your OK. It then writes `trickster.config.json`, saves the
   pinned copy, installs the git safety hooks and asks you to Allow each test command once.
6. Dev channel, once: setup's `trickster update` stops with `set "channel": "dev" to take dev versions`. Add
   `"channel": "dev"` (with a comma if another key follows) to `trickster.config.json` and tell Claude "run trickster update again and finish the setup".
7. Check it: ask Claude to run `trickster doctor --setup`; every line should be `ok`. Setup offers to put `trickster`
   on your own PATH (`trickster setup --shim`) so you can run `trickster doctor` in PowerShell too.
8. Commit `trickster.config.json`, `.gitignore`, `.claude/settings.json` and `CLAUDE.md` in one PR and merge it on
   GitHub.

Setup and update create missing team and owner playbooks: commit them; session start and `trickster doctor` name a deleted one with `Playbook missing: <file>: run trickster update` (owner file on the owner's clone only).

To prepare GitHub checks, save the pin with `trickster update`, set `prGate.ci` to `"github"`, then rerun
`/trickster:setup`. Commit the generated `.github/workflows/trickster-ci.yml` and config. Update also refreshes the
workflow pin; commit that diff in a PR. Follow [Checks](docs/checks.md) for the remaining hosted-run setup.

### How it works

One story: idea → spec Q&A (Claude asks, you pick) → failing tests committed first → a builder agent writes the code →
a reviewer agent approves or sends it back → `trickster ship` checks locally and opens the PR → the merge train merges
the ready PRs. Modes (say the word to switch):
- **Light**: one story at a time, built by the main conversation.
- **Normal** (default): up to 2 builder agents at once.
- **Turbo**: every free slot proposed at once.
- **Away**: you leave; Claude works on unattended and never merges a single PR (a merge train may). Say "night" (or
  pick a length) for the block and a plan with an end time, or "away" / "brb" to keep the current plan going (at most
  24 h).

### The daily loop

1. Open Claude Code in the project and type `orchestrate`. Claude says the mode and starts the dashboard
   (`trickster dashboard --ensure`); open the address it prints (default `http://127.0.0.1:7777/`).
2. Answer its questions ("Needs you": merges, specs, triage) with the buttons.
3. Watch the Board while agents build, review and ship.
4. Leaving? Say "going afk" or "done for today": Claude runs the Needs-you block, then offers Away for 1 h / 3 h / 5 h /
   until morning. Say "back", "stop away" or "normal mode" when you return; any other message keeps Away.

### Examples

- Inspect your check profile with `trickster profile`; choose `trickster profile strict` for this clone, or add
  `--story 123` for one story. `trickster profile --clear` restores the project default; add `--story 123` to clear
  only that override. A looser choice needs your matching chat message within ten minutes or `--token <t>` from the
  dashboard. `quick` requires `prGate.ci: "github"`. Choices are saved now; gates will use them in a later part.
  See [Checks](docs/checks.md#choosing-a-check-profile) for defaults and owner proof.
- "Add a CSV export to the report page": a feature story, spec Q&A, failing tests, build, review, ship.
- "Fix: the login form accepts an empty password": a short spec, one failing regression test, then the fix.
- "Where do things stand?" (or `/trickster:where`): the stories in flight and what needs you; the dashboard shows the
  same.
- `/trickster:update`: Claude moves the plugin to the newest dev tag and saves the new pinned copy; then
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
- `story` (list, add, set, show, card, plan, check, fact, watch, undo, …): the stories, their facts and job cards.
- `check` (`--light`, `--all`, `--lane <name>`), `approve <lane>`: the local gates and lane approvals.
- `profile [<name>] [--story <id>] [--clear] [--token <t>]`: inspect or choose `quick`, `standard`, `strict`.
- `ship`, `merge <pr>` (`--train`): sync, check, push and open a PR; the local merge gate.
- `dashboard` (`--port`, `--restart`, `--ensure`), `runs`, `changes`, `shot <url> <out.png>`: the local dashboard, run
  history, merged work, screenshots.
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
- Build history: [CHANGELOG.md](CHANGELOG.md)
- Tests: `npm test` (Node 22 or later, no dependencies). The CI workflow runs on every PR, on Ubuntu only (#636);
  a merge waits for it, and `trickster check` covers Windows ([CLAUDE.md](CLAUDE.md), the rules for
  developing trickster).
