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

### How it works

One story: idea → spec Q&A (Claude asks, you pick) → failing tests committed first → a builder agent writes the code →
a reviewer agent approves or sends it back → `trickster ship` checks locally and opens the PR → the merge train merges
the ready PRs. Modes (say the word to switch):
- **Light**: one story at a time, built by the main conversation.
- **Normal** (default): up to 2 builder agents at once.
- **Turbo**: every free slot proposed at once.
- **Away**: you leave; Claude works an agreed plan for a set time and never merges a single PR (a merge train may).

### The daily loop

1. Open Claude Code in the project and type `orchestrate`. Claude says the mode and starts the dashboard
   (`trickster dashboard --ensure`); open the address it prints (default `http://127.0.0.1:7777/`).
2. Answer its questions ("Needs you": merges, specs, triage) with the buttons.
3. Watch the Board while agents build, review and ship.
4. Leaving? Say "going afk" or "done for today": Claude runs the Needs-you block, then offers Away for 1 h / 3 h / 5 h /
   until morning. Say "back" when you return.

### Examples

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

A development workflow for [Claude Code](https://claude.com/claude-code) that works on any repository. Each change
moves through the same steps: a story, a spec, failing tests first, the build, a review, a local check, a GitHub
commit status, and a merge gate. Agents do the work, and a local dashboard shows where each story stands. You
configure it for your project instead of copying it in.

It comes in two parts. A Claude Code plugin brings the agents, skills, rules and hooks. An npm package brings the
`trickster` CLI. Your project keeps only its `trickster.config.json` and a gitignored `.trickster/` state folder.

**Checks:** [docs/checks.md](docs/checks.md) explains the PR checks, the local gate and the release run.

**Status:** #438 (workflow simplification, config format 8, [spec](docs/specs/workflow-simplify.md) and
[part 2](docs/specs/workflow-simplify-part2.md)): one story, one PR; typed steps; findings as ideas that expire; derived
stages; lane globs and a faster pre-commit lint; the small route by default; a scope lock during a batch (`story batch
done`) and a short session start. Phases 1-4, phase 5a (lane engine), 5b1 (light check, ship queue, merge gate and runs), 5b2 (release
run, screenshot lane, PR checks), 5c (standalone checks), 6 (dashboard), 7 (optional Codex), 8 (installer and update)
and 9 (generic import). Story management PR 1 (#22): model and verbs built (main stories, milestones, Inbox exits,
resolutions, log and Done when). PR 2: `trickster update` sorts the old list once (format 2: notes and decisions to a
story's log, none to the Inbox, nothing deleted; parent stories become main), readers read the log, an issue named in a step is tracked, a
multi-part story's merged PR is not flagged, and a session start brings the dashboard up. PR 3 adds rule
`story-writing` and skills for Inbox exits, report logs, resolutions, stale items, main-story re-triage and the
migration's Done when questions. Away proposals use the log; migrated steps keep their details and Process warnings
match only the watcher's override reports.
The plugin manifest and the CLI exist. The hooks run from a
SHA-verified copy of the pinned version, and refuse commits and pushes when that copy is missing or changed.
`trickster.config.json` is checked against its schema (`trickster doctor` names a bad key), state files are written
atomically, and `trickster doctor --git-hooks` installs git hooks that refuse commits, merges and pushes on the
protected branches. When the project has its own git hooks, `--chain` runs them after trickster's, with the same
arguments and stdin.
Version 0.1.1 fixed plugin installation: a pinned marketplace, Bash/Windows CLI shims, and merged project plugin
settings.
Workflow self-fixes (#38): skills name plugin agent types, ambiguous briefs and main stories take no agent,
main stories take no job card, `docs/parity.md` is the one parity checklist, shipping uses `trickster ship`, and
shipped/merged facts tick ship/merge tasks.
Version 0.1.3 adds faster ship (#56: lanes by area, a green collect certifies the commit, changed-files planning);
`trickster doctor --setup` checks the plugin is installed for the main checkout, and the approvals deny rule is
Edit-only (#61).
Away mode (#22): session start says what needs you ("Needs you: 2 merges, 1 spec ... (about N min)") and what would run without you; a leaving phrase offers the block, then Away for a length (`modes.awayLengths`, `modes.morning`, `modes.awayPriority`). Away never merges a single PR (a merge train may), approves a lane or restarts your dashboard; only a whole-message "back", "stop away" or "normal mode" (or its time running out) ends it; a question or a request keeps it (switch part D). Night is Away's old name.

Switch part D (#378, [spec](docs/specs/switch-part-d.md)): each agent's end adds a row to the run log (`<state>/runs.jsonl`: role, story, tokens, outcome; the Runs page lists them). `trickster traps add "<line>"` queues an agent-trap line and `trickster traps flush [--batch]` pushes the queue to the `docs/traps` branch for one docs PR a day or at Batch done (config `traps.file`, default `agent-traps.md` in `docs/`). When Away's time runs out no builder, test-writer or Codex job starts until you type again (running agents finish their step). Only a whole-message "back", "stop away" or "normal mode" ends Away; a question or a request keeps it. A failed command whose output matches a known pattern prints the cause and the fix: the core ships Windows, git and node patterns, and a project adds its own under `knownErrors` (`id`, `pattern` as literal text, `why`, `fix`).
Version 0.1.2 (Claude-guided setup, #42): install the plugin, then type `/trickster:setup`. Claude runs
`trickster setup --detect`, which writes nothing, and shows you one summary to confirm. Then it runs
`trickster setup --answers <file>`, which writes the config, the `.gitignore` line, the plugin pin with an `ask` rule
and the clone letter. It then runs `trickster update`, `trickster doctor --git-hooks` and one `trickster approve <lane>`
per lane, each behind Claude Code's Allow prompt. No lane runs at setup. `npx … init` is gone.
Workflow wired in (#45): every welcome adds the contract and orchestrate output; setup adds CLAUDE.md's Workflow block once; feature/fix requests use feature-build and orchestrate.
Issue intake: session start lists unlinked open GitHub issues for triage into a story and a tracking comment; doctor notes them without failing.
References part 1 (#62): `/trickster:references` offers comparable products for the user to pick. The CLI records
picks and rejections: `trickster references add <name> --link <https-url> --areas <a,b>`, `reject <name> --reason
"<text>"`, `list [--area <name> | --story <id>]`, `researched <name>` and `drop <name>` (all under
`trickster references`). The researcher writes one labelled file per pick in `docs/references/`; doctor notes
missing files, research older than 180 days (configurable), unknown areas and orphan files. Spec start, reuse-first
and card review read the area's picks; Reuse lines cite `from <name>: <pattern>`. The core ships no picks.
`/trickster:update` runs `trickster update` from the updated plugin:
- It checks the plugin's files against the tag's commit; a moved tag or a plugin that differs is refused.
- It backs up and migrates the config and the state; a failure restores the backup.
- It refreshes the git hooks and warns about changed overrides.
At session start, a plugin, package and pin that differ are refused. `trickster doctor --setup` is the setup check;
the guide: [docs/onboarding.md](docs/onboarding.md).
Install and update the plugin from the main checkout: the Claude desktop app loads a worktree session's plugins from
there. `trickster doctor --setup` fails when the main checkout's `.claude/settings.json` lacks `trickster@trickster`
and names the fix (`claude plugin install trickster@trickster --scope project`, run in the main checkout). Setup's
`approvals.json` deny rule is `Edit(**/trickster/approvals.json)`; update removes the `Write(…)` rule earlier setups wrote.
Setup offers trickster's own allow list (its CLI, `npm test`, the git worktree/merge/switch/add/commit flow and `git
status` in both shells, `git fetch origin [main]` and `git branch --list`/`--show-current`
only as exact commands, six read-only PowerShell helpers; never an arbitrary-code pattern) and writes it on the owner's
yes; `trickster update` prints an `offer:` line with every rule not yet allowed and `trickster doctor` a `hint:` line;
`trickster setup --allow` writes them later (#294, #383; the old `--allow <from>` still works). Claude Code asks
before every `trickster setup`; hook `git-flags` refuses it to a subagent, refuses git's `--output`, and `writeJson`
never writes through a linked `.claude` folder or settings file. The hook judges a call behind the wrappers Claude
Code strips (`time`, `nohup`, `timeout`, `nice`, `env`, `stdbuf`, `command`) and reads a PowerShell command
with PowerShell's escapes (#388). A guarded git, gh merge or trickster call reached through a runner (`sh -c`, `cmd /c`,
`pwsh -c`, `eval`, `xargs`, `node -e`, `ssh`, …) is refused, naming the plain form; `pwsh -EncodedCommand` is refused; a
line it can't check within 2 s is refused (#391, best effort: the merge gate is the real gate).
Setup/install part 1 (#19): the Bash/PowerShell `git-flags` hook checks git arguments and approvals-file write targets;
commit messages naming `--no-verify` and reads of `approvals.json` pass. Update removes the four old text rules in both
shells, preserving owner rules. Guarded-branch push, `core.hooksPath`, and commit/push hook-skip prefix deny rules stay
as guards when the hook is skipped. Routine approvals and fact fixes run in chat.
Setup/install part 2 (#19): `/trickster:update` runs `trickster update --from-chat <version>`, which moves the plugin
through the `claude` CLI in the main checkout (marketplace ref `#v<version>`, a stale worktree install record removed
first, a re-register fallback when the version did not move), then runs the new plugin's `trickster update`; the owner
reloads plugins, with no terminal step. The dev pin (#220): a `channel: "dev"` project commits `"trickster": "dev"`
once; each clone's version is its `.trickster/pkg/current.json`; `trickster merge` updates the main checkout after the
dev tag, `trickster update --latest` (session start, `/sync`) any other clone; no pin PR.
`trickster setup --shim` (on your yes) puts `trickster` on your own terminal's PATH:
`%USERPROFILE%\.trickster\bin\trickster.cmd` and the user Path on Windows (never `setx`, never the machine Path),
`~/.trickster/bin/trickster` and a printed profile line elsewhere; the shim runs the nearest project's pinned copy;
`trickster setup --remove-shim` undoes it; `trickster update` refreshes an installed shim's runner and `doctor` notes a
stale one. `doctor --setup` warns (never fails) for a user-scope plugin; `validateConfig`
refuses a `devEnv.worktreeRoot` inside `state.dir`; `trickster update` names the deny rules it removed.
Phase 3: `trickster story` keeps the clone's stories in `.trickster/` (stages, steps, tasks, sub-stories, waits), a
facts log moves them, `trickster story watch` reads the merged PRs on GitHub (two clones stay in step) and records a cloud build's
end (`story card brief <id> --cloud` adds the Windows rules and records the session; its Status push gives a
`cloud-done` fact, #387), and
`trickster doctor --restore` rebuilds the list from the facts and the PRs. `trickster story check [--new] [--json]`
(#313) prints each broken invariant of the list (8, `docs/specs/self-maintaining-stories.md`) with its story and fix
command, then the forced facts; it never writes the list, saves its breaks to `<state>/check-snapshot.json`, and
`--new` reports only breaks missing from that snapshot. `story log` and `story show --full` print every log entry.
Steps and log entries are typed (#313 part 2): a step is a `todo`, a `question` (`story step <id> "<text>" --question`,
`story answer <id>.<n> "<text>"` clears its Needs-you line) or `parked` (`story resolve <id>.<n> parked --to <story>`);
a story keeps 10 open steps and a step 2000 characters, longer refused, never cut; `story log <id> --kind <type>` writes
a typed entry with its fields (`--source`, `--verdict`, `--role`, `--sha`, `--pr`, `--exit`) or is refused naming them.
`trickster update` types an older list (config format 4) and splits a story over 10 open steps.
Story list safety (#376, `docs/specs/switch-part-b.md`): every write that changes `stories.json` first copies it to
`<state>/backups/list/` (the last 50, plus 14 daily copies, `daily/<day>.json`; a link there is never followed); `story
restore` lists them, `story restore <copy>` checks one against its manifest, keeps the current list, keeps the stories
the copy lacks (unless removed or merged since; it names them) and reconciles it with the facts (facts.jsonl never replaced).
A story's stage is derived since #438 (`stageOf`: the inbox and hold flags, a resolution or a merged PR, an open PR, a
branch ahead of the base, else To do; the latest fact gives the display word tests, building, checks or your look), never
stored: `story set --stage`, `story undo`, the move log and refused moves are gone; `story hold <id> "<why>"` and `story resume
<id>` set the flag, `story log <id>` shows the stages the facts took it through. The watcher writes
`<state>/view.json` (PR states, branch heads and commits ahead); a view over 10 minutes old shows its age. The
watcher clears a builder or test-writer absent from the running agents for 10 minutes. Done stories older than
`stories.doneDays` (14) leave `story list` (`--all` shows them) and the dashboard's Done lists; `story orchestrate` and
the In flight band print "Idle slot: #<id> is ready" per free builder slot (Light 0, Normal 2, Turbo 3, Away 1).
Facts come from tools and hooks (#313 part 3): every fact carries `via` (`hook`, `tool` or `forced`); `trickster story fact <id> <core kind>`
typed by hand is refused naming the tool (`merged`: `trickster merge`, `shipped`: `trickster ship`, `tests-written`, `built`, `approved`: the
agent-stop hook, which reads the `fact: tests-written branch=<b> commit=<sha> failing=<n>`, `fact: built branch=<b> commit=<sha>` and
`verdict: APPROVED|CHANGES|BLOCKED sha=<full 40-character head sha>` lines ending an agent's report; a bad line writes a `finding`, no fact). To repair a record,
the main conversation adds `--force "<reason>"` (`via: forced`; the `fact-guard` hook logs every call with its agent (`<state>/hook-calls.jsonl`) and the CLI refuses a call an agent made, `story set --force` too; each forced fact stores its agent and `story check` lists one made by an agent; `look-ok` is the owner's, by hand);
in Light mode `check --light` (and ship) records `tests-written` and `built` itself; `story check` and the retro list every forced fact. Problems are recorded as they happen (#395): a red check, ship or merge gate, a forced fact, a refused brief, a blocked tool call in an agent, a review round past 1 and an owner correction each add one `retro` log entry on the story (the same signal and subject count up); `trickster story retro gather` lists the open ones and `retro close --report <file>` closes those a retro covered. Phase 4: job cards (`trickster story card`,
refused for a feature or fix story until its failing tests are recorded, except on the tiny route), the orchestrator's check and batch, the
planner (`trickster story plan --path`: the ranked path, the parallel work and the parked stories; it reads each story's spec
and card for `Depends on` order and file or config-FORMAT clashes, and `card save` warns of another branch's overlap), the board sweep
(`trickster story sweep [--json]`, `sweep apply <file>`: triage, re-homes, quick wins and the path in one round), watch and learn (#329: `trickster story learn` at session end and Batch done reads this session's transcript on this machine, redacts secrets and sends only a small pack of your prompts, inline, to a haiku agent `prompt-reader` on the same model provider as the session; `learn --apply` files a cause repeated 3 times as an Inbox idea with its evidence, nothing else changes; off: `learn.enabled` false, other keys `learn.minFindings`, `maxIdeas`, `tokenCap`, `timeoutSeconds`), the session checkpoint (#249: at `handoff.warnPercent` (default 40) of the model's context window (1,000,000 for a `[1m]` model, else 200,000; this clone's `git config trickster.compactAt` overrides it), only while Claude Code's autocompact is off, the prompt hook adds one line, `/compact` while work is live, else a hand-off and `/clear`; any compact first saves a checkpoint from the state alone (goal, path left, stories in flight, agents) into `session.json`, and `story orchestrate` prints it after the compacted session starts; the session hand-off also carries "Milestones this session" and "Next" lines; `handoff.checkpoint` false turns the saving off), the
hooks that track running agents and check PR bodies, `trickster doctor --audit`, and overrides of core agents,
skills and rules (`trickster rule`). Phase 6: `trickster dashboard [--port N] [--restart | --ensure]`, a local dashboard on
127.0.0.1 (Board, story panel, to-do list, Checks, Runs, What changed, and your project's extension pages);
it prints its address and a start token every button needs. Session start (#377, [switch part C](docs/specs/switch-part-c.md)):
`--ensure` starts the dashboard from the SHA-checked pinned copy only (one per clone, under a lock), with `story watch` as
its child (`watcher.pid` holds pid and start; it ends with its dashboard), and the dashboard restarts itself once into a
newly pinned copy; the welcome runs `doctor --setup --json` in the background (1 s budget, else shown once at the next
prompt) and names each missing suggested tool with its install command, which only you run (`trickster tools` lists
them; `tools.suggested` is `{ name, install }`, config format 7); `graph.afterMerge` (off by default) runs
`graphify update .` in the main checkout after `trickster merge`. Dashboard part 1 adds the dark palette, stage glyphs,
44 icons and the main and More sidebar groups; wide screens only (no phone layout). `dashboard.theme` overrides the
shared tokens, for example `"dashboard": { "theme": { "accent": "#ff0000", "stage-building": "#00ff00" } }`.
The [dashboard spec](docs/specs/dashboard.md) lists every token (`tokens.js` is their one source, #365 part 2); the config check names unknown tokens and unsafe
values. Dashboard part 3 (#74) adds main-story swimlanes and Flat view, shareable URL filters, card signals, Inbox
triage, answers, check Stop requests, After merge by day and On hold; Needs you's Sweep row opens the read-only `/sweep`. #342 part 1 redraws the Board: a three-zone header with the
needs-you popover, seven labelled stage cells that filter (`?stage=`), Flat columns with a slim strip for each empty stage (By
main story is `?group=main`, a label column per main story, remembered per browser). #355 makes the Board tell the truth: a goal rail
in the sidebar (the goal, parts merged, a box per main story on the goal path), a story whose PR is open drawn in Merge with a
"fix round" or "waiting merge" pill, "Part N · name" cards, the goal path first in Next, and the console folded to one line; the In flight band (running checks, ships and trains with their live console, and every running agent, of any role or none, a cloud session's entry marked "cloud" (#386); the header's "Last run" line links to Runs), chips and short titles on every card (the story's details in two lines under the title, the whole text on hover), Waiting first use (only
while a story waits: `trickster story fact <id> first-use waiting`, Mark used), the Done panel (All / With PR / Closed without PR) and
the Inbox drawer (`i`, keys 1/2/3/H). `trickster changes [--since <date|24h|7d|handoff>]` and `/changes` list merged
work by main story; session start and the hand-off print the same digest and warn about a stale dashboard or plugin.
`/running` and
`/today` return 404. `dashboard.wip` sets advisory column limits (1–99); `dashboard.stageHints` overrides column hints
(up to 120 characters). The implementation is under acceptance checks; supplied-test conflicts and the Windows
process-tree and visual checks remain open. Dashboard part 4 (#75) draws the story panel whole (head, chips, stepper,
Next line, Answer box, Done when, Steps, Move log, Log by stage, PR and last check, hand-off card,
pictures, your note, Edit dialog) and lets you answer, tick or add a step, save or clear the note, edit, add a picture
and move a story from it, each change but the answer with an Undo toast; cards show their pictures. Linked stories
(#222): lane heads and Flat main-story cards show the sub-stories bar and `d of t done`, cards outside a lane carry the
parent chip `↑ #p <main title>`, a main story at Done has no lane unless `?main` names it, a main story's panel lists
its Sub-stories with Add, Link existing, Open next sub-story and their PRs, and `p` sets a card's main story. Phase 5a adds `trickster check [--all] [--lane <name>]`:
changed files select lanes (uncovered files use `fallbackLane`), green results can be cached, and `--all` runs every
lane. Each command needs the owner's approval in this clone (`trickster approve <lane>`, behind Claude Code's Allow
prompt; it prints what it saved or why not) before its first run or after its text or the config's `env.pass` changes. Approvals cover the command text
and the passed names; changes to what it invokes do not need a new one. In a `<runner> --test --test-timeout=N test/...` lane,
tracked `test/**/*.test.js` paths may be added, removed or reordered without a new approval (#315). Approvals and the cache live in `<git common dir>/trickster/`, where no branch can commit them. Runs use a scrubbed environment,
one attempt and a timeout that kills the process tree; results and timings live in the main checkout's state.
Test quality (#63): rule `test-quality` guides tests and `doctor --audit` ratchets literal delays, children not
stopped, temp folders not removed and missing timeouts. Lanes share per-user machine locks across worktrees in
`<home>/.trickster/locks/` (`TRICKSTER_LOCKS_DIR` moves it; an acquire removes dead lanes' locks): a waiter names the holder, then reuses a matching green cache result or runs once.
`lanes[].lock` defaults to `true`, `lanes[].lockWaitSeconds` to 1800; update removes the retired `lanes[].retry` key.
Codex run, collect, the ship check and a bare `trickster check` and the merge gate share heavy-job slots: `heavySlots` (1-8, default 2; 1 in Light mode),
using the clone's mode (a bare check waits with "Waiting for a heavy slot (<n> in use)"; ship's own check takes none).
One clone's ships waiting for a slot take it in the planner's rank (no story or off the path: after, in request order);
`trickster ship --queue` lists them (#375). A cached `node --test <files>` lane (the approval's test-file shape) skips each
test file unchanged since a green run, with what it requires and the lane's other files; `package.json`, a lock file,
`test/helpers/**`, the lane command or the node major empties those entries; only a whole green run saves files.
Commands still awaiting implementation say which phase builds them. Windows first. Private for
now: no licence and no npm release.

Every job card gets a **route** at `trickster story card save` (printed `#<id> route <route>: <reason>`): **risky** when
a Files path is a safety gate's, `runtime.protected` or `prGate.router.riskyPaths` (it needs `## First real run`),
**tiny** when every path is `docs/**` or a root `*.md` (never a `CLAUDE.md` or `AGENTS.md`) or the Build expects at most
`prGate.router.tinyMaxLines` (20) changed lines, else **normal**. The owner may pick one (`story triage … --route`,
`card save --route tiny|normal|risky`); below a computed risky needs a `decision` log entry; `prGate.router: false`
routes everything normal. A risky card's spec is first read by `trickster:security-reviewer`, whose attack list goes into the Test plan; after the build it reviews the diff too (read-only, `model: opus`, `effort: high`: hooks, process starts, allow lists, secrets, paths; a finding that weakens a safety gate is must-fix; its last report line is `verdict: … sha=<full 40-character head sha>`). A risky story is approved and auto-shipped only when the card-reviewer and the security-reviewer both report APPROVED on the same full sha (read from the hook's `verdict` facts, never from a story-log entry anyone can type), and the train and `merge <pr>` need the security-reviewer's APPROVED at the PR head ([risky-approval](docs/specs/risky-approval.md)); auto-ship skips a worktree another agent still works in, one with uncommitted changes or a merge, rebase, cherry-pick or revert in progress, or one on another branch. Review rounds are counted in code (#84): a reviewer report with no valid `verdict:` line on the branch's full head counts as CHANGES and never approves, and after two fix rounds the next CHANGES asks the owner the round-cap question; only `trickster story answer <id>.<step> "more|accept|split|drop: <reason>"` or the dashboard's answer button settles it (a subagent's answer is refused), and `accept` or `split` leave the merge to the owner's own `trickster merge`. The tiny route replaced the light path (config format 5): its builder commits a failing
test first, records `tests-written --by builder`, then commits the fix; Codex jobs are never tiny. One review at the end, affected tests while building,
and the full suite once at ship in `trickster check --light`. The commit-order and merge gates still apply.

More agents (#380, [switch part F](docs/specs/switch-part-f.md)): `trickster:isolation-reviewer` (shared state: worktrees, temp folders, ports, global git config, the home, other clones) reviews a risky card twice beside the security-reviewer; `trickster:qa-runner` (haiku) runs long checks for the main conversation and returns failing lines only (after a build its `trickster check --light` runs before any review, and the start hook refuses a card-reviewer or security-reviewer on a head with no green, [faster stories](docs/specs/faster-stories.md)); `trickster:module-reviewer` (skill `module-review`: map, prove, rank) is suggested in conversation and the owner decides, no schedule; `trickster:screens-checker` shoots before pictures at spec time and after pictures at the end; the ux-reviewer names the screen kind and reports a kind missing from `ux-references` as BLOCKED; the main conversation then runs skill `ux-research` (the owner picks 2-3 products, one researcher each).

Phase 5b1 adds `trickster check --light [--story <id>]`: tests-first for the linked story, secrets in the branch
diff, docs impact notes, then selected lanes. Changes containing only `docs/` files or Markdown run no lanes.
A clean green HEAD is saved in `<git common dir>/trickster/checks.json` and posted through `gh` under
`prGate.status` (default `local checks`). The same HEAD and lane commands and files reuse its green result;
`--all` bypasses reuse. Older certificates without lane fingerprints require another check.
Dirty checks remain diagnostic, and `--lane` runs only the named lane without certifying HEAD.

`trickster ship --title "<title>" --body <file> [--story <id>] [--base <branch>]` requires a clean work branch.
It fetches and merges `origin/<base>` when behind, runs the merge gate's audit on the changed files (a new finding
exits 4 before any lane, nothing pushed), runs the light check (its first red lane stops the rest; the fallback lane
runs last), pushes, creates or finds the open PR, posts the status, records the story's `pr` fact, and prints the URL.
Template lines left in the PR body are dropped first (an emptied section reads `None.`). Conflicts exit 3 and name the files;
a red check exits 4; unapproved lanes exit 5 before any lane runs, each listed with the `node "<path>/bin/trickster.js" approve <lane>` line (Claude Code's Allow prompt is the approval; `check` exits 1 with the same list). Ships of one branch wait in order in `<git common dir>/trickster/ship-queue.json` (two branches ship at once); dead processes drop out.
A card-reviewer's APPROVED on a story with a saved hand-off starts a detached `trickster ship --story <id>` in its worktree
(no hand-off, or a PR already linked: none, the story log says why).
A custom `prGate.localCheck` also runs after selected lanes, with the same per-clone approval and scrubbed
environment. Docs-only light checks skip it.

`trickster merge <pr>` requires the PR head's green status, a body matching `prGate.prTemplate`, the linked
story's tests-written fact when required, and the user's `look-ok` fact (`trickster story fact <id> look-ok --by you`, the owner's own: a subagent's is refused)
when `ui.lookStep` is on. The gate (status name, template, testsFirst, lookStep) is the config of `origin/<base>`, never
the checkout's, and the story is the PR's link or branch (a title naming another story is refused). Every `gh` call
names origin's repository (`--repo owner/repo`); `trickster check` posts a status only for a commit origin has. It merges with the PR
body as the commit body; before `gh pr merge` the local merge gate (#20) fetches the PR head into `refs/trickster-merge/<pid>`, runs the base's lanes the changed files select (every lane when none, docs-only PRs included) and `doctor --audit` on a temp worktree of it, and blocks when a changed file's audit findings rose over the base's (a PR head behind the base runs on a temp merge with it, `git merge-tree`, a conflict blocks: only the lanes of the files the base changed run, every PR lane when it changed a PR file, the others reuse the head's green check; the train does the same for each PR of a group; a Bash or PowerShell `gh pr merge` or `gh api` PUT to `pulls/<n>/merge` is refused by the `git-flags` hook, naming `trickster merge`); before that gate, `trickster story check --new` refuses a story-list break new since the last check on the PR's own stories, naming it (other stories' drift and cut step texts never block; no snapshot yet: today's breaks are saved as it and pass; the merge refreshes it; `story orchestrate` at session start also saves it and puts the count under Needs you); `doctor --audit` also flags a tracked `.md` over 800 lines (`audit.longDocsExempt`, default `["CHANGELOG.md"]`). With `channel: "dev"` in the base's config (default `"release"`), merge first commits "Version <next>-dev.<N>" (`package.json` and `.claude-plugin/plugin.json`) on the PR's branch, certifies that head (merge gate on the unpushed commit, pushed only when green; status, PR checks), merges, then tags `v<next>-dev.<N>` on the merge commit through `gh api`; a tag that exists stops it with the merge kept. `trickster update` refuses a dev version in a `release` project. `story watch` records the merged fact. `trickster runs [--last N]` prints check and ship
records from `<state>/runs.jsonl`, kept for `state.retentionDays`. Installed packages stay a doctor check.

Merge train (#291): `trickster merge --train [--max <n>]` takes every ready PR (all `merge <pr>` checks plus the
story's `approved` fact; at most `merge.trainMax`, default 6, the batch's order then oldest first), builds them onto the
base with `git merge-tree` (no checkout), runs the merge gate once on that tip and merges each in order, pinned to its
tested head; each story gets `merged {pr, base, sha, train: n}`. A PR conflicting with an earlier one leaves with a
`red` fact; a red tip splits in halves until the red PR is found (a `red` fact, a "Needs you" line and a PR comment);
a base that moved rebuilds the rest, a PR pushed mid-train leaves it. On the dev channel the Version commit goes on the
last PR and one tag marks the group. One merge (single or train) runs per repository (the lock
`<git common dir>/trickster/merge`); Away may merge a train, never a single PR. `doctor` lists test files no lane's
command names once lanes name test files; this repo's lanes are split (ship, install, lib, …) so a ship runs only the
lanes of its changed files. Spec: [merge-train](docs/specs/merge-train.md).

Base refs (#389): ship sync, the merge gate's temp merge and audit, trains, dev releases and lane plans use
`refs/remotes/origin/<base>` so a tag named `origin/<base>` cannot supply that ref. `doctor` warns when a tag is named
`<base>` or `origin/<base>`: "a tag shadows the base branch; delete or rename it". Spec: [remote-refs](docs/specs/remote-refs.md).

Phase 5b2 adds the rest of phase 5:

Screen changes compare first against owner-confirmed target pictures: one Q&A round records every difference in
the spec's `## Compare list`, carried verbatim by `story card brief` (missing list: warning; missing/changed target:
refusal). `ui.files` optionally replaces the screen globs (default `**/*.{html,css,scss,jsx,tsx,vue,svelte}`; without
custom globs a spec's Targets line also counts). `ui.reference` optionally names `{ "url": "http://localhost:5173",
"pages": ["/board"] }`: http/https with a hostname, remote allowed; `pages` defaults to `ui.screenshotLane.pages`,
paired by position. No `ui`: comparison is off. Trickster never starts the reference; a silent one uses the picture.
The builder posts a live preview and self-compares; the card-reviewer independently writes "Matches the targets".
UI stories without targets get 2-3 drawn options before the spec is final; visual-only fixes use screenshots.

- The release run: `trickster check --all` runs every lane; with `releaseRunsAll` (default true) no cached result
  counts. With `releaseRunsAll: false` a cached green lane is skipped.
- The screenshot lane: with `ui.screenshotLane` set, `trickster check` (and the light check of `ship`) for a linked
  story starts the approved `command` (the same per-clone approval as a lane) in a throwaway worktree of
  `origin/<base>` and then in the checkout, waits for `url`, pictures each of `pages` (default `/`) through
  `trickster shot`'s browser path, and stops the server's whole process tree after each side. The pictures (`before
  <page>`, `after <page>`) replace the lane's earlier ones on the story, in `<state>/pictures/`. Without Chrome or Edge
  (or `ui.browser`) the lane is skipped and named, never red; a server that exits or never answers (120 s) is red, and
  so is a `url` that answers before the server starts, is not loopback, or a page on another origin. A `ui.browser` is
  part of the lane's approved command: a branch that changes it is unapproved until `trickster approve screenshot`. The
  browser runs in a child process with the scrubbed environment; the Before worktree gets `devEnv.linkDirs` (default `node_modules`) as junctions, and
  a Before worktree left by a killed check is removed by the next one.
- `trickster shot <url> <out.png> [--width N] [--height N]`: a full-page picture of a page with the installed Chrome
  (first) or Edge, or `ui.browser`: headless (`--headless=new`), an absolute temp profile removed after, the browser
  stopped by its own pid once the png is written. A first headless pass measures the page's height over DevTools
  (`--remote-debugging-pipe`) at the width (default 1280); the picture's window gets it, at most 20000 px (not
  measurable: 1000 px, with a note). `--height` forces one. Agents use it instead of starting a browser themselves.
  No browser: `No Chrome or Edge found: screenshots are skipped; install one or set ui.browser`, a non-zero exit.
- UI rules (story #364): `trickster rule rule:web-design`, `ux-references`, `visual-templates`, `screens` and the `taste` template ship in `rules/`; a project's taste is `docs/rules/taste.md`, and `.claude/rules/screens.md` (`paths:` its `ui.files`) loads `screens` on screen files. After the card-reviewer, the ux-reviewer shoots the built screen and ends with `Picture check: MATCHES` or `CHANGES <n>` (CHANGES go back to the builder before the owner's Look).
- PR checks: `ship` and `merge` print the PR's remote checks (`gh pr checks --repo`). `prGate.requiredChecks`
  (optional, a list of check names, read from the base's config) makes `merge` refuse a required check that is
  failing, pending or missing, or checks that cannot be read.

Phase 7 adds `trickster codex run <story> [--timeout-minutes N]` (default `codex.timeoutMinutes`, else 45) and
`trickster codex collect <story>` (it frees `codex.lock` while its lanes run). `codex collect <story> --partial` applies a done or red (timed-out) job as one
`wip: #<id> Codex run <n>` commit without the final tests (no slot; the next check runs them); `codex discard <story>` closes it
with nothing applied (clone and report kept aside); both need `--yes` or a typed yes and refuse a live runner.
`story card save` over 4 `## Build` items prints `too big for a night` and a `story add --parent` split; `check --light` also audits the changed files.
`codex.enabled: "auto"` finds Codex on PATH with setup's detector; `true` requires it, `false` makes every Codex
command print "Codex is off" and exit 0. `codex.worktreeRoot` defaults to `<home>/codex-wt` and must be outside the
source repository. Each job gets a full local clone of its story branch (without a local branch, of `origin/<base>`,
and the clone creates the branch), the saved card on stdin, a scrubbed
environment, workspace-write sandbox, no network and approval_policy="never". The runner uses argument arrays,
a timeout and the lane engine's process-tree cleanup; after a red or timed-out attempt it also kills any process
still running in the job's clone; the report, log and job state live in `<state>/codex/`.

Codex cannot write `.git` or invoke `taskkill` in its sandbox. It leaves uncommitted files or both
`.trickster/tests-first.patch` (tests only) and `.trickster/implementation.patch` (the rest), applied in that order
from the job's starting commit. Review the dashboard's Codex inbox (`/codex`, Changes per job: the diff) and the
report first: `trickster codex collect <story> --yes` runs the job's tests and code on this machine, with no sandbox,
the network and the `env.pass` names (it says so and asks for `--yes` or a typed yes). Collection replays patches or stages raw uncommitted bytes in a temporary full clone,
verifies the tests-only stage fails through the source clone's approved lanes,
compares every final file byte for byte with the job tree (it then writes LF back to a changed file whose base version
was LF-only, so a CRLF rewrite is not a whole-file change),
and requires the final lanes to pass. It commits tests first, then implementation, on the job clone's branch;
the source checkout stays untouched. Existing failing `Tests first:` commits are supported. Missing approvals,
green tests-first stages, incomplete patches and moved job HEADs are refused. Collection repeated after success
does nothing. A red job, or one whose runner died, is replaced by the next `run`; its clone and report are kept with
a suffix. Git in a job clone runs no hook, fsmonitor or external diff its config names.
Faster ship (#56, part 1): this repo uses area lanes; green collection certifies its commit for check, ship and merge reuse
when its patch leaves `trickster.config.json` unchanged, recording fingerprints of the lane commands and files that ran.

Phase 5c adds standalone checks (the lane engine is separate):

- `trickster doctor --secrets [--staged] [paths…]` scans index contents by default, or the given files/folders,
  always including `trickster.config.json`: the staged scan reads both its staged and its working-tree copy, by design
  (the config holds names, never values). The pinned pre-commit hook refuses a hit and a staged `.env` / `.env.*`
  (`.env.example`, `.sample`, `.template` are fine); a staged file over 2 MB is skipped and named. Reports contain
  file, line and rule only; a `trickster: allow-secret` comment (`#`, `//`, `--` or `/*`) on a line of up to 2000
  characters permits an intentional example.
- `trickster doctor --packages` checks direct dependencies and dev dependencies in `node_modules`, and installed
  versions against `npm-shrinkwrap.json` or `package-lock.json` (v1–v3). Without a lock it checks presence; absent
  optional dependencies are allowed. Without `package.json` it skips.
- `trickster story check-tests <id>` checks the branch against `branches.base`: a `Tests first:` commit must touch
  tests before code, and the story's latest `tests-written` fact must name that commit in git. Test paths come from
  lane file patterns or `test/`, `tests/`, `*.test.*`, `*_test.*`; no lane commands run.
- `trickster doctor --specs` compares `docs/specs/**/*.md` Status sections with linked stories (a spec path in the
  story's details, or an imported `spec` field). A manual Done does not count as merged.
- `trickster doctor --docs-impact [--base <branch>]` compares committed changes since the merge base with
  `runtime.docsMap`. Missing doc updates are notes with exit 0; the default base is `branches.base`.

`trickster import --from <adapter> [--dry-run]` loads a project-local `importer` extension. A dry run reports stories,
facts, steps, hand-offs and queue counts without writing. Import keeps numeric ids, in-flight PRs, agent pids and old
worktree paths; new stories start past the imported ids with this clone's prefix. The old state remains the backup;
the same source hash is a no-op and a different source or existing stories/queue is refused. Each clone imports its
own state. Keep the earlier status context in `prGate.status`. Reverting the adoption PR returns to the old state and
drops stories and facts made after import; there is no `--back`. See the spec's neutral adapter contract below.
An adapter's stories may use the project's kind and stage extensions, its facts the project's fact extensions, and
each story may carry an `ext` object (the project's own JSON, 2048 bytes at most; `doctor --restore` keeps it) that the store keeps untouched.

A project adds its own story kinds and fact kinds in `extensions`: `{ "kind": "kind", "name": "review", "like": "fix" }`
is a story kind that takes the branch prefix, skipped stages and tests-first gate of `like`;
`{ "kind": "fact", "name": "deployed", "requires": ["url"] }` is a fact kind `trickster story fact <id> deployed` records by hand (only core kinds are refused),
and a stage extension's `endsWith` may name it, so recording it ends that stage. Core kinds cannot be redefined.

- Spec and phase plan: [docs/specs/trickster.md](docs/specs/trickster.md)
- Tests: `npm test` (Node 22 or later, no dependencies). Checks are local: `trickster check` and the local merge gate
  decide; the CI workflow (Ubuntu) runs only by hand ([CLAUDE.md](CLAUDE.md), the rules for developing trickster).
