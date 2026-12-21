# trickster: a development workflow for Claude Code, on any repository
<!-- template: spec -->
Problem: a working Claude Code workflow (stories, facts, agents, skills, rules, checks, a ship queue, a dashboard)
usually lives inside the one repository it grew in, customised for that product. trickster is that development process
as its own package: "updated separately and usable on any repository", with an installer so "a new user can start real
work on day one" without the setup trouble its first users hit. The framework is the development process only: no
product screens, no chat notifications.

Decisions come from the owner's Q&A rounds 1-7 and the answers to two spec reviews, 24-11 (below, "Spec values").
The config file's keys: "## Config file".

```
Feature: trickster  (a Claude Code plugin + an npm CLI; any project adopts it through its config)
Goal: any developer with Claude Code runs a complete development process (stories with stages, facts, spec and tests
  first, build + review, ship + merge gate, retro) on their own repository from day one, configured instead of copied.
Who: a solo developer or a two-person team using Claude Code on one repository (any language), on Windows first.
  Codex users get the Codex jobs; Codex is optional.
Flow:
  1. Install (Claude-guided since 0.1.2, #42): `/plugin marketplace add <owner>/trickster#v<version>`, then
     `/plugin install trickster@trickster` (agents, skills, hooks, rules; the marketplace tag of the pinned version),
     then `/trickster:setup`, a plugin skill: Claude guides every step in the chat and the user never types into a
     terminal Q&A. Detect, then confirm: `trickster setup --detect` reads the project (languages, test commands and
     the proposed lanes, branches, UI or not, Codex, the personal tools, the project's own git hooks) and writes
     nothing; Claude shows ONE summary through the question tool and asks only what it cannot detect (the brief and
     whether to chain the project's own git hooks; every clone is set up alike, the clone letter stays `a`). Nothing is written before that OK. Then one
     command per step: `trickster setup --answers <file>` (the confirmed answers, a JSON file) writes
     `trickster.config.json`, `.trickster/` into `.gitignore` once, the marketplace, the enabled plugin and the `ask`
     rule into `.claude/settings.json` (other keys kept) and the clone letter; invalid settings or answers write
     nothing. `trickster update` saves the pinned copy; `trickster doctor --git-hooks [--chain]` sets `core.hooksPath`
     (the only hooksPath change the safety hooks allow; with the project's own hooks it is refused without `--chain`,
     never replaced). No lane is probed at setup: the first `trickster check` runs the lanes, naming each as it starts.
     Lane approvals: Claude runs `trickster approve <lane>`; the `ask` rule (`Bash(trickster approve:*)`, the `.cmd`
     and PowerShell forms) makes Claude Code show the owner an Allow prompt even in auto mode or with an allowlist, so
     Claude never approves its own lane commands. The approval keeps its hash (the command plus `env.pass`) and its
     place (the clone's trust folder). `npx … init` is removed. The deny rules on `approvals.json` are
     `Edit(**/trickster/approvals.json)` (Claude Code matches every file-writing tool through `Edit` rules; a
     `Write(…)` rule is never matched); hook `git-flags` checks Bash/PowerShell write targets, permitting reads and
     text that names the file. `trickster update` repairs `.claude/settings.json`, removing the old `Write(…)` rule
     and exactly the four text rules in both shells: `git * --no-verify*`, `git commit * -n`, `git commit * -n *`,
     `*approvals.json*`. Guarded-branch push rules, `core.hooksPath` rules and the prefix rules
     `git commit --no-verify:*`, `git commit -n:*`, `git push --no-verify:*` stay, including when no pin is loaded.
     The plugin is installed and updated from the main checkout: the Claude desktop app starts a worktree session with
     `--project-config-root <main checkout>`, so a project-scope install made inside a worktree never loads, and an
     update from there can uninstall the main checkout's. `trickster doctor --setup` fails when the main checkout's
     `.claude/settings.json` lacks `trickster@trickster` in `enabledPlugins`, naming the fix: `claude plugin install
     trickster@trickster --scope project`, run in the main checkout.
  2. Walkthrough (end of /trickster:setup, again with `/where` and `/skills`): the daily loop, where to look (dashboard, retro, the
     playbook), the orchestration modes (Light / Normal / Turbo / Away) and Codex. No guided first story.
  3. Skill-gap suggestions: setup and the orchestrator name needs no installed skill covers (e.g. a project that develops
     and writes a research paper at the same time: research and writing skills, rules adapted to that work). Each
     story has a kind and a work tag the tracker agent sets; 3 stories with the same tag and no skill covering it, or a
     need named in the installer Q&A, trigger one suggestion. An accepted one becomes a story that builds the skill in
     the project's `.claude/skills/`; a refused one is not suggested again until 3 more stories carry that tag.
  4. Daily loop: a story is added → spec Q&A (feature) or short spec (fix) → test-writer's failing-tests commit and the
     `tests-written` fact → build (Claude builder or Codex) → card-reviewer (+ ux-reviewer and the screenshot lane for
     a UI) → the local check (only touched lanes) → GitHub commit status → PR → merge gate → the user's "Look OK" for a
     UI → merged; the watcher records the merged fact.
  5. Two clones: each clone keeps its own story list in its own `.trickster/`; story ids carry the clone's short id
     (`<n>` locally unique, `<clone>-<n>` when shown to the other clone), so two clones adding a story offline never
     collide; PR titles, branch names and facts always carry the prefix (`a-7`), so the other clone's watcher reads
     the right story. Numeric ids brought in by an import (Flow 8) are kept as they are. The watcher reads merged PRs
     on GitHub and records the merged fact in each clone; a merged PR for a story the clone does not have is recorded
     as a foreign story (title, PR, branch); a clone offline for a week catches up on its next run from the merged PRs
     since its last sync.
  6. Config change: a new or changed command in the config (lanes, `devEnv` hooks, extensions, `prGate.localCheck`) is
     approved once per clone before it runs (`trickster approve <lane>` behind Claude Code's Allow prompt, Flow 1); stored per
     clone with the command string's hash. Limit: an approval covers the command string, not what that command runs
     (`npm test` runs whatever `package.json` says, which a PR can change). An agent session meeting an unapproved
     command skips it and names it; an unapproved `devEnv.perWorktree` stops the worktree's creation and names the
     command.
  7. Update: the version pin lives in `trickster.config.json` (`trickster: "<version>"`) and moves by a PR; the plugin
     and the npm package share that number. Each session start compares the plugin, the package and the pin, and a
     mismatch is refused naming all three. `update` records in `.trickster/pkg/v<pin>.json` a SHA-256 of the saved
     copy's files (each file's relative path and bytes, sorted) and the tag's commit SHA; hooks verify the copy against
     that SHA-256 (npm's packed copy is not the git tree), the commit is kept for the moved-tag check, the repository
     owner comes from the installed plugin (never the config), and a tag that moved to another SHA is refused. The
     update refreshes the project marketplace's version ref, preserving other settings; since 0.1.2 it runs from the
     updated plugin (/trickster:update) and refuses a plugin whose files differ from the tag's commit (line endings aside). Plugin `bin/trickster`
     (sh, LF, executable) and `bin/trickster.cmd` forward every argument and exit code to their adjacent CLI.
     The root marketplace uses the plugin repository's owner and keeps version only in the plugin manifest.
     Teammates trust the folder and run `claude plugin install trickster@trickster --scope project` once.
     The update backs up `.trickster/` and the config, then migrates them; a migration that fails halfway restores the
     backup and stays on version N. Going back is reverting the pin PR: N reads the backup it left.
  8. Import: a project with an earlier workflow runs `trickster import --from <adapter> [--dry-run]`. The adapter is an
     extension (the project's own, or a shared one) that reads the old workflow's state. The dry run shows the counts
     of stories, facts, steps, hand-offs and ship-queue entries and writes nothing; the import copies them into
     `.trickster/` with their ids, leaves the old state untouched as the backup until the user deletes it, and a second
     run changes nothing. The switch: a dry run on the owner's clone first, then one PR (the config and the project's
     extensions); each clone imports its own state, both the same day. Reverting that PR means the old workflow and
     drops every story and fact made after the import; there is no `import --back`.
Who can do what: the git safety hooks refuse commits and pushes on the protected branches, `--no-verify` and hooksPath
  changes, for the user and every agent alike, and fail closed: on a version mismatch or a missing package, and from
  phase 2's git hooks on a hook crash, a commit or push on a protected branch is still refused.
  One exception (#791): a push to the base branch passes while the URL git pushes to has no branch at all; any other protected branch, an unreadable remote and every later push stay refused. A card or brief is
  refused without its `tests-written` fact; the merge gate refuses a PR without a green local-check status of its
  commit, and for a UI story without the user's "Look OK" step. The playbook's owner part is the owner's clone only
  (owner named in the config). Commands from the config run only after the owner's approval in that clone (Claude Code's
  Allow prompt on `trickster approve`, Flow 1, 6); an agent, a flag or the dashboard never approves. The dashboard refuses a request whose
  `Host` is not `127.0.0.1:<port>`/`localhost:<port>` or whose `Origin` is foreign (403), and every POST needs the token
  made at that dashboard start. The GitHub status uses `gh`'s own login; trickster never stores a token. Codex jobs run
  in their own worktree outside the repo, `workspace-write` sandbox, no network, `approval_policy="never"`, no secrets
  in the brief; the Codex inbox shows the diff before the ship.
Created / changed: `trickster.config.json` (committed, written by /trickster:setup after the user confirms its summary); the state
  folder `.trickster/`, gitignored, in the main checkout: stories, facts, ship queue, hand-offs, check results, runs
  (the per-clone command approvals and the lane cache sit in `<git common dir>/trickster/`, a path no branch can
  commit to or move with `state.dir`) (a project "keeps only its config and stories" (round 3): the stories are this local
  state, never committed). Every state write is atomic (temp file + rename); a file that fails to parse is moved aside
  as `<name>.corrupt-<time>` and named, never overwritten; `trickster doctor --restore` rebuilds the story list from the
  facts log and the merged PRs on GitHub. The plugin's rules and hooks are not copied into the project. GitHub commit
  statuses on PR commits; screenshots on a UI story.
Ends / cleanup: worktrees and branches of merged stories (`project-cleanup`); check results, runs and screenshots older
  than `state.retentionDays` (stories and facts never expire); a stopped job's pid file; update backups after the next
  successful update. Uninstall leaves the config and the state folder for the user to delete.
Settings: all in `trickster.config.json` (keys: "## Config file"); orchestration mode per session; no settings page.
Pings: none outside the dashboard and GitHub statuses.
Touches: a project's earlier workflow files, if any: untouched until it imports (Flow 8); then its copies go and its
  product-only parts become extensions.
Reuse: each phase starts from a workflow already in daily use on a real project, made project-neutral (no project
  paths, branch names or product words; what the config will supply is a named placeholder until then); new: the
  installer, the config loader, the lane runner, the extension registry, the update/migration, the importer (each
  owned by a phase below).
Screens (dashboard pages only): core = Board (+ Running now), story panel, to-do list, Today, Checks, Runs, Codex inbox
  (when Codex is on), Retro. Projects add pages as extensions (e.g. coverage, release, health). The dashboard listens on
  127.0.0.1 only (`dashboard.port`), no login; Host and Origin checked, a per-start token on every POST, no approvals.
Not included: chat notifications; a product's own screens, rules, simulations and release tooling (each project's
  extensions); personal tools as dependencies (suggested only); a guided first story; a git submodule or subtree;
  macOS and Linux for now (Windows first: on another OS the CLI says "not tested on <os>" once and runs); a licence, a
  public repository or a public npm package for now (private, on the owner's GitHub account); dashboard auth or remote
  access.
Order (phases; each adds its tests; fixture configs are written by hand until phase 8):
  1. Repo skeleton: the plugin manifest; the npm CLI with the `trickster` bin (`init`, `check`, `story`, `hook`,
     `dashboard`, `doctor`, `update`, `import`; a command not built yet names its phase and exits 2); the main-checkout
     lookup (git's common dir), story-id validation, the git-hooks installer of this repository (`prepare`), the Claude
     tools report (`npm run tools`); the hooks shell-traps (foreground sleep, inline scripts), no-python and
     known-errors. Plugin hooks are thin: each runs the pinned package's `hook <name>` (the copy `update` saved and
     verified by SHA), so the hook and the script it needs always come from the pinned package. Test:
     `test/phase1-hooks.test.js`.
  2. Config and state: the config loader + schema validation, atomic state writes, corrupt-file set-aside; branch names
     from the config, the orchestration mode, source and artifact helpers, retention, a child process that never
     outlives its parent, usage-limit detection; git hooks pre-commit, pre-merge-commit, pre-push (branches from the
     config; pre-push also guards the base branch; fail closed: a crashed hook also refuses the commit or push, where
     phase 1's plugin hooks still let a crash pass); the Claude Code settings deny list; the collaboration owner.
     Tests: `test/phase2-config.test.js`, `test/journeys/state.test.js`.
  3. Stories and facts: the story list and its CLI (states, store, text, print, links, merge, parts, pictures, sync,
     stage log, waits, tasks, brief, kinds, release), facts, story rules, rounds and decisions, the watcher (two-clone
     sync from merged PRs), estimates, the story check, hand-offs, the retro (lenses, page, intake of problems: `retro log`, gather, close, #395); the story-state hook; the
     work tag. Tests: `test/phase3-stories.test.js`, `test/journeys/two-clones.test.js`.
  4. Agents, skills, rules: agents explore-cheap, spec-reviewer, builder, card-reviewer, ci-fixer, docs-checker,
     pr-shipper, retro, security-reviewer, test-writer, tracker, ux-reviewer; skills checkup, session-end, triage, where, windows-shell,
     ci-failure, docs-check, feature-build, hotfix, orchestrate (job card, completion notice), pr-format,
     project-cleanup, retro, reuse-first, ship-a-branch, skills, sync, worktree; process rules feature-spec,
     no-shortcuts, agent-reports, doc templates, the team and owner playbooks (the mechanism, empty content),
     collaborating, agent traps; the job card (its project bits from `project.brief` and `codex.worktreeRoot`), the
     coordinator, the orchestration check, batch lines, notices; hooks agents-status, guided-collab, welcome, pr-format;
     audits doc sizes, doc templates, near copies, baseline; overrides of core agents, skills and rules (Spec values,
     "Overrides"; `doctor` lists them). Test: `test/phase4-tests-first.test.js` (card refused
     without `tests-written`).
  5. Checks and lanes: the lane runner (timeout, process-tree kill, scrubbed env, per-clone command approval); the local
     check of touched lanes, the changed-files plan, the test result cache, cheap gates, check slots, lane timings, the
     ship and its queue (readiness, fixes, memory), the merge gate (+ the Look OK gate), base sync and the behind-base
     check, the light check, the docs-only plan, the traps PR, the run log and summary, the installed-packages check,
     the screenshot lane (`trickster shot`: the installed Chrome or Edge), PR checks, the secret scan (+ `trickster.config.json`), the PR body
     check, the feature-tests check, specs done, docs impact (its map from the config). Tests:
     `test/journeys/lanes.test.js`, `test/journeys/story.test.js`, `test/journeys/tests-first-python.test.js`,
     `test/journeys/ui-look.test.js`, `test/journeys/safety.test.js`, `test/journeys/windows-paths.test.js`.
  6. Dashboard core pages: the extension registry (pages, lanes, agents, skills, stages, importers); Board (rules,
     story card, panel, owner), to-do list, Today, Checks (results, insights), Runs, Running now, story lifecycle and
     pipeline, the page shell, client, icons, palette, crash log, launch and restart; the server with its page
     registry. Test: `test/phase6-dashboard.test.js`.
  7. Codex (optional; on when init finds Codex): the Codex runner (its sandbox argv as in Claude's defaults), Codex
     jobs on stories, the codex skill and prompt rules, the Codex inbox page and its changes view. Test:
     `test/phase7-codex.test.js`.
  8. Installer, walkthrough and update: `trickster init` (rounds, saved answers, config writer, command probe, lane
     proposal, tool and skill-gap suggestions, the Playwright browser download offered for a UI project), `trickster
     update` (backup, config and state migration, rollback, the override warnings) and the session-start version check; the onboarding guide,
     the setup check, skills where/skills. Tests: `test/journeys/setup.test.js` (was installer.test.js), `test/journeys/update.test.js`.
  9. Import: `trickster import --from <adapter> [--dry-run]` (Flow 8), the importer extension kind, the import of
     in-flight work (open PRs, running jobs, ship-queue entries, worktrees in the old layout). Test:
     `test/journeys/import.test.js`.
Open questions: none (rounds 1-7, the spec review's 4 answers and the re-review's 3, 24-11).
```

## Spec values

The owner's answers (24-11), worded for any project:

- Scope: "the framework is the development process only: no screens, no chat results"; a product's own customisations
  stay with that product.
- Round 1: "core = story list + stages, the facts state machine, the dashboard Board (development pages only), estimates
  + retro; checks = the project's own commands from a config, one local check before a PR, a GitHub commit status, the
  merge gate (no product-specific lanes or simulations, no chat notifications); agents = spec + tests first, build +
  review, ship + fix, tracker/retro/docs; Codex jobs = core but optional (on when the installer finds Codex)."
- Round 2: "branches configurable, dev->main by default (a single main allowed); rules in the framework: process rules
  (feature-spec, no-shortcuts, agent-reports, doc templates, collaborating), the playbook system as a mechanism
  (content per project), git safety hooks, orchestration modes (Light/Normal/Turbo/Away); results = GitHub commit
  status + dashboard; personal tools (rtk, caveman, ponytail, graphify, ui-ux-pro-max, humanizer) suggested by the
  installer, rules never depend on them."
- Round 3: "package = a Claude Code plugin (agents, skills, hooks, rules; /plugin install and update) + an npm package
  with a CLI (scripts, dashboard); a project keeps only its config and stories. State = a gitignored folder in the
  project's main checkout (found through git's common dir). Adoption = a project with an earlier workflow imports it
  and keeps its product-only parts as its own extensions; no stories lost. Installer day one = setup Q&A in rounds
  (writes the config, checks each command runs), a walkthrough + guided first story, skill-gap suggestions, tool
  suggestions."
- Round 4: "dev environment = generic hooks ('start dev env', 'per-worktree setup') the project fills in; job card =
  same sections, project-neutral (the project's bits come from the config); two-person team = each clone keeps its own
  list, PRs + the watcher sync merged facts, shared rules come with the plugin; name = trickster."
- Round 5: "a product's own parts plug in as project extensions (extra dashboard pages, check lanes, agents/skills,
  stage rules such as 'Waiting for deploy'); walkthrough = daily loop, where to look, modes + Codex (no guided first
  story); first step = a new trickster repository, built piece by piece, an adopting project untouched until it
  imports."
- Round 5, pages: "dashboard core = Board (+ Running now), story panel, to-do list, Today, Checks, Runs, Codex inbox,
  Retro; anything else is a project's extension page."
- Round 6, testing: "config test lanes (name, command, files it covers; only touched lanes run, all before a release;
  the installer proposes lanes); tests-first is the same rule in any language (test-writer commit, tests-written fact
  with the failing count, card/brief refused without it, trickster runs the lane to confirm the right failure); apps
  with a UI get a screenshot lane (before/after pictures on the story), the user's 'Look OK' step before merge, and a
  UX reviewer agent (ui-ux-pro-max if installed); the test helpers become generic per-lane features (result cache,
  a machine-wide lane lock, one attempt, timings)."
- The first notes (23-11): the installer "analyses the project's current needs, adapts its references to that project,
  then explains the dev process"; skill gaps: "Helpful skills it could add are suggested to the user and built as
  stories" (the research-paper example: "working on research papers, developing and writing a paper at the same time").
- Round 7, the open questions:
  - Versions: "a project pins a trickster version and updates it by PR. The plugin and the npm package share one
    version number."
  - Repo: "private, on the owner's GitHub account. No licence or public npm for now."
  - Platforms: "Windows first. The screenshot lane uses the installed Chrome or Edge (`trickster shot`, #287)."
  - Switch: "GitHub statuses only (no chat posts). A project with two clones switches both the same day with one PR,
    after a dry run on the owner's clone."
  - Skill gaps: "suggest a skill when the same kind of work shows up in 3+ stories with no skill covering it, or when
    the installer Q&A names a need. An accepted skill is built as a story in the project's .claude/skills."
  - Defaults confirmed: "trickster.config.json at the root, and a gitignored .trickster/ state folder."
- The spec review's questions:
  1. "The version pin lives in trickster.config.json, run through `npx github:<owner>/trickster#v<version>`. Each
     session checks that the plugin matches."
  2. "New or changed config commands (lanes, dev-env hooks, extensions) are shown and asked about once per clone
     before they run. Checks get a timeout and kill the whole process tree."
  3. "An import copies the old workflow's state into .trickster/ and keeps the old state as a backup until the user
     deletes it. Reverting the PR means the old workflow."
  4. "Skill gaps: story kind + a work tag set by the tracker agent; 3 stories with the same tag and no skill trigger
     a suggestion."
- The re-review's questions:
  1. "Approvals (new config commands, core.hooksPath) happen only in the user's own interactive terminal: never by an
     agent, a flag or the dashboard, and a non-TTY run is refused. State the limit: an approval covers the command
     string, not what that command runs."
  2. "Hooks verify the package against a SHA saved at the last `update`. The owner is taken from the installed
     plugin, not the config. A moved tag is refused."
  3. "Reverting an import drops the stories and facts made after it; there is no `import --back`."
  Also asked: the dashboard checks Host and Origin and puts a per-start token on every POST, approvals never go
  through it; PR titles, branches and facts carry the clone prefix, `cloneId` lives in `.trickster/`; the Windows base
  env below; an unapproved `devEnv.perWorktree` in an agent session stops the worktree's creation.
- Phase 1 rulings (24-11): the hooks check a SHA-256 of the saved copy's files, the commit is kept for the moved-tag
  check; Node >= 22; a crashed plugin hook still passes in phase 1, phase 2's git hooks fail closed on a crash. The
  CLI's importer is generic (`import --from <adapter>`), its adapters are extensions.

How later answers settle earlier ones (no question needed): round 6's config lanes replace round 1's "no lanes" (round 1
excluded product-specific lanes and simulations); round 5's "no guided first story" replaces round 3's; the review's
answer 1 replaces the earlier `package.json` git-dependency default.

Claude's defaults (confirmed by the owner, round 7): config `trickster.config.json` at the repository root; the state
folder `.trickster/` in the main checkout, added to `.gitignore` by init.

Claude's defaults (24-11, technical, from the spec review; not asked):
- Hooks and scripts (0.1.2): the plugin's `bin/` puts `trickster` on Claude's shell PATH, and the skills
  /trickster:setup and /trickster:update run it; `update` fetches the pinned tag, checks the plugin's files against it
  and its SHA, and saves that copy in `.trickster/pkg/v<pin>/`. Plugin hooks and git hooks run that copy with `node`
  directly: no network, about 0.2 s per hook. Offline, hooks run from the saved copy as usual; a copy missing or
  failing its SHA check refuses every commit and push, naming /trickster:update (fail closed). Every hook runs the
  pinned package's script. `trickster doctor --git-hooks` sets `core.hooksPath` once per clone after the owner's OK
  in /trickster:setup (worktrees share the clone's config); over the project's own hooks only with `--chain`, which
  runs trickster's hook first and the project's hook of the same name after it, same arguments and stdin, either
  refusing refuses.
- CLI commands: `setup --detect | --answers <file>`, `approve <lane>`, `check [--all]`, `story`, `hook <name>`,
  `dashboard`, `doctor [--git-hooks [--chain] | --restore]`, `update`, `import --from <adapter> [--dry-run]`. The
  plugin's matching version comes from the marketplace tag `v<version>`. `--help` after any command prints the usage.
- A private repository needs git credentials: Claude Code's plugin install uses the clone's own git login
  (`gh auth setup-git`); trickster stores none. The GitHub status uses `gh`'s login.
- State safety: atomic writes (temp file + rename), a corrupt file moved aside as `<name>.corrupt-<time>`, `doctor
  --restore` from the facts log + merged PRs; a stale lock older than its pid's life is removed.
- Process safety: each probe, lane and dev-env command gets `timeoutMinutes` (lane default 15) and on timeout the whole
  tree is killed (`taskkill /T /F` on Windows); the env passes only `PATH`, `HOME`/`USERPROFILE`, `TEMP`/`TMP`,
  `SystemRoot`, `APPDATA`, `LOCALAPPDATA`, `ProgramFiles`, `ProgramData`, `ComSpec`, `USERNAME`, `PATHEXT` (cmd finds
  no `npm` without it) and the names in `env.pass` (Windows re-adds its own non-secret base: `HOMEDRIVE`, `WINDIR`, ...);
  a lane also gets the Slowest line's `TRICKSTER_FILE_TIMES` and test-reporter `NODE_OPTIONS` (#379); `.env` is never
  read by trickster. Commands run through `cmd.exe /d /s /c` on Windows, so the config's quoting is cmd's. `check-secrets` covers `trickster.config.json`; the config holds names, never values.
- CPU cap (#86, #223, #714): `heavySlots` is the ceiling (main checkout's config); each heavy job reads the machine first and prints `machine free: ...` (all slots) or `machine under load: ...` (1 slot) when fewer than `load.minUsablePercent` (50) of the CPUs are usable or a 2 s sample is `load.maxBusyPercent` (50) busy or more ([slots-follow-machine](slots-follow-machine.md); `load.timeoutFactor` (3) is read by part 2). With under half the CPUs usable the check also prints `warning: <usable> of <total> CPUs usable; ...`, a lane timeout's reason reads
  `timeout (machine under load)`, on Windows each lane child runs on every CPU except 0-1 (a failed set: one warning, the lane runs on) and doctor prints `machine under load: <usable> of <total> CPUs usable; check lanes run on CPUs 2-<n>`; otherwise the output is unchanged.
- Codex: the sandbox argv of the proven Codex runner unchanged (`workspace-write`, no network, `/tmp` excluded, memories
  off); a write outside the worktree is the sandbox's refusal.
- Faster ship (#56, part 1), for any project: (1) the check runs only the lanes whose `files` cover a changed file and
  the `fallbackLane` for a file no lane covers, so a project splits its suite into lanes by area (proposing area lanes
  at setup from a project's folders is an idea, not built). This repo's own `trickster.config.json` does: `docs` (`skills/**`, `rules/**`, `agents/**`, `docs/**`, `*.md`) → the docs/skill tests; `dashboard`
  (`scripts/dashboard/**`) → its tests; `codex` (`scripts/codex/**`) → the phase7 tests; `story` (`scripts/story/**`)
  → the story tests; the fallback lane `unit` (`npm test`, every test file) for any other change. Every file under
  `test/` belongs to at least one lane (no orphaned test). (2) A green `codex collect` whose patch leaves
  `trickster.config.json` unchanged certifies its commit exactly as a green `trickster check` does (the same record,
  `checks.json` in the clone's trust folder, with each lane's name and a fingerprint of its command and `files`),
  so `trickster check`, `ship` and `merge` on that commit reuse it ("Reused green check of <sha>"), with no second run.
  A certificate is reused only for the same commit and the same lane commands and files that ran; an old certificate
  without fingerprints requires another check. The merge train (#399) also saves each green lane's content fingerprint and
  reuses a lane on the merged tip only when its files hold the same content there.
  Changed-files planning of the check (part 3) comes later.
  Status: tests-first commits `22a6115`, `7b6165f`; built (area lanes and collect certification with command/files fingerprints).
- "Before a release" = `trickster check --all` (`releaseRunsAll`): every lane, no cache. A project's release tooling is
  its own extension. The checks in one page: [checks](../checks.md).
- `state.retentionDays: 30` covers check results, runs, screenshots and logs; stories, facts and hand-offs never expire.
- Dashboard: `dashboard.port` 7777, bound to 127.0.0.1, no auth (local only).
- Job card: the project bits come from `project.brief` (one paragraph: what the project is) and `codex.worktreeRoot`;
  the main checkout path is found through git, never written in a file.
- Stage extensions: a stage is added after a core stage (`after`, never Done or On hold: no stage follows them), with
  a name and the fact that ends it (`endsWith`: a core fact kind or a fact extension, else a config error naming the
  fix); it cannot remove or reorder core stages. A config written before that check is repaired by `trickster
  update` (`REPAIRS` in `scripts/lib/migrations.js`, run whatever the format): a fact extension is added for each
  such `endsWith`, slugging a non-conforming name to a valid fact name and rewriting the stage's `endsWith`, with a
  notice. A core storyless fact kind or a stage after Done or On hold is refused, naming the stage and the manual fix.
- Kind and fact extensions: a `kind` extension `{ name, like }` is a project's own story kind, accepted wherever a core
  kind is (`story add|set --kind`, the store, `doctor --restore`, the dashboard, import); it behaves as `like` (a core
  kind or a branch prefix) for the branch prefix (the kind itself when it is a prefix, else `like`), the stages its
  like skips and the tests-first gate (gated when the kind or its like is in `prGate.testsFirst`). A `fact` extension
  `{ name, requires? }` is a project's own fact kind: `story fact` records it, `requires` naming the data it can't do
  without (like a core kind's); the stories' stages ignore it, a stage extension may end with it. Names are lowercase
  words; one naming a core kind, an `Object.prototype` key (`constructor`, also as a branch prefix or stage name) or
  another extension of its kind is a config error naming the key path. An unknown kind is refused as before. A stored
  kind is never guessed again: a store opened with a config that lacks the story's kind extension (the merge gate
  reads the base's config) keeps it, and the tests-first gate counts a kind neither core nor configured as gated.
- Overrides (the user, 24-11: "the version itself should stay customisable"): an `override` extension replaces a core
  agent, skill or process rule by name with the project's own file; the project file wins and the core one is not
  loaded. `trickster doctor` lists every override with the core version it replaced; `trickster update` warns, per
  override, when that core file changed (both versions named) and never edits the override. Safety gates (protected
  branches, `--no-verify`, the secret scan, the SHA check of the pinned copy, the tests-first and merge gates) cannot be
  overridden: they change only through their config keys. The pinned copy is never edited in place.
- Skill gaps across two clones: each clone counts its own stories' tags; a foreign story (Flow 5) counts too.
- Two clones: story ids are local counters; the clone's id (`cloneId`, a letter set by init) lives in `.trickster/`,
  never in the committed config, and prefixes the ids in PR titles, branches and facts.
- Windows paths: every path through `path.join`/`path.resolve`, spaces and non-ASCII user names quoted, CRLF accepted in
  the config and hooks, `linkDirs` as junctions (`fs.symlinkSync(..., "junction")`), long worktree paths under 240
  characters (init warns), hooks run by Node, never by the shell (Git Bash and PowerShell alike).
- `modes.default: "Normal"`; `modes.awayLengths: [1, 3, 5]` (hours), `modes.morning: "08:00"`, `modes.awayPriority: "below-normal"` (Away, #22).

Config keys (values and an example: "## Config file"): `trickster` (version pin; `"dev"` with channel dev, [dev-pin](dev-pin.md)), `channel` (`release` default or
`dev`: setup-install spec, "Dev channel"), `project` (name, owner, brief, goals),
`branches` (base, live, protected, prefixes), `lanes` (name, command, files, cache, lock, lockWaitSeconds, failCount, timeoutMinutes, junit, alone) +
`fallbackLane` + `releaseRunsAll`, `env` (pass), `ui` (screenshotLane, lookStep, uxReviewer), `runtime` (parallelLanes: [parallel-lanes](parallel-lanes.md), paths,
protected, docsMap, scanRoots), `state` (dir, retentionDays), `prGate` (localCheck, status, redLogBytes, testsFirst, prTemplate,
requiredChecks: optional, added in phase 5b2),
`lint` (maxLines, specMarker: [lint-settings](lint-settings.md)), `tests` (slowFileSeconds, onFinding: [test-health](test-health.md)), `devEnv` (start, perWorktree, worktreeRoot, linkDirs), `dashboard` (port), `codex`, `modes`, `playbook`, `tools`,
`extensions` (page, lane, agents, skills, stage, importer, override, kind, fact).

## Config file

`trickster.config.json` sits at the project's root, is committed, and is written by `trickster init` after the user
approves its summary. Every key has a default; the values below are an example web app.

```jsonc
{
  "version": 1,                       // config format; `trickster update` migrates older formats
  "trickster": "1.0.0",               // the pinned version (plugin and npm package); moved by a PR
  "channel": "release",               // or "dev": merge bumps and tags <next>-dev.<N>; update takes dev tags
  "project": {
    "name": "shop-web", "owner": "<github login>",   // owner: the clone the playbook's owner part applies to
    "brief": "A web shop: a Node and Express API with PostgreSQL, and a React front end."   // the job card's project paragraph
  },                                  // the clone's id is not here: init stores it in .trickster/

  "branches": {                       // round 2: configurable, dev -> main by default, a single main allowed
    "base": "dev",                    // where stories branch from and PRs go; "main" for a single-branch project
    "live": "main",                   // a hotfix branches from here (`--base main`)
    "protected": ["main", "dev"],     // the git safety hooks refuse commits, pushes, --no-verify, hooksPath changes
    "prefixes": ["feature", "fix", "chore", "docs"]
  },

  "lanes": [                          // round 6: name, command, files it covers; only touched lanes run
    { "name": "unit", "command": "npm test", "files": ["src/**", "test/unit/**"],
      "cache": true, "lock": true,   // cache and per-user machine lock; a lane runs once, never retries
      "lockWaitSeconds": 1800,        // maximum wait, naming the current holder
      "timeoutMinutes": 15,           // then the whole process tree is killed
      "failCount": "# fail (\\d+)" }, // optional: how the tests-written fact reads the failing count (else the exit code)
    { "name": "docs", "command": "npm run lint:docs", "files": ["docs/**", "*.md"] }
  ],
  "fallbackLane": "unit",             // a changed file no lane covers
  "releaseRunsAll": true,             // `trickster check --all`: every lane, no cache
  "env": { "pass": ["DATABASE_URL_TEST"] },   // names only: the variables a lane may see beyond the base set

  "ui": {                             // round 6: only for an app with a UI; absent = no screenshot lane, no look step
    "screenshotLane": { "command": "npm run dev", "url": "http://localhost:3000", "pages": ["/", "/cart"] },   // trickster shot's browser; "browser": <path> names one
    "lookStep": true,                 // "Look OK" before merge of a PR touching ui.files (#797)
    "uxReviewer": true                // the ux-reviewer agent; ui-ux-pro-max used only if installed
  },

  "runtime": {                        // the paths a change counts as product code (protected review, docs map, job card)
    "paths": ["src/", "server.js", "migrations/"],
    "protected": ["src/core/", "migrations/"],
    "docsMap": { "src/<m>/": "docs/architecture/<m>.md" },
    "scanRoots": ["src", "scripts"]   // audits: duplicates, import cycles, hidden children
  },

  "state": { "dir": ".trickster", "retentionDays": 30 },     // gitignored, in the main checkout (git's common dir)

  "prGate": {                         // round 1: one local check before a PR, a GitHub commit status, the merge gate
    "localCheck": "trickster check",  // runs the touched lanes
    "status": "local checks",         // the GitHub commit status's context name (an importing project keeps its old one)
    "testsFirst": ["feature", "fix"], // branch kinds whose card or brief needs the tests-written fact
    "prTemplate": ".github/pull_request_template.md", "profiles": { "standard": { "ci": { "parallel": false } }, "strict": { "ci": { "parallel": false } } },   // #870: parallel needs no screenshotLane
    "requiredChecks": ["ci/test"]     // optional: remote PR checks (gh pr checks) the merge gate needs green; default none
  },

  "devEnv": {                         // round 4: generic hooks the project fills in
    "start": "npm run dev",           // "start dev env"
    "perWorktree": "npm run db:types",   // "per-worktree setup", run in each new worktree
    "worktreeRoot": ".claude/worktrees",
    "linkDirs": ["node_modules"]      // a junction to the main checkout's copy
  },

  "dashboard": { "port": 7777 },      // bound to 127.0.0.1 only, no auth

  "codex": { "enabled": "auto", "worktreeRoot": "<home>/codex-wt", "timeoutMinutes": 45 },   // optional, on when init finds Codex

  "modes": { "default": "Normal" },   // Light / Normal / Turbo / Away

  "playbook": { "team": "docs/rules/team-playbook.md", "owner": "docs/rules/owner-playbook.md" },

  "tools": { "suggested": [{ "name": "rtk", "install": "winget install rtk-ai.rtk" }, { "name": "graphify" }] },   // { name, install? }: install only printed, read from origin/<base> (trickster tools)
  "references": [],                  // picks: { name, link, areas: [<area>], researched: "YYYY-MM-DD" | null }
  "referencesRejected": [],          // { name, reason, date: "YYYY-MM-DD" }; never suggested again (case-insensitive)
  "referenceMaxAgeDays": 180,         // positive integer; research is stale after this many calendar days
  "extensions": [                     // round 5: a project's own parts
    { "kind": "page",  "name": "Coverage", "module": "tools/dashboard/coverage-page.js" },
    { "kind": "lane",  "name": "e2e", "command": "npm run test:e2e", "files": ["e2e/**", "src/**"] },
    { "kind": "agents", "dir": ".claude/agents" },
    { "kind": "skills", "dir": ".claude/skills" },
    { "kind": "fact",  "name": "deployed", "requires": ["url"] },   // a project's own fact kind
    { "kind": "stage", "name": "Waiting for deploy", "after": "merged", "endsWith": "deployed" },
    { "kind": "kind",  "name": "review", "like": "fix" },           // a project's own story kind, gated as a fix
    { "kind": "importer", "name": "old-workflow", "module": "tools/import/old-workflow.js" },
    { "kind": "override", "replaces": "skill:ship-a-branch", "file": ".claude/skills/ship-a-branch/SKILL.md" }
  ]
}
```

Reference keys are optional: absent `references` and `referencesRejected` read as `[]`, and absent
`referenceMaxAgeDays` as 180; no migration. Only `trickster references` writes them. Pick names are lowercase
slugs (`[a-z0-9-]`, 1-40 characters), links are `https://` URLs, areas are one or more main-story titles or `"*"`,
and `researched` is null until fetched research lands. Rejection reasons are the user's text, one line, at most
200 characters; dates are `YYYY-MM-DD`. Config validation checks shapes only; doctor notes unknown areas against
the story list. The core ships no reference. See [references](references.md) for picking, research files and reuse.

## Importer contract (phase 9)

The importer extension kind and `trickster import --from <adapter>`: see [importer-contract](importer-contract.md).

## Workflow self-fixes (story #38)

Six orchestrator and agent fixes: see [workflow-self-fixes](workflow-self-fixes.md).

## Test plan

Tests live in the trickster repository; each phase's pieces keep the unit tests of the workflow they come from, made
project-neutral. Fixtures: `test/fixtures/{node-app,python-lib,web-ui}` with hand-written configs until phase 8; GitHub
is faked.

Per phase: 1 `test/phase1-hooks.test.js`; 2 `test/phase2-config.test.js` + `test/journeys/state.test.js`; 3
`test/phase3-stories.test.js` + `test/journeys/two-clones.test.js`; 4 `test/phase4-tests-first.test.js`; 5 lanes, story,
tests-first-python, ui-look, safety, windows-paths journeys; 6 `test/phase6-dashboard.test.js`; 7
`test/phase7-codex.test.js`; 8 setup + update journeys; 9 `test/journeys/import.test.js`.

Journey setup (`test/journeys/setup.test.js`, #42):
  1. `setup --detect` on the node fixture → proposes the project, branches and lanes (a `test:<x>` lane covers
     `test/<x>/**` when that folder exists) and the project's own git hooks; writes nothing.
  2. `setup --answers <file>` → the config, `.trickster/` gitignored once, the plugin pin with the `ask` rule, the
     clone letter; no lane command runs. The `ask` rule is merged, never replacing other permissions; a re-run is
     stable. Invalid answers or an invalid `.claude/settings.json` → nothing written, the settings file named.
  3. A configured repo → detect proposes the current config; apply keeps its other keys and the stories.
  4. `trickster init` → refused, naming /trickster:setup; the help, README, onboarding and the setup/update skills say
     /trickster:setup.
  Also: `test/journeys/approve.test.js` (approve records, an unapproved lane is refused naming it, never a question),
  `test/journeys/git-hooks-chain.test.js` (both hooks run, either refuses, same arguments and stdin, a re-run keeps
  the chain), `test/journeys/update-plugin.test.js` (a plugin differing from its tag refused; line endings only:
  accepted), `test/trial1-gaps.test.js` (the Trial 1 gaps).
Journey story end to end (`test/journeys/story.test.js`, node fixture):
  1. add story → spec → test-writer commit + `tests-written` fact with the failing count → build → review →
     local check → commit status set through `gh`'s login → PR → merge gate passes → merged fact from the watcher.
  2. Refused: a card or brief without `tests-written`; a merge without a green status of the PR's commit; a commit or
     push on a protected branch, with `--no-verify` or a hooksPath change → refused, nothing written.
  3. Race: two sessions add a story or a fact at the same second → both kept, ids unique.
  4. Cleanup: after merge, `project-cleanup` removes the worktree and branch; runs older than `retentionDays` go,
     stories and facts stay.
Journey two clones (`test/journeys/two-clones.test.js`, two temp clones of one fake remote):
  1. Both clones add a story offline → no id collision; each shows the other's as `<clone>-<n>`; the PR title,
     branch and facts of clone A's story carry `a-<n>`; `trickster.config.json` holds no clone id.
  2. A PR merged from clone A → the watcher records the merged fact in clone B; a merged PR for a story B lacks →
     a foreign story in B.
  3. Clone B offline for a week → its next run catches up every merged PR since its last sync, once.
  4. A PR that changes a lane command → clone B asks once before running it; refused → the lane is skipped and named.
Journey state (`test/journeys/state.test.js`):
  1. A crash mid-write (killed between temp file and rename) → the old file intact.
  2. A corrupt `todos.json` → moved aside as `.corrupt-<time>`, named; nothing overwritten.
  3. `.trickster/` deleted → `doctor --restore` rebuilds the stories from the facts log and the merged PRs (built
     and tested in phase 3, with the facts log; ruling 24-11).
  4. A stale lock from a dead pid → removed; a live one → waited on.
Journey lanes (`test/journeys/lanes.test.js`): a change touching only lane A's files → only A runs; a file no lane
  covers → the fallback lane; `check --all` runs every lane without cache; a cached green lane is skipped; a failed
  lane is red after one attempt; timings and the lane-lock waiting line recorded per lane.
Journey tests-first in a non-JS project (`test/journeys/tests-first-python.test.js`, python fixture, pytest lane, no
  `package.json`): the test-writer commit with failing tests → trickster runs the lane, records the failing count; a
  lane that fails on a syntax or import error (not the missing feature) is refused as "wrong failure"; a builder card
  without the fact is refused.
Journey UI look (`test/journeys/ui-look.test.js`, web-ui fixture): a UI story gets before/after screenshots from
  the installed Chrome or Edge (`trickster shot`) on the story; the ux-reviewer runs (ui-ux-pro-max used only if installed); the merge gate
  refuses until the user's "Look OK" (a `look-ok` fact by you; skipped only if a read diff misses the set `ui.files`, #797); no UI, no step.
Journey safety (`test/journeys/safety.test.js`): a lane that hangs → killed with its child processes at its timeout,
  red "timeout"; a lane printing `process.env` → only the base set and `env.pass` names; a secret value in the
  config → `check-secrets` refuses the commit; the hooks with the package missing, a version mismatch or a SHA that
  differs from the one `update` saved → every commit and push refused, naming `trickster update`. Approvals: a
  non-TTY run (an agent session, a pipe) asked to approve a command or `core.hooksPath` → refused, nothing stored; no
  flag approves; the approval of `npm test` stays valid when `package.json` changes (the stated limit). An agent
  session creating a worktree with an unapproved `devEnv.perWorktree` → creation stopped, the command named. Codex: a
  job that writes outside its worktree → the sandbox refuses the write, the job ends red, nothing outside changed.
  Dashboard: a request with a foreign `Origin` or a `Host` other than 127.0.0.1/localhost → 403; a POST without the
  start token → 403; no approval route exists.
Journey Windows paths (`test/journeys/windows-paths.test.js`): a project and user folder with spaces and non-ASCII
  letters; CRLF in the config and hooks; `linkDirs` junction created and reused; a command with quotes and a
  `failCount` regex through cmd; a worktree path near 240 characters → warned; hooks run the same from Git Bash and
  PowerShell; `npm test`, `git status` and the screenshot browser start in the scrubbed environment (the Windows base
  set) with no missing-variable error.
Journey update (`test/journeys/update.test.js`): the pin moves from N to N+1 → backup made, config and state
  migrated, new rules active, a renamed key migrated with a notice; a migration that throws halfway → backup restored,
  still N; reverting the pin → N runs on its backup; plugin and package of different versions → refused at session
  start, naming the plugin, the package and the pin; a config newer than the package → refused with what to update;
  the tag `v<N+1>` moved to another commit after the update → refused, naming both SHAs; a config edited to another
  repository owner → ignored, the owner comes from the installed plugin; offline after an update → hooks run from the
  saved copy, no git remote command and no gh call; an override whose core original changed in N+1 → warned, both versions named, the
  override file unchanged.
Journey import (`test/journeys/import.test.js`, a fake old-workflow state and a fixture adapter):
  1. `import --from <adapter> --dry-run` → the counts of stories, facts, steps, hand-offs and ship-queue entries;
     nothing written.
  2. `import --from <adapter>` → `.trickster/` holds the same counts and ids; the old state untouched (the backup); a
     second run changes nothing.
  3. In flight: a story with an open PR, a running agent's pid file, a ship-queue entry mid-merge and a worktree in
     the old layout → all carried over; the open PR still passes the merge gate (its status context kept).
  4. The second clone imports its own state; the PR's code still runs the old workflow on a clone that has not
     imported yet (no `.trickster/`: told to run `import`, nothing lost).
  5. The project's extensions (pages, lanes, a stage) load from its config; one that fails to load is named and the
     core still runs; no chat post is sent, only the GitHub status. An unknown adapter → named, nothing written.
  6. Revert: a story and a fact added after the import, then the PR reverted → the old workflow reads its state as it
     was at the import; the new story and fact are not there (dropped, as stated); no `--back` exists.
  7. Imported numeric ids are the same after the import; new stories get the clone prefix.
Rules (unit tests): config validation (unknown key, missing command, branch names, the pin), lane selection from
  changed files, story-state transitions and facts, git common-dir lookup of the main checkout, extension registry
  (a stage after a core stage; one removing a core stage refused), the skill-gap rule (3 stories with the same work
  tag and no covering skill → one suggestion; 2 stories, or a covering skill → none; a need named in the installer
  Q&A → one; a refused tag → again only after 3 more), the per-clone command approval (same hash → no ask; changed →
  ask); overrides (a project skill, agent or rule with a core name wins and `doctor` lists it; an override naming a
  safety gate is refused at load, named, and the core gate runs).
Test files: `test/phase1-hooks.test.js`, `test/phase2-config.test.js`, `test/phase3-stories.test.js`,
  `test/phase4-tests-first.test.js`, `test/phase6-dashboard.test.js`, `test/phase6-launch.test.js`, `test/phase7-codex.test.js`,
  `test/journeys/setup.test.js`, `test/journeys/story.test.js`, `test/journeys/two-clones.test.js`,
  `test/journeys/state.test.js`, `test/journeys/lanes.test.js`, `test/journeys/tests-first-python.test.js`,
  `test/journeys/ui-look.test.js`, `test/journeys/safety.test.js`, `test/journeys/windows-paths.test.js`,
  `test/journeys/update.test.js`, `test/journeys/import.test.js`

## Known gaps

- Runner and lane worker both killed hard: the lane's processes live on (a watcher or a Windows job object would end them; none is built).
- Windows: a lane whose shell is gone while a backgrounded server runs on is not found after a hard-killed worker (the tree is found through its parent); POSIX ends it by a process-group kill.
- Windows: the lane pid the worker reports is checked only by its start time, not its parent (Linux also checks the parent).

## Status

Status: [trickster-status.md](trickster-status.md).
