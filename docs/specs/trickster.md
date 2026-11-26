# trickster: a development workflow for Claude Code, on any repository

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
  phase 2's git hooks on a hook crash, a commit or push on a protected branch is still refused. A card or brief is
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
     sync from merged PRs), estimates, the story check, hand-offs, the retro (lenses, page); the story-state hook; the
     work tag. Tests: `test/phase3-stories.test.js`, `test/journeys/two-clones.test.js`.
  4. Agents, skills, rules: agents explore-cheap, spec-reviewer, builder, card-reviewer, ci-fixer, docs-checker,
     pr-shipper, retro, test-writer, tracker, ux-reviewer; skills checkup, session-end, triage, where, windows-shell,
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
     the screenshot lane (Playwright's own browser), PR checks, the secret scan (+ `trickster.config.json`), the PR body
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
  - Platforms: "Windows first. The screenshot lane uses Playwright's own browser."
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
  `.env` is never read by trickster. Commands run through `cmd.exe /d /s /c` on Windows,
  so the config's quoting is cmd's. `check-secrets` covers `trickster.config.json`; the config holds names, never values.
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
  without fingerprints requires another check.
  Changed-files planning of the check (part 3) comes later.
  Status: tests-first commits `22a6115`, `7b6165f`; built (area lanes and collect certification with command/files fingerprints).
- "Before a release" = `trickster check --all` (`releaseRunsAll`): every lane, no cache. A project's release tooling is
  its own extension.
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

Config keys (values and an example: "## Config file"): `trickster` (version pin), `project` (name, owner, brief),
`branches` (base, live, protected, prefixes), `lanes` (name, command, files, cache, lock, lockWaitSeconds, failCount, timeoutMinutes) +
`fallbackLane` + `releaseRunsAll`, `env` (pass), `ui` (screenshotLane, lookStep, uxReviewer), `runtime` (paths,
protected, docsMap, scanRoots), `state` (dir, retentionDays), `prGate` (localCheck, status, testsFirst, prTemplate,
requiredChecks: optional, added in phase 5b2),
`devEnv` (start, perWorktree, worktreeRoot, linkDirs), `dashboard` (port), `codex`, `modes`, `playbook`, `tools`,
`extensions` (page, lane, agents, skills, stage, importer, override, kind, fact).

## Config file

`trickster.config.json` sits at the project's root, is committed, and is written by `trickster init` after the user
approves its summary. Every key has a default; the values below are an example web app.

```jsonc
{
  "version": 1,                       // config format; `trickster update` migrates older formats
  "trickster": "1.0.0",               // the pinned version (plugin and npm package); moved by a PR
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
    "screenshotLane": { "command": "npm run dev", "url": "http://localhost:3000", "pages": ["/", "/cart"] },   // Playwright's own browser
    "lookStep": true,                 // the user's "Look OK" before merge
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
    "prTemplate": ".github/pull_request_template.md",
    "requiredChecks": ["ci/test"]     // optional: remote PR checks (gh pr checks) the merge gate needs green; default none
  },

  "devEnv": {                         // round 4: generic hooks the project fills in
    "start": "npm run dev",           // "start dev env"
    "perWorktree": "npm run db:types",   // "per-worktree setup", run in each new worktree
    "worktreeRoot": ".claude/worktrees",
    "linkDirs": ["node_modules"]      // a junction to the main checkout's copy
  },

  "dashboard": { "port": 7777 },      // bound to 127.0.0.1 only, no auth

  "codex": { "enabled": "auto", "worktreeRoot": "<home>/codex-wt" },   // round 1: optional, on when init finds Codex

  "modes": { "default": "Normal" },   // Light / Normal / Turbo / Away

  "playbook": { "team": "docs/rules/team-playbook.md", "owner": "docs/rules/owner-playbook.md" },

  "tools": { "suggested": ["rtk", "caveman", "ponytail", "graphify", "ui-ux-pro-max", "humanizer"] },   // never required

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

An extension `{ "kind": "importer", "name": "old-workflow", "module": "tools/import/old-workflow.js" }`
registers the name for `trickster import --from old-workflow [--dry-run]`. `module` is a relative file inside the
invoking checkout, including after resolving junctions or symlinks. Absolute paths and traversal outside the project
are refused before loading. CommonJS and ES modules export `read(projectRoot)` (sync or async). The project owns and
trusts its adapter: loading it and calling `read` must be read-only, including during a dry run. No adapter ships in
the package; `test/fixtures/importers/old-workflow.js` is a test-only reference reading the fake `old-workflow/` folder.
Unknown, duplicate, unloadable or throwing adapters are named and cause no importer writes.
Shape checks guard against adapter bugs, not hostility: the trusted adapter runs code; accepted facts' `by`/`kind` and story stages are copied as supplied (an extension stage's name becomes the core stage it waits in).

The returned JSON-compatible object requires `cloneId` (one lowercase letter identifying this clone) and all seven
arrays below, including empty arrays. Numeric ids are positive safe integers; references must name an imported story.
Times are ISO UTC strings with milliseconds (`2026-11-23T10:00:00.000Z`). Array order is retained.
Story titles are capped at 300 characters, step text at 2000 and all other strings (including nested values) at 4000; longer strings are refused without clipping.

| Array | Required fields on each entry | Optional fields / meaning |
| --- | --- | --- |
| `stories` | `id`, `title`, `kind`, `stage` | Only these keys and optional `details`, `by`, `addedAt`, `updatedAt`, `link`, `parent`, `after`, `spec`, `tasks`, `parts`, `ext` are kept. Extra keys (including `needs` and `stageLog`) are dropped; steps go in `steps`. `kind` is a core kind or a kind extension; `stage` a core stage id or a stage extension's name, stored as the core stage after its `after` (its `endsWith` fact ends it). Optional `ext`: an object the project owns (e.g. `{ "<project>": {…} }`), at most 2048 bytes as JSON (refused past it, never clipped; an object of JSON values, no BigInt or cycle), kept as supplied and never read or changed by the core. |
| `facts` | `ts`, `story`, `kind`, `by`, `data` | Core fact kinds or fact extensions and their required data (an extension's `requires`) (e.g. tests-written: `branch`, `commit`, `failing`). `story` is a numeric string or this clone's prefixed ref; storyless `hook-failed` uses null. Exactly one `added` fact per story. Lines must fit under 4 KB without clipping. |
| `steps` | `story`, `id`, `text`, `done`, `at`, `stage` | `story` is numeric; step ids are unique within the story and kept, including gaps. |
| `handoffs` | `id`, `status`, `branch`, `worktree`, `prBody`, `tests`, `at` | `id` is the story number; core hand-off statuses, `tests` is passed/total, paths are absolute and exist. The worktree's branch must match when it is a git worktree. |
| `shipQueue` | `id`, `pid`, `branch`, `at` | `id` is a string or number, `pid` a positive integer; extra fields (e.g. `phase: "merging"`, `pr`) are kept. Dead entries are carried over too; the queue's normal dead-pid cleanup still applies on the next ship. |
| `worktrees` | `story`, `path`, `branch` | `path` is an existing absolute directory; optional `agent: { pid, role, since, agentId? }` carries a running agent. No worktree is moved, recreated or stopped. |
| `prs` | `story`, `number`, `branch`, `url`, `head`, `statusContext` | One current PR per story; `head` is its 40-digit SHA. Keep the earlier context in the config's `prGate.status`: a mismatch is refused so the existing merge gate still checks the same status. |

Removed stories may be absent from `stories` while their full facts history remains: one added fact and a final
`removed` or `merged-into` lifecycle fact are required. Their historical ids also floor the next new story id.
Duplicate story, hand-off, worktree, queue and PR ids, dangling references, missing arrays, and missing/duplicate added
facts are refused before writing. Adapters map their workflow's names to this shape; the core has no project adapter.
Dry-run counts and real-import counts use these same arrays. Imported history already applied to the story snapshot
is marked seen, so reconciliation neither adds a second added fact nor repeats automatic steps. Facts retain their
timestamps, authors, refs and data. New stories start after the highest imported id and use `cloneId` in facts, branches
and PR titles. The old workflow's files are never modified by the importer and remain the backup until deleted. A
story's `ext` is also put in its `added` fact's data, so `doctor --restore` brings it back; that line must fit
under 4000 bytes, which is why `ext` is capped at 2048.

Stories, facts, steps and hand-offs use the existing store/fact/hand-off writers in the main checkout's configured
`state.dir`. `worktrees.json` and `prs.json` retain their arrays; running agents go to `agents-active.json` with their
pid, role, job, worktree and branch. The ship queue goes to `<git common dir>/trickster/ship-queue.json`. Existing story,
fact, clone, hand-off or in-flight artifacts and a nonempty queue are refused. Package-only state is retained. The
import removes orphan `<state>.import-*` directories under the import lock, then locks the queue, stages state beside its
destination, renames the state first and writes the queue last, retaining the previous destination until success;
ordinary publication errors roll back the queue and restore the previous destination. The old source is still the
backup after a process or machine crash; publication across state and the git common dir is not one atomic rename.
If a crash interrupts the state renames, the next import restores the staged `.previous` directory when the destination
is absent before removing abandoned stages. If state was published but the queue is missing, rerun the same adapter
with the same source to write that queue. For an older importer crash that left a queue without `import.json`, stop
shipping, move that queue aside as a backup, and rerun the import from the untouched old source; inspect the saved
queue before resuming shipping. Keep the old source and any saved queue until recovery has been verified.

`<state>/import.json` records `version`, `adapter`, `sourceHash` and `counts`. The source hash is SHA-256 over the
adapter's returned object with object keys recursively sorted (array order retained).
The same adapter/hash preserves state, including after new work, and writes the queue only if missing; a changed
source is refused. Each clone runs its own import. With an importer configured and neither `import.json` nor
`facts.jsonl`, story commands name `trickster import --from <adapter>` and create no state. An imported clone can rebuild
a deleted story list with `doctor --restore`. Reverting the adoption PR
(config and project extensions) makes the old workflow read the untouched old files: all post-import stories and facts
are dropped. No reverse migration exists; `import --back` is an unknown flag (exit 2).

The page/stage extension registry is still phase 6; phase 9 adds only importer loading. Existing lane extensions keep
using the lane engine. Imports perform no GitHub writes or chat posts; the existing check/merge commands still use `gh`.

## Workflow self-fixes (story #38)

Six fixes to how the orchestrator and its agents run, met in real batches (causes on story #32). Tests:
`test/workflow-self-fixes.test.js`.

Status: built; tests-first commit `a146955` (Tests first: workflow self-fixes (failing)).

1. Role names: a skill or rule names an agent as `trickster:<name>` (the Agent tool's type), and `<name>` is a file in
   `agents/`. Bare in prose is for skills and rules (`skill retro`) only.
2. The agent's story: `scripts/hooks/agents-status.js` gives an agent a story only from "card on story #N" or when the
   brief names exactly one story id. Several ids without "card on story #N": no story (the entry shows the description).
3. Main-story guard: a main story (one with sub-stories) takes no job card (`story card save` refuses, naming its
   sub-stories) and the hook puts no agent on it.
4. One parity file: a rule or skill names `docs/parity.md` as the one parity checklist; a brief never invents another.
5. Ship: `skills/ship-a-branch/SKILL.md` names `trickster ship` (no "by hand", no "phase 5");
   `skills/orchestrate/notice.md` says `pr-shipper` ships outside Light mode.
6. Done gate: a `shipped` fact ticks the story's open task whose text starts with "ship", a `merged` fact the one
   starting with "merge" (case-free), so a merged story reaches Done without hand ticks.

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
  Playwright's browser on the story; the ux-reviewer runs (ui-ux-pro-max used only if installed); the merge gate
  refuses until the user's "Look OK" (a `look-ok` fact by you); a non-UI project never shows the step.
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
  PowerShell; `npm test`, `git status` and the Playwright browser start in the scrubbed environment (the Windows base
  set) with no missing-variable error.
Journey update (`test/journeys/update.test.js`): the pin moves from N to N+1 → backup made, config and state
  migrated, new rules active, a renamed key migrated with a notice; a migration that throws halfway → backup restored,
  still N; reverting the pin → N runs on its backup; plugin and package of different versions → refused at session
  start, naming the plugin, the package and the pin; a config newer than the package → refused with what to update;
  the tag `v<N+1>` moved to another commit after the update → refused, naming both SHAs; a config edited to another
  repository owner → ignored, the owner comes from the installed plugin; offline after an update → hooks run from the
  saved copy, each under 1 s; an override whose core original changed in N+1 → warned, both versions named, the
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

## Status

Story management PR 1 (#22) built: model and verbs for main stories, milestones, Inbox exits, resolutions and log,
with the Done when gate, facts and restore. Migration and readers are PR 2; skills and rules are PR 3.

Plugin in the main checkout: `trickster doctor --setup` fails when the main checkout's `.claude/settings.json` lacks
`trickster@trickster` (the desktop app loads a worktree session's plugins from there), naming `claude plugin install
trickster@trickster --scope project` in the main checkout; `/trickster:update` says the same. Setup's approvals deny
rule is `Edit(**/trickster/approvals.json)` only; a `REPAIRS` settings step (run by setup and update) removes the
`Write(…)` rule earlier setups wrote. Setup/install part 1 (#19) adds hook `git-flags` for git arguments and approvals
write targets; its settings repair removes the four text-matching rules in Bash and PowerShell. Guarded pushes,
`core.hooksPath` rules and hook-skip prefix rules stay. Routine approvals and fact fixes run in chat. Part 2 adds
`trickster update --from-chat <version>` (scripts/install/plugin-update.js), the PATH shim `trickster setup --shim |
--remove-shim` (scripts/install/shim.js) and the lows of issues #59 and #31; real run open.

Workflow wired in (#45): welcome adds the contract and orchestrate output; setup adds CLAUDE.md's Workflow block once; feature/fix requests go to feature-build and orchestrate. The real run is open.

Version 0.1.2 (Claude-guided setup, #42, and the gaps of Trial 1, #41): `/trickster:setup` and `/trickster:update`
are plugin skills; `trickster setup --detect | --answers <file>` (scripts/install/setup.js) replaces `init`, which
is removed with its terminal Q&A, saved answers and lane probe. `trickster approve <lane>` (scripts/lanes/approve-cli.js)
records an approval; setup's `ask` rule puts it behind Claude Code's Allow prompt; a check never asks. The git hooks
chain the project's own (`doctor --git-hooks --chain`, chain.json keeps it for a re-run). `update` refuses a plugin
whose files differ from the tag. Trial 1 gaps fixed: the welcome names only playbook files that exist; `--help` after
any command; `check` names each lane before it runs; ship says "PR checks: none yet"; the merge gate on a base
without a config (the install PR) is refused cleanly, naming GitHub; a command's synchronous error prints one line,
never a stack; a `test:<x>` lane covers `test/<x>/**`. Known limits: the `ask` rule covers `trickster approve` (also
through node); `git-flags` checks shell commands, not git aliases or scripts that write `approvals.json` or run git.
A hook added to the project's folder after setup is chained only after `doctor --git-hooks --chain` again;
the kept deny rules still refuse reading `core.hooksPath`.

Version 0.1.3 (faster ship, #56, and plugin main-checkout check, #61): lanes by area, a green `codex collect`
certifies the commit, and changed-files planning; `trickster doctor --setup` checks the plugin is installed for the
main checkout, and the approvals deny rule is Edit-only. Away (#22, docs/specs/attended-away.md) replaces Night: `modes.default` Night migrates to Normal (Away is never a default).

Version 0.1.1 fixes plugin installation: root marketplace, Bash/Windows CLI shims, and project settings merged on init/update with the installed version pin.

Phase 7 built: `trickster codex run <story>` sends the saved card and neutral sandbox/patch rules over stdin with
the exact Codex sandbox argv (no model override), a scrubbed environment, report, timeout and process-tree kill.
Jobs use full local clones outside the source repository under `codex.worktreeRoot` (default `<home>/codex-wt`),
never linked worktrees. `codex.enabled: "auto"` shares init's PATH detector; off commands exit 0 without writes.
The story records codex-started/done/red. `trickster codex collect <story>` replays supplied sequential binary
patches or stages raw uncommitted bytes in an isolated clone, verifies the tests-only stage fails using
the source clone's approved lanes, checks final file bytes against the job tree and requires green final lanes.
It commits tests before implementation on the job clone's branch; the source checkout stays untouched.
The Codex inbox lists available/running/done/red/collected jobs with escaped cards and the actual job diff in Changes.
A lane that ran and failed at collect (the tests-first stage that does not fail, or a final lane that is not green)
saves the job as `red` with a reason naming the lane; `codex run` then replaces it, keeping the old clone, report and
record with the `replaced-` suffix, as for any red or collected job. The other refusals (moved HEAD or branch, changed git setup, tree
mismatch, tests in the code patch, an unapproved or broken lane) change nothing: the job stays `done`.
Skill `codex` and its short prompt rules describe collection and review. Tests: `test/phase7-codex.test.js` (fake
Codex only). Windows process-tree tests need an unrestricted host: this sandbox denies taskkill.

Phase 9 built: generic project-local importer, read-only dry-run, validated neutral shape, preserved ids and in-flight work, source-hash idempotence and per-clone import guidance; revert uses the untouched old backup.
Phase 5b1 built: light/docs-only checks, HEAD status and reuse, merge-only base sync, serialized ship queue, PR/story facts, merge/Look OK gate, retained check/ship runs.
Phase 5b2 (branch `phase-5b2-release`) built: the release run (`check --all`: every lane; `releaseRunsAll: false` lets
a cached green lane skip); the screenshot lane (`scripts/lanes/screenshots.js`: for a story linked to the check, the
approved `ui.screenshotLane.command` runs through the lane worker in a throwaway worktree of `origin/<base>` (Before)
and in the checkout (After), `url` polled up to 120 s, every page pictured with Playwright's own browser found through
the project's `playwright`, the server tree killed after each side, the pictures stored on the story labeled
`before <page>` / `after <page>`, replacing the lane's earlier ones; no `playwright` → skipped and named; a server that
exits or never answers → red; `TRICKSTER_SCREENSHOTTER` names a test fake like `TRICKSTER_GH`); PR checks (`gh pr
checks --repo`, reported by ship and merge; the optional `prGate.requiredChecks`, a documented addition to the config
keys read from the base's config, refuses a required check that is failing, pending or missing, or unreadable checks).
Tests: `test/phase5b2.test.js`, `test/journeys/ui-look.test.js` (the ux-reviewer part stays with the agents). The
traps PR is not built: the spec names it without defining it.
Phase 5c built: standalone secret, installed-packages, feature-tests, specs-done and docs-impact checks; secret commits refused by the pinned pre-commit hook.
Phase 5a (branch `phase-5a-lanes`): `trickster check [--all | --lane <name>]`, the changed-files plan (against
`origin/<base>` first, the fallback lane for uncovered files), the lane runner (timeout and process-tree kill, also when
the runner itself is killed; a scrubbed env; one attempt; failCount; the last 64 KB of output), per-clone approvals of
the command plus its `env.pass` names and the lane result cache, both in `<git common dir>/trickster/`. The release
run (`releaseRunsAll`) came with phase 5b2.

Phase 8 (branch `phase-8-installer`): `trickster init` (four rounds, answers saved per round in `<git common
dir>/trickster/init-answers.json`, the lanes proposed from the test scripts, every command shown and probed after its
typed approval, `.trickster/` gitignored once, the config written last, the clone letter, the pinned copy saved, the
git hooks after the typed OK, the suggested tools, a story for a named skill gap, the Playwright command printed for
a UI, the setup check, the walkthrough); `trickster update [--source <repository>]` (the tag's commit through
`git ls-remote`, the copy fetched with `git clone` and recorded with its SHA-256 and commit, a moved tag refused naming
both SHAs, `<state>/backups/` holding the state and the config, the config and state migrations of
`scripts/lib/migrations.js`, `<state>/format.json` marking the state's format, `githooks/plugin.json` and `pinned.js`
refreshed, override warnings; the source and the tag's commit printed before anything changes; one update at a time
per clone (a lock in `<git common dir>/trickster/`); review fixes: a source starting with `-` refused and passed after
`--`, the tag's own commit fetched and checked out with no git hook, a link in its tree or in a copy refused (copied
and hashed never through a link), the old copy put back when the new one fails to land, `update-in-progress.json`
naming the backup so the next run restores a crashed update first, stale staging folders cleared, a failed restore
naming its backup folder; a failure restores the backup; the older version's update restores its backup when the
state is newer than it reads); the session-start check (plugin, package and pin; a config or state newer than the
copy reads) told to the session and refusing commits; `trickster doctor --setup`; `docs/onboarding.md`; the
walkthrough in skill `where` (its one home, printed by init). `--source` replaces the default
`https://github.com/<plugin owner>/trickster.git` for a mirror and for the tests' local fixture repository.

Approved 24-11. Phase 1 (repo skeleton) built on branch `phase-1-skeleton`, PR #1. Phase 2 (config and state) built
on branch `phase-2-config-state`. The git hooks are installed by `trickster doctor --git-hooks`: stubs plus a copy of
`hooks/pinned.js` in `<state.dir>/githooks/`, core.hooksPath pointing there, every deny rule shown before the typed
yes and added to `.claude/settings.json`. At each hook `pinned.js --git` verifies the pinned copy and runs its
`scripts/git-guard.js`; no fallback: until `trickster update` (phase 8) saves a copy, the install is refused naming
it. `doctor --restore` (journey state 3) moved to phase 3, with the facts log it reads (ruling 24-11). Spec change
24-11 (the user): `override` extensions (Spec values, "Overrides"), built in phase 4, warned by `update` in phase 8.
Phase 3a (story list, CLI, facts, rules, story-state hook, work tag, two-clone watcher, `doctor --restore`) built on
branch `phase-3-stories`; 3b (rounds and decisions, estimates, story check, hand-offs, retro) on `phase-3b-stories`;
two-clones journey 4 (a changed lane command asked once) is covered by phase 5a's per-clone approval tests.
Phase 4a (job card + tests-first gate, coordinator, orchestration check, batch line, hooks agents-status /
guided-collab / welcome / pr-format, audits, overrides; skill orchestrate as the job card's home) built on branch
`phase-4a-agents`: `trickster story card|batch|orchestrate`, `trickster doctor --audit [--update-baseline]` (ratchets in
the project's committed `.trickster-baselines/`), and a new command `trickster rule <kind>:<name>` that prints the file
a session uses (the override first; skills and agents reach rules through it). A plugin cannot unload its own skill:
an override "wins" by the welcome hook naming the project file at session start, `trickster rule` resolving to it,
and the job card reading its rules from it. The pr-format hook checks the body against `prGate.prTemplate`; its local
check and merge gate parts wait for phase 5. The agents-status hook refuses a builder or Codex start on a story
without its tests-written fact (the gate, beside `card save` and `card brief`).
Phase 4b (the core agents, skills and process rules as markdown: `agents/`, `skills/`, `rules/`, project-neutral;
the playbooks as headings only) built on branch `phase-4b-agents`, based on 4a; `test/phase4b-docs.test.js` checks
every command, rule and skill they name exists. Skills that need the ship script and lanes, the dashboard, Codex or
the onboarding guide name phase 5, 6, 7 or 8.
Review fixes 24-11: the hook reads a plugin agent's name (`trickster:builder`) as its role; a builder or Codex start
naming no story is refused while `prGate.testsFirst` is set (its brief is `card brief`); a story's kind is fixed once
it has a card or an agent started; `trickster rule` takes names only; the coordinator lock counts an unread lock as
held. Phase 5c's `story check-tests` verifies the tests-written commit against git and checks its test files and
order before code; running the lane to confirm the failing count remains with the lane engine.
Phase 6 (dashboard: server with its page registry, extension registry, page shell, client, icons, palette, Board with
story card, panel and owner, to-do list, Today, Checks with insights, Runs, Running now, lifecycle stepper and
pipeline, crash log, launch and `--restart`) built on branch `phase-6-dashboard` in `scripts/dashboard/`: pages drawn
on the server (every text escaped), the client only jumps, adds an idea and moves a story; the only POSTs are
`/api/stories` and `/api/stories/<id>/stage`, and a move goes through the same gate as `trickster story set`
(`scripts/story/typed-set.js`: a fact-decided stage refused, no force from a page, every story rule). A start trusts
or `--restart` stops a running dashboard only when its port answers with the pid file's pid and this main checkout.
Checks and Runs read `<state>/checks/*.json` (phase 5a's format).
Dashboard part 3 (#74), implementation under acceptance checks: the Board has main-story lanes, Flat view, URL
filters, card signals, Inbox exits, Answer and Stop, and Done apart by day. Running now is on the Board;
`/running` returns 404. Actions use the start token and act as `you`; answers and triage compare `expect` under the
store lock. Check records include pid, branch, SHA, PR, story and planned lanes; Stop requests flow through the
cache into the runner's AbortSignal. `dashboard.wip` and `dashboard.stageHints` configure column hints.
Open: supplied-test conflicts, full-suite and short-path checks, the browser comparison and Windows process-tree Stop.
Open: a page extension's module is loaded without the per-clone approval (phase 5's).
Kind and fact extensions built (Spec values, "Kind and fact extensions"): a
project's own story kinds (`like` for the branch prefix, skipped stages and tests-first gate) and fact kinds
(`requires`), a stage's `endsWith` checked against both, `story fact` recording an extension fact (so it ends its
stage), import accepting extension kinds, stages and facts plus a per-story `ext` object (2048 bytes at most). Tests:
`test/extensions-kinds.test.js`, `test/extensions-review.test.js`.

Known gaps (later phases):
- Kind extensions: the estimates (the per-kind multiplier, the per-kind samples and fix odds) read the kind's own
  name, never its `like`; an imported step's `stage` must be a core stage id (a story's may be a stage extension's).
- A story's `ext` comes back from `doctor --restore` only when it was imported: no command sets it after import.
- Codex: the journey safety item "a job that writes outside its worktree → the sandbox refuses the write, the job ends
  red, nothing outside changed" is verified only with the real Codex sandbox, not in the suite (the tests run a fake
  `codex` script, which has no sandbox).
- Codex collect checks that the tests-first stage fails, not that the base passed first (a lane failing at the base
  for another reason also counts as red); a lane at the base is not run, because a lane naming a test file the job adds
  fails there by design.
- Git in a Codex job clone runs no hook, fsmonitor, external diff or textconv, and the Changes view runs no git there
  but `ls-files` (the job's bytes are diffed in a fresh clone); a job whose `.git` changed since `run` (every entry but
  objects, refs, logs, the index, `packed-refs` and `*_HEAD`; a `.git` that is not a folder, or holds `commondir` or
  `gitdir`) is refused by the Changes view and collect, and collect checks again after its lanes ran. A clean or smudge filter set up before that record
  (the base's `.gitattributes` with the user's own config) can still run on collect's `git reset --mixed` in the job
  clone, after the user's `--yes`; any git command the user runs by hand in a job clone may run its filters.
- A fact whose move a story rule refuses is retried at every reconcile, and its "Move refused" overwrites the story's
  own needs text until a later fact moves it (phase 3 review, item 9).
- `gh` runs without a shell: a `gh.cmd` shim on PATH (no `gh.exe`) is not found (ENOENT); the watcher then says
  "GitHub not read". Resolve it through `where gh` if a user meets it.
- Two waiters can both find the same stale lock: one may remove the lock the other just took (`withLock`).
- State writes are not fsynced: a power cut right after a rename can still lose the new file on some disks.
- The stubs read the guarded branches from the config at hook time only; the branch list seen at install is not
  kept as a floor, so a config edit on a branch can unguard a branch for that branch's commits.
- The deny list cannot match combined short flags (`git commit -anm x`), config passed through the environment
  (`GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`), git aliases, or git run by a script; the git hooks cannot see a
  skipped hook either.
- A watched child on Windows can see a new process that took its dead parent's pid as alive (parent-watch).
- The secret scan reads text line by line: a secret wrapped in base64 (a Kubernetes secret, a data: URL) or split
  across lines is not found, and a staged file over 2 MB is skipped (named in the output). An unquoted value starting
  with `$`, `%`, `<` or `{` is read as a placeholder, so a plain password starting with `$` passes. A key must end in
  its secret word (or `_key`, `_value`, `_base`, `_access_key`): `DB_PASS`, `apiKeyId`, `password_hash` are not read,
  and a URL with credentials (`postgres://user:pass@…`) under a key that names no secret is not flagged.
- Tests first counts a test file by its name (`*.test.*`, `*_test.*`, `*.spec.*`, `test_*.py`) or a lane's
  `files`; a test named otherwise (a Rust `tests/x.rs`, a Java `src/test/.../FooTest.java`, a plain `test/x.js`)
  needs a lane pattern that covers it.
- init probes the lanes only: the screenshot lane's server and the `devEnv` commands are shown, not probed (a server
  keeps running); init does not ask for `devEnv`, the lanes' `files` or `env.pass` (edit the config after it).
- Skill gaps: init turns a need named in its Q&A into a story; the orchestrator's rule (3 stories with one work tag
  and no covering skill, a refused tag again after 3 more) is not built yet.
- update: the moved-tag check runs at `update` only (hooks are offline); going
  back restores the state as the backup holds it (stories and facts made after the update are dropped); an update of
  a version whose state format is unchanged makes no restore on the way back.
- Lanes on Windows: a lane that exits normally can leave background processes running (its shell is gone, so
  `taskkill /T` finds no tree; POSIX kills the lane's process group). A hard-killed lane worker leaves the lane's
  processes running on every platform (only the runner's death is watched).
- The branch secret scan reads the branch's final diff: a secret added in one commit and removed in a later one of the
  same branch is not flagged, though it stays in the pushed history (phase 5b review, item 10).
- A ship queue holder that hangs (alive, never finishing) keeps every later ship in the clone waiting; only a dead
  holder drops out (phase 5b review, item 11).
- Screenshot lane: the Before side runs the branch's approved command in the base's checkout (a base without the UI
  only notes "no before pictures"); one url and port serve both sides in turn; old picture files stay until the state's
  cleanup; a Playwright browser that is not downloaded is red, not skipped. The Before worktree gets `devEnv.linkDirs`
  (default `node_modules`) as junctions to this checkout's copies, so it runs the branch's installed packages, not the
  base's; build output, generated files, `.env` files and other gitignored inputs are not there, and a base whose
  `package.json` needs other packages can fail (only noted). A Before worktree left by a killed check is removed by the
  next check of that clone (Ctrl+C or SIGTERM remove it at once); a link that cannot be removed keeps its worktree.
  The browser runs in a child with the scrubbed environment, but it is still the project's own code with the user's
  file access.
- Look OK is a `look-ok` fact recorded with `--by you`; the facts log trusts its `by` field, so an agent that types
  `--by you` passes the gate (story steps carry no author at all).
- The story watcher, orchestrate and retro still call `gh pr list` without `--repo` (gh picks the repository from
  the checkout's remotes); ship, merge and the status post name origin's repository.
