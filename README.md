# trickster

## Get started

trickster makes Claude Code work like a careful team. You say what you want; Claude asks what is unclear, writes the
failing tests first, builds, has it reviewed, runs your tests and merges. A local page, the dashboard, shows where everything stands.

You need: Windows, macOS or Linux; Node 22.5 or later; git; Claude Code 2.1.275 or later and the GitHub CLI
(`gh auth login`), both signed in; a project folder. GitHub only. No git or GitHub repository yet? Setup offers both.

### Install
1. In a terminal, in your project's folder, one after the other (the newest version, from `main`):

   ```sh
   claude plugin marketplace add chedlychihi/trickster#main --scope local --sparse .claude-plugin agents bin hooks rules scripts skills
   ```

   ```sh
   claude plugin install trickster@trickster --scope local
   ```

2. Start Claude Code there and type `/trickster:setup`. Answer its questions; nothing is written before your OK.
   Claude Code asks you to allow each lane: one test command trickster may run, such as `npm test`.
3. Merge the setup pull request on GitHub, then `git switch main` (or your main branch) and `git pull`.
   Until then commits on other branches are refused.
   A new repository has no pull request: Claude asks you to allow `trickster first-push` instead.
4. Ask Claude to run `trickster doctor --setup`. No line may start with `fail`; each one names its fix.

How trickster works for you (pace, checks, messages): type `/trickster:settings`, or say "make trickster faster".

- Measured costs: `trickster runs --story <id> [--since 7d]` shows time and tokens, shared work and missing measurements.

### The release
Releases live on the branch `stable`. For the newest release, run these two in place of step 1, then go on with step 2.

```sh
claude plugin marketplace add chedlychihi/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
```
```sh
claude plugin install trickster@trickster --scope project
```

### Your first story
A story is one piece of work. Start small:
1. Type: `Fix: the login form accepts an empty password` (something real in your project).
2. Answer the questions. Claude writes the failing test, fixes it and opens a pull request.
3. Say yes to the merge. `Where do things stand?` shows every story.
More than one: type `orchestrate`. Leaving the PC: say `going afk`.

### Update
Type `/trickster:update`. Your stories stay.

### Stop or remove
Stop: ask Claude to stop the dashboard, then close Claude Code. All screen drawings, without trickster: `git fetch origin 'refs/trickster/drawings/*:refs/trickster/drawings/*'`.
To remove, in this order:
1. While trickster still runs: ask Claude to stop the dashboard. Said yes to rtk or the PATH shim (they serve all your
   projects)? In your own terminal: `trickster setup --remove-rtk`, then `trickster setup --remove-shim`.
   No `trickster` command: `node .trickster/pkg/v<version>/bin/trickster.js setup --remove-rtk`.
2. In every clone, in your own terminal: `git config core.hooksPath`. Only if it names `.trickster/githooks`, run
   `git config --unset core.hooksPath`. Had your own hooks folder? `.trickster/githooks/chain.json` names it: set
   `core.hooksPath` back to it. Then delete `.trickster/githooks/chain.json`.
3. In your main folder, one after the other (installed from the release: `--scope project` in both):

   ```sh
   claude plugin uninstall trickster@trickster --scope local
   ```

   ```sh
   claude plugin marketplace remove trickster --scope local
   ```

4. In every clone: delete `.trickster/` (your stories are in it), before the next step stops git from ignoring it.
   Delete the `statusLine` entry in `.claude/settings.local.json` if it names `.trickster`; another one is your own.
5. Setup made a pull request? Look at `git diff .claude/settings.json`: only trickster's lines there, then
   `git restore .claude/settings.json`; else keep your own edits aside first. Revert that pull request on GitHub, merge, pull.
   It did not? Delete `trickster.config.json` and `.github/workflows/trickster-ci.yml`, take trickster's lines out of
   `CLAUDE.md`, `.claude/settings.json` and `.gitignore`, and commit. The two playbooks in `docs/rules/` are yours:
   keep or delete them.
   Both ways: `.gitignore` still needs the line `.claude/settings.local.json`. That file is private; add the line if it is gone.

### Something wrong?
Open an issue: https://github.com/chedlychihi/trickster/issues/new?template=problem.yml. Everyone can read it.

## Reference

trickster is a development workflow for [Claude Code](https://claude.com/claude-code) that works on any repository.
It comes in two parts: a Claude Code plugin (agents, skills, rules, hooks) and an npm package (the `trickster` CLI).
Your project keeps its `trickster.config.json`, what the setup pull request shows, and a gitignored `.trickster/` state folder.

### Commands

`trickster --help` is the full list; the main ones:

- `setup`, `update`, `doctor` (`--setup`, `--audit`, `--secrets`, `--packages`, `--specs`, `--docs-impact`, `--git-hooks`,
  `--restore`): install, pin, migrate and check this clone.
- `audit` (`--json`, `--plan <file>`, `--stories`, `--check`): how a project with its own workflow works today, then the proof of
  the take over; `doctor --audit` measures docs and code instead.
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
`tools`, `runtime.docsMap` and `extensions` (a project's own story and fact kinds, and its own agents: ask Claude to add one). Details: the
[spec](docs/specs/trickster.md) and the specs under `docs/specs/`.

### More
- Checks (PR checks, the local gate, the release run): [docs/checks.md](docs/checks.md)
- A teammate, a second clone, your own git hooks: [docs/onboarding.md](docs/onboarding.md)
- Spec and phase plan: [docs/specs/trickster.md](docs/specs/trickster.md)
- Build history: [CHANGELOG.md](CHANGELOG.md) and the new entries in [docs/changes](docs/changes)
- Tests: `npm test` (Node 22.5 or later, no dependencies). The `trickster-ci` workflow runs on every PR, on Ubuntu and Windows (#672);
  a merge waits for the Ubuntu run; the Windows run is not a gate yet ([docs/checks.md](docs/checks.md); [CLAUDE.md](CLAUDE.md), the rules for
  developing trickster).
