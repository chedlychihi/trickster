# trickster: Status
<!-- template: spec -->

The Status of [trickster.md](trickster.md), moved out so that doc stays under the 800-line limit.

## Status

Story branches (#408) part 1 built: setting, rule, brief opening through GitHub refs and name guard ([spec](story-branches.md)); remote refs (#389): `remoteBase(base)` names `refs/remotes/origin/<base>` for ship sync, merge-gate merges and
audits, trains, dev releases and lane plans. `doctor` warns about tags named `<base>` or `origin/<base>`: "a tag shadows
the base branch; delete or rename it". Spec: [remote-refs](remote-refs.md). Changelog fragments (#668): [spec](changelog-fragments.md). Picture steps (#670) built: `trickster shot --steps` and lane page steps ([spec](picture-steps.md)). Look OK in chat (#962) built: the `look-ok-chat` hook and `story look-shown` ([spec](look-ok-in-chat.md)). Picture diff (#780) built: `trickster shot --diff` ([spec](dashboard-plan-build.md)).

Dev pin (#220) built: `channel: "dev"` pins `"dev"` (config format 3, a migration step) and reads the clone's version
from `<state>/pkg/current.json`; `trickster merge` updates the main checkout after the dev tag or says why not; `trickster
update --latest` (session start, `/sync`); until `/reload-plugins` hooks run the newer copy and say so. Spec: [dev-pin](dev-pin.md).

Planner (#87, #326) built: `story plan --path` prints the ranked path (ship blockers, in progress, unblocks, then track or gain order (#855; `leverage` only for a story without a gain), Next order, estimate; each spec's `Depends on`), lanes, parked, postponed, merged-not-moved and file or FORMAT Clashes; `card save` warns of overlaps;
the sweep's Path question shows it (OK sets the batch); the dashboard head and Today show the Plan. Specs: [planner](planner.md), [spec-aware-planner](spec-aware-planner.md).

CPU cap (#86, #223) built: a capped check warns at its start, names the cap in a lane's timeout reason, runs Windows lane
children on every CPU except 0-1, and doctor names the cap (`scripts/lib/cpu.js`, `test/cpu-cap.test.js`). Hook shell-traps (#295) prints a prompting command's prompt-free way. Switch must part E (#379) built: `doctor --audit` counts code smells on the `codeSmells` ratchet and reports docs hygiene, `check` ends with a Slowest line; spec [switch-part-e](switch-part-e.md).

Work router part 1 (#300) built: card save routes each card tiny, normal or risky from its Files and Build
(`scripts/story/route.js`, `prGate.router`); the tiny route replaced the light path (#76) in config format 5; the
tests-first commit-order and merge gates remain unchanged. Spec: [work-router](work-router.md). Risky approval (#392)
built: a risky story's `approved` fact and auto-ship wait for the card and security reviewers' APPROVED on one sha
(`scripts/hooks/agents-status.js` writes hook-only `verdict` facts on the full sha, `verdictAt` in `scripts/story/facts.js`); `ready` (`scripts/ship/merge.js`) needs the
security APPROVED at a risky PR's head; auto-ship skips a busy or dirty worktree. Spec: [risky-approval](risky-approval.md). Orchestrator guardrails part 0 (#84) built: review-round cap and owner answer. Spec: [orchestrator-guardrails](orchestrator-guardrails.md).

Story status (#698 part 1a) built: `trickster story status [--json] [--no-file] [--since <ISO>]` (`scripts/story/status.js`, `status-print.js`, `cli-status.js`) prints the plan as one view and writes `status.md`. Spec: [status-and-tracks](status-and-tracks.md). Watch and learn (#329) built: `trickster story learn` packs the session's prompts (`scripts/lib/transcript.js`, `scripts/story/learn.js`), agent `prompt-reader` labels them, `--apply` (`learn-apply.js`) files repeated causes as Inbox ideas and one `learned` fact; `learn.*` keys; skills `session-end` step 6 and batch.md. Spec: [watch-and-learn](watch-and-learn.md). Session checkpoint (#249) built: the prompt hook warns once at `handoff.warnPercent` of the model's window (#384: `git config trickster.compactAt` first, no warning while autocompact is on), hook `checkpoint` (PreCompact) saves a state-only checkpoint into `session.json`, orchestrate and welcome (`compact`) give it back, the hand-off gains Milestones and Next lines. Spec: [session-checkpoint](session-checkpoint.md).

Story management PR 1 (#22) built: model and verbs for main stories, milestones, Inbox exits, resolutions and log,
with the Done when gate, facts and restore. PR 2 built: the format 2 migration (`scripts/story/migrate-steps.js`, run by
`trickster update` and by a format 1 import), the readers on the log, issue links in steps, part merges, and
`trickster dashboard --ensure` (session start). PR 3 built: rule `story-writing`, skills for Inbox exits, report logs,
resolutions, stale items, main-story re-triage and the migration's Done when round, including Away log proposals.
Migration keeps moved steps' details; Process warnings match only the watcher's override reports.

Ship and merge part 1 (#20) built: the local merge gate (lanes and `doctor --audit` on the PR head before every merge, docs-only
included), unapproved lanes listed with their approve line (ship exit 5, check exit 1), `approve` saying what it saved, and
the 800-line doc limit (`audit.longDocsExempt`); the importer contract moved to [importer-contract](importer-contract.md). Spec: [ship-merge](ship-merge.md).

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
through node); `git-flags` refuses a guarded command reached through a runner (#391, [git-flags-nested](git-flags-nested.md)), not a script file run by name.
A hook added to the project's folder after setup is chained only after `doctor --git-hooks --chain` again;
the kept deny rules still refuse reading `core.hooksPath`.

Version 0.1.3 (faster ship, #56, and plugin main-checkout check, #61): lanes by area, a green `codex collect`
certifies the commit, and changed-files planning; `trickster doctor --setup` checks the plugin is installed for the
main checkout, and the approvals deny rule is Edit-only. Away (#22, docs/specs/attended-away.md) replaces Night: `modes.default` Night migrates to Normal (Away is never a default).

Version 0.1.1 fixes plugin installation: root marketplace, Bash/Windows CLI shims, and project settings merged on init/update with the installed version pin.

Phase 7 built: `trickster codex run <story>` sends the saved card and neutral sandbox/patch rules over stdin with
the exact Codex sandbox argv (no model override), a scrubbed environment, report, timeout (`--timeout-minutes`, else `codex.timeoutMinutes` (> 0, <= 1440), else 45) and process-tree kill; collect holds `codex.lock` only around the job record.
Jobs use full local clones outside the source repository under `codex.worktreeRoot` (default `<home>/codex-wt`),
never linked worktrees. `codex.enabled: "auto"` shares init's PATH detector; off commands exit 0 without writes.
The story records codex-started/done/red. `trickster codex collect <story>` replays supplied sequential binary
patches or stages raw uncommitted bytes in an isolated clone, runs the job's own `*.test.js` files there with an approved
`--test` lane of the job tree's config (must fail), checks final bytes against the job tree, requires lanes and those files green.
It commits tests before implementation on the job clone's branch; the source checkout stays untouched.
The Codex inbox lists available/running/done/red/collected jobs with escaped cards and the actual job diff in Changes.
A lane that ran and failed at collect (the tests-first stage that does not fail, or a final lane that is not green)
saves the job as `red` with a reason naming the lane; `codex run` then replaces it, keeping the old clone, report and
record with the `replaced-` suffix, as for any red or collected job. The other refusals (moved HEAD or branch, changed git setup, tree
mismatch, tests in the code patch, an unapproved or broken lane) change nothing: the job stays `done`.
Skill `codex` and its short prompt rules describe collection and review. Tests: `test/phase7-codex.test.js` (fake Codex only). Windows process-tree tests need an unrestricted host: this sandbox denies taskkill.

Phase 9 built: generic project-local importer, read-only dry-run, validated neutral shape, preserved ids and in-flight work, source-hash idempotence and per-clone import guidance; revert uses the untouched old backup.
Phase 5b1 built: light/docs-only checks, HEAD status and reuse, merge-only base sync, a ship queue (one ship per branch, two branches at once), PR/story facts, merge/Look OK gate, retained check/ship runs. Ship gates (#228) built: the audit before the lanes, the first red lane stops the rest (fallback last), PR-body placeholders healed, a card-reviewer's APPROVED auto-ships the hand-off.
Phase 5b2 (branch `phase-5b2-release`) built: the release run (`check --all`: every lane; `releaseRunsAll: false` lets a
cached green lane skip); the screenshot lane (`scripts/lanes/screenshots.js`: for a story linked to the check, the
approved `ui.screenshotLane.command` runs through the lane worker in a throwaway worktree of `origin/<base>` (Before)
and in the checkout (After), `url` polled up to 120 s, every page pictured by `trickster shot` (#287: Chrome, Edge or
`ui.browser`), the server's tree killed and awaited (≤ 10 s) after each side, the pictures stored on the story labeled
`before <page>` / `after <page>`, replacing earlier ones; no browser → skipped and named; a server that exits or never
answers → red; `TRICKSTER_SCREENSHOTTER`, `TRICKSTER_BROWSER`, `TRICKSTER_TREE_KILL` name test fakes); PR checks (`gh
pr checks --repo`, reported by ship and merge; the optional `prGate.requiredChecks`, a documented added config key read
from the base's config, refuses a required check that is failing, pending or missing, or unreadable checks).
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
Dashboard part 4 (#75), built: the story panel (dashboard-part4.md) and its five POST routes plus the picture GET.
Open: a page extension's module is loaded without the per-clone approval (phase 5's).
Dashboard components part 1 (#365, [dashboard-components](dashboard-components.md)), built: the dead builders (Today,
the head pipeline, the lifecycle chips and step groups, the Running now list), the phone (640 px) and 900 px blocks, dead
classes and overridden declarations removed; wide screens only. Test: `test/dashboard-ui-styles.test.js`.
Dashboard components part 2 (#365), built: one palette source (`tokens.js` `rootCss()`, inlined by the shell; look.css
holds no `:root`), the font-size and radius tokens (`--fs-1..13`, `--r-1..7`, `--r-pill`) in place of equal literals,
one `SHEETS` list (shell.js) for the links, the server and the cascade helper, and empty `ui.css`/`ui-pages.css`.
Kind and fact extensions built (Spec values, "Kind and fact extensions"): a
project's own story kinds (`like` for the branch prefix, skipped stages and tests-first gate) and fact kinds
(`requires`), a stage's `endsWith` checked against both, `story fact` recording an extension fact (so it ends its
stage), import accepting extension kinds, stages and facts plus a per-story `ext` object (2048 bytes at most). Tests: `test/extensions-kinds.test.js`, `test/extensions-review.test.js`.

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
- A test-only branch (every own file under a top-level `test/` or `tests/` or test-named, never under `.claude/` or a runtime path, no lane patterns; a base sync differs from its base parent only in such files) needs no Tests first commit or fact, and `merge` reads the commits at the fetched PR head; any other branch is checked as before.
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
- A ship queue holder that hangs (alive, never finishing) keeps every later ship of its branch waiting; only a dead
  holder drops out (phase 5b review, item 11).
- Screenshot lane: the Before side runs the branch's approved command in the base's checkout (a base without the UI
  only notes "no before pictures"); one url and port serve both sides in turn; old picture files stay until the state's
  cleanup; a browser that writes no picture is red, not skipped. The Before worktree gets `devEnv.linkDirs`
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
