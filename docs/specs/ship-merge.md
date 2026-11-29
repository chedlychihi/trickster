<!-- template: spec -->
# Feature spec: ship and merge, part 1 (area #20)

Feature: ship and merge, the area spec (#20; #21 and #29 folded in), part 1: the merge gate's local docs lane and
  audit, lane approvals from chat, the approve bug, the re-ship of an open PR (issue #61), the doc line limit
Goal: nothing merges that turns the base branch red, and approving a lane takes one click in Claude Code. On 25-11 the
  owner hit each gap: a docs-only PR (CI skipped) merged and broke the docs and neutral tests and the spec template
  audit; a PR left literal sleeps the audit flags; `trickster approve` run from a worktree saved nothing and said
  nothing; ship told the owner to run `trickster approve`, which the installed (older) CLI did not have; a re-ship
  after a push tried `gh pr create` on the PR that already existed; a spec grew past 800 lines unflagged.
Who: the owner (approvals, merges); the main conversation (runs approve, runs merge); agents (ship, report lanes).
Flow:
  1. A branch adds or changes a lane (or the project's first ship meets an unapproved one) → `trickster ship` (and
     `trickster check`) lists the unapproved lanes before running a lane or pushing, and stops (ship: exit 5), each
     lane with its command and the one line that approves it. Ship checks again after merging the base in.
  2. An agent (`trickster:pr-shipper`, `trickster:builder`) gets that stop → it never runs approve; it reports the
     list to the main conversation and ends.
  3. The main conversation runs the approve line once per lane, in chat → Claude Code's Allow prompt (setup's `ask`
     rule) shows the command; the owner's click is the approval. No terminal, no path to type, no `cd`.
  4. `trickster approve <lane>` → prints exactly what it saved (lane, command, env.pass names, file) or why nothing
     was saved, with exit 1. It re-reads the file after the write; a lane that is not then approved is an error.
  5. The main conversation ships again → the lanes run, the branch is pushed, the open PR is found by branch name
     (head ref) and reused, never created twice; the `local checks` status is posted on the pushed commit.
  6. `trickster merge <pr>` → after today's gates (status, required checks, template, tests-first, Look OK) and before
     `gh pr merge`, the **local merge gate** runs on the PR's head commit, docs-only PRs included:
     a. the lanes the PR's changed files select, with the base branch's config, never the docs-only skip and never
        zero lanes; a green certificate of that commit in this clone holding the same lanes and commands is reused;
     b. `doctor --audit` on the head and on the base, judged against the base's baselines: in a file the PR changes,
        the merge blocks when that file's finding count rose over the base's; every other finding is a note. On the
        head, a lane of the head's own config whose command is approved in this clone (exactly, or with free test paths, #315) also credits its
        `--test-timeout` (#311), only for the files that command names literally (an `npm` command credits none);
        nothing else of the head config is read.
  7. Green → `gh pr merge … --match-head-commit <sha>` as today. Red → the merge stops naming the lane or finding.
Who can do what: only the owner approves (the Allow click); agents and Away never approve; only `trickster merge`
  merges; the PR's branch never chooses its own lanes, commands, env.pass, links or baselines at merge.
Created / changed: a temp worktree per merge gate (`trickster-merge-<pid>-*` in the OS temp folder) and a private ref
  `refs/trickster-merge/<pid>`, both removed after; the check record of the gate's lanes; config key
  `audit.longDocsExempt` (optional).
Ends / cleanup: worktree and ref removed on green, red and error; ones left by a dead merge are removed before the
  next merge adds its own (as the screenshot lane's Before worktree).
Settings: `audit.longDocsExempt` (default `["CHANGELOG.md"]`). The base branch's `lanes`, extension lanes,
  `fallbackLane`, `env.pass`, `devEnv.linkDirs`, `runtime.scanRoots` and `.trickster-baselines/`.
Notifications: the audit note on merge; no CI change (this repo's CI runs only by hand since 28-11; the local gate covers every PR).
Touches: `scripts/ship/merge.js` (the gate step), a new `scripts/ship/merge-gate.js` (ref, worktree, lanes, audit),
  `scripts/lanes/base-worktree.js` (a worktree of any commit, a prefix, the caller's config), `scripts/lanes/check.js`
  and `scripts/ship/ship.js` (the approvals stop), `scripts/lanes/approval.js` (the list and the approve line),
  `scripts/lanes/approve-cli.js` (all lane names; what it saved), `scripts/audit/run.js` (a `findings` list; a
  baselines folder), `scripts/audit/doc-sizes.js` (the line limit), `scripts/lib/config.js` and
  `scripts/lib/migrations.js` (the key), `test/helpers/fake-gh.js` (moved head, `--match-head-commit`);
  `docs/specs/trickster.md` (split under the limit, and its Status) and a new `docs/specs/importer-contract.md`;
  skills `ship-a-branch`, `setup`; agents `pr-shipper`, `builder`; `README.md`.
Reuse: `allLanes`, `makePlan` and `changedFiles` (`scripts/lanes/plan.js`); `isApproved` / `record`;
  `runCachedLane` and the lane certificate (`scripts/ship/status.js` `reusable`); `withBase`'s temp worktree, links
  and stale cleanup; `baseGate`; `audit()`; the `ask` rules of `scripts/install/plugin-settings.js`; the re-ship
  lookup of PR #71 (`find()` in `ship.js`).
Not included (part 2, next): auto-ship of approved builds and auto-merge (`autoMerge` per rigor); refusing a raw
  `gh pr merge` and the ruleset backing it; behind-main re-check; owner review of a big PR or one touching protected
  files; rounds moving every story on a branch; self-heal and two checks at once; #78. Also not here: a CI change.
Open questions: none (owner's answers 26-11).

## Spec values

- Lane names (approve, the list, check): every lane of `allLanes(config)` (config lanes and extension lanes),
  `screenshot` for `ui.screenshotLane`, and `local-check` for a custom `prGate.localCheck` (not `trickster check`
  itself). `trickster approve local-check` approves that exact command; `approve-cli.js` resolves all three kinds.
- The list: the lanes the plan selects (`makePlan(config, changedFiles, { light })`), plus every lane the branch adds
  or whose command or env.pass names differ from the config at the merge-base (`git show <merge-base>:<config>`),
  plus `local-check` when custom, each checked with `isApproved`. Any unapproved → this text on stderr, nothing run:

  ```
  Unapproved lanes (the owner approves each in chat; Claude Code asks first):
  - <lane>: <command> [with env.pass A, B]
    <approve line>
  Approve them from the main conversation, then ship again. Agents never approve: report this list.
  ```

- Order in ship: options → clean tree (exit 2) → body format (exit 2) → the list (exit 5) → `syncBase` (conflict:
  exit 3) → context re-read → body format again (exit 2) → protected branch (exit 2) → the list again on the merged
  config (exit 5) → light check (exit 4) → push. A ship stopped by the list records a red run with reason
  `unapproved` and pushes nothing. `trickster check`: the list right after the plan, before the cheap gates (exit 1);
  `check --all` uses the same list for every lane (replacing its own loop in `check.js`).
- The approve line is always `node "<abs path>/bin/trickster.js" approve <lane>`, forward slashes, the path of the
  CLI that is running; when that is a pinned copy, the main checkout's pinned copy
  (`<main checkout state>/pkg/v<pin>/bin/trickster.js`), never a worktree's. Setup's `ask` rule
  `node *trickster* approve*` (`plugin-settings.js`) covers it, so the command exists and asks. The same line is used
  in every message that names approve (`approval.js`, ship, check, merge, skill `setup` step 6).
- `trickster approve <lane>` output, one line each, exit 0 only on the first two:
  - saved: `Approved in this clone: lane <lane> runs <command>[ with env.pass A, B]; saved in <absolute approvals file>`
  - already: the same line with `already approved;` in place of `saved in`, the file still named.
  - no config: `trickster approve: no trickster.config.json in <folder>: run /trickster:setup first`
  - no lane: `trickster approve: no lane <name> in <folder>'s trickster.config.json (lanes: a, b, c)`; a name with
    `/`, `,` or a space adds `: approve one lane per line`.
  - Away: today's text. Hidden characters: today's `refused command …` text.
  - not saved: `trickster approve: lane <lane> was not saved in <file> (<reason>)`, exit 1; `<reason>` is the
    thrown write error's message (e.g. `EISDIR …`, `EPERM …`), or `file does not hold the approval` when the file
    read back after the write does not approve the command.
  The config read is the checkout's own (a worktree's branch config, so a lane the branch adds is approved before its
  ship); the file is always the clone's trust folder, the same from every worktree. A base lane the merge gate
  needs is approved from a checkout of the base (the main checkout on it); merge's list says so.
- Merge gate order in `trickster merge <pr>`: Away refusal, PR open, valid head SHA, `baseGate`, status, required
  checks, template, tests-first, Look OK, then the local gate, then `gh pr merge` with `--match-head-commit`.
- Local gate steps, base = `pr.baseRefName`, config = `gate.config` (lanes, env.pass, linkDirs, scanRoots):
  (1) `git fetch origin +refs/pull/<n>/head:refs/trickster-merge/<pid>` (never FETCH_HEAD); that ref must equal
  `headRefOid`, else `PR #<n> head moved to <sha> during the merge; run trickster merge <n> again`; right after a
  push this is expected (GitHub's PR ref lags) and a retry is fine; (2) a detached worktree of that SHA (`withBase`
  with a commit, prefix `trickster-merge-`, `gate.config`'s `devEnv.linkDirs`); (3) changed files =
  `git diff --name-only --no-renames -z <merge-base(sha, origin/<base>)> <sha>`; (4) lanes = `makePlan(gate.config,
  files)` (no `light`); none selected (an empty diff, or uncovered files and no `fallbackLane`) → every lane of
  `allLanes(gate.config)`; (5) each lane approved in this clone with the base's command and env.pass, else the list
  (with "approve from a checkout of <base>"), exit 1, nothing run; (6) reuse: a green certificate of this SHA whose
  lanes and command hashes cover the plan → `Merge gate: reused green check of <sha7>`; else each lane runs in the
  worktree (`runCachedLane`, `gate.config.env.pass`) and the result certifies the SHA; a head changing only `package.json`
  and `.claude-plugin/plugin.json` over its one parent (the dev channel's Version commit) reuses the lanes the parent's
  green certificate ran (same SHA, command and files) and runs only the others (#229); (7) the audit below.
- Audit inputs: base baselines = `git show origin/<base>:.trickster-baselines/<f>` for `doc-sizes.json`,
  `near-copies.json` and `test-quality.json` (a missing one is absent) written to a temp folder passed as
  `audit(root, config, { baselines: <folder> })`; `audit` keeps `problems` (strings, as `doctor --audit` prints) and
  adds a parallel `findings: [{ file, text }]`. File of a finding: doc size, doc template, line limit and near-copy
  findings carry theirs; a test-quality key is `<file>:<rule>`, its file is the part before the last colon.
- Audit rule (owner 26-11): the audit runs on the head worktree and on a base worktree (`withBase`), both with the
  base baselines; per file, count findings. A changed file whose head count is above its base count blocks; a changed
  file at or under its base count, every unchanged file and a finding with no file are notes.
- Doc line limit (#20 step 7; owner 26-11): `doctor --audit` reads `git ls-files -z` and measures each `.md` under
  `docs/`, `skills/`, `rules/`, `agents/` and the root `README.md`, `CLAUDE.md`, `AGENTS.md`, except the paths in
  `audit.longDocsExempt` (default `["CHANGELOG.md"]`, project-relative, forward slashes); over 800 lines (a CRLF
  counted as one end) → `<file>: <n> lines, over the 800-line limit: move a section to its own file and leave a
  one-line pointer`. No baseline, no slack. Config: `validateConfig` refuses a non-array or a non-string entry,
  naming the key. Migration: a `migrations.js` step records the new optional key (no config is rewritten; the
  default applies), with its test. Part 1 brings `docs/specs/trickster.md` (822 lines on 26-11) under it: its
  `## Importer contract (phase 9)` section (about 63 lines) moves to `docs/specs/importer-contract.md` (unmarked),
  replaced by one line pointing there; links to that section are updated.
- Merge gate messages (stdout for progress, an error for a stop; a stop leaves the PR open):
  - `Merge gate: PR #<n> at <sha7>: lanes <a, b> on <k> changed files`
  - lane red: `Merge gate red: lane <lane> failed on <sha7>; fix it on the branch and ship again` (the lane's output
    tail above it, as `trickster check` prints it)
  - audit block: `Merge gate: doctor --audit finds new problems in files this PR changes:` then
    `- <finding>` lines
  - audit note: `Audit note (not blocking): <file>, <file>`
  - green: `Merge gate green: <lanes>; no new audit findings in changed files`
- Failure modes: the fetch fails → `could not fetch PR #<n>'s head from origin; the merge gate runs it locally`
  (stop); worktree add fails → stop naming git's line; ref or worktree removal fails → a warning naming it, never a
  failure; a lane times out → red as in check; Ctrl+C / a killed merge → the next merge removes the stale worktree
  and `refs/trickster-merge/<dead pid>`; two merges at once → each its own pid ref and worktree, the lane cache and
  approvals under their existing locks.
- Abuse: the PR's branch cannot (a) change which lanes run, their commands, env.pass or links (base config), (b)
  raise a ratchet (base baselines), (c) skip the gate by touching only docs, (d) slip a new head past the gate (the
  private ref equals `headRefOid`, and `--match-head-commit`), (e) exempt its own long doc (`longDocsExempt` read
  from the base). The lanes do run the PR's tests: that is the point; the commands are the base's approved ones.
- Issue #61 (re-ship): fixed by PR #71 (story #71): ship finds the open PR by `--head <branch>` and
  `headRefName === branch` (forks skipped), and a `pr create` that answers "already exists" re-finds it once. Part 1
  keeps those tests and adds the re-ship to its real run; no code change planned.
- Skills and agents: `ship-a-branch` gains two steps: exit 5 (the main conversation runs each approve line; an agent
  reports the list) and the local merge gate of `trickster merge`. `pr-shipper` and `builder`: on exit 5, report the
  list, never approve. `setup` step 6 uses the approve line.

## Test plan

Merge gate (`test/ship-merge.test.js`, a bare remote where the test creates `refs/pull/<n>/head`; fake `gh`
  answering `pr view`, statuses, `pr checks`, `pr merge`, with an env switch reporting a moved head and refusing a
  `--match-head-commit` that differs; fake lane scripts; never the real codex):
  - a docs-only PR whose docs file breaks the docs-covering lane → refused naming the lane, `pr merge` never called;
    fixed → merged.
  - zero lanes: a config without `fallbackLane` and a changed file no lane covers (and an empty diff) → every lane runs.
  - audit: a new finding in a changed file (a spec missing a template heading; a new literal sleep in a changed test)
    → refused, listed; a changed file whose old finding count does not rise → merged with a note; a finding only in
    an untouched file → merged, the note names it.
  - a green certificate of the head with the same lanes → reused, no lane run; ship's docs-only light certificate
    (fewer lanes) → the missing lane runs.
  - abuse: the PR drops or weakens a lane, changes env.pass or `linkDirs` → the base's run; the PR raises a baseline
    or adds itself to `longDocsExempt` → the base's values judge it.
  - race: the moved-head switch → "head moved", nothing merged; a push between gate and merge → the fake `gh`
    refuses `--match-head-commit`.
  - an unapproved base lane → refused with the approve line and "approve from a checkout of main", nothing run.
  - cleanup: worktree and `refs/trickster-merge/<pid>` gone after green, red and a thrown error; a dead pid's worktree
    and ref removed by the next merge; a failed removal is a warning.
Approvals (`test/ship-approvals.test.js`, fake `gh`):
  - a branch adding a lane, an extension lane, a screenshot lane, a custom `local-check` → ship exits 5 before any
    push or gh call, each listed with command, env.pass and approve line; `check` and `check --all` exit 1 with the
    same list; after approving, ship runs and pushes.
  - base merged in by `syncBase` adds an unapproved lane → exit 5 after the sync, nothing pushed; a dirty tree or a
    bad body still exits 2 first.
  - a changed command or a new env.pass name against the merge-base config → listed again.
  - the approve line: from the pinned copy run in a worktree → the main checkout's pinned path; from another
    checkout's `bin/trickster.js` (a path with spaces and non-ASCII letters) → that path, forward slashes; running
    the printed line prints a saved line.
Approve (`test/journeys/approve.test.js`): saved line names lane, command, env.pass and the clone's approvals file;
  from a worktree on a branch that adds the lane → saved in the main clone's trust folder; again → `already approved`;
  `local-check`, `screenshot` and an extension lane resolve; `docs/codex` or two names → the one-lane-per-line error,
  nothing saved; `approvals.json` made a directory → `was not saved in <file> (EISDIR …)`, exit 1; Away → refused.
Re-ship (`test/ship-reship.test.js`, kept): stale head SHA reused; fork skipped; "already exists" race re-found.
Doc line limit (`test/phase4-tests-first.test.js`, beside the doc-size tests): a tracked `docs/` `.md` of 801 lines
  (CRLF and LF) is a finding naming file and count; 800 lines is clean; an untracked file, a `.md` outside the
  measured places, `CHANGELOG.md` and a path in `longDocsExempt` are not measured; a bad `longDocsExempt` is refused
  naming the key; the migration step leaves a config without the key unchanged; this repository's measured docs are
  all at most 800 lines (guards the split of `docs/specs/trickster.md`).
Rules (unit, `test/ship-merge.test.js`): findings carry files (a `<file>:<rule>` key); the per-file count rule; the
  approve-line path.
Test files: `test/ship-merge.test.js`, `test/ship-approvals.test.js`, `test/journeys/approve.test.js`,
  `test/ship-reship.test.js`, `test/phase4-tests-first.test.js`
The real run: through Claude Code in this repository: a branch adding a lane, ship stops, the main conversation
  approves with one Allow click, ship again; a re-ship after a push; `trickster merge` of a docs-only PR that breaks a
  docs test (refused) and of a clean one (merged, an audit note for an untouched file).

## Status

Specced 26-11 from the agreed area spec of 24-11 (story #20 step 1) and the owner's decisions of 25-11 and 26-11
(steps 2-8): part 1 = the local merge gate (lanes and audit on every merge, docs-only included, no CI change), approvals
from chat, the approve bug and its cause, issue #61 (already fixed by PR #71), the 800-line doc limit. Owner's
answers 26-11: the unapproved list, the base's lanes and baselines on a head worktree with every lane when none is
selected, a block only when a changed file's finding count rises, the doc limit's places and exempt key. Main's
`doctor --audit` on 26-11 has 3 findings in two test files (`literal-delay`, `child-not-stopped`): under the new rule
they are notes for every PR that does not raise them. Spec review applied 26-11 (approve line, lane names, list
order, baselines, private ref, fake `gh`). Part 2 (auto-ship, merge safety, #78) is next. Built 26-11 (tests: the commit titled "Tests first: ship and merge part 1, merge gate, approvals, doc limit (#20)"); the gate lives in `scripts/ship/merge-gate.js`, the list in `scripts/lanes/unapproved.js`, the line limit in `scripts/audit/doc-lines.js`; `withBase` is in `scripts/lanes/base-worktree.js`. No migration step: the key is optional with a default.
