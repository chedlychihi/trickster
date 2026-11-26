<!-- template: spec -->
# Feature spec: ship and merge, part 1 (area #20)

Feature: ship and merge, the area spec (#20; #21 and #29 folded in), part 1: the merge gate's local docs lane and
  audit, lane approvals from chat, the approve bug, the re-ship of an open PR (issue #61)
Goal: nothing merges that turns the base branch red, and approving a lane takes one click in Claude Code. On 25-11 the
  owner hit each gap: a docs-only PR (CI skipped) merged and broke the docs and neutral tests and the spec template
  audit; a PR left literal sleeps the audit flags; `trickster approve` run from a worktree saved nothing and said
  nothing; ship told the owner to run `trickster approve`, which the installed (older) CLI did not have; a re-ship
  after a push tried `gh pr create` on the PR that already existed.
Who: the owner (approvals, merges); the main conversation (runs approve, runs merge); agents (ship, report lanes).
Flow:
  1. A branch adds or changes a lane (or the project's first ship meets an unapproved one) → `trickster ship` (and
     `trickster check`) computes its lanes first and, before syncing, running or pushing anything, stops with exit 5
     and the list of unapproved lanes, each with its command and the one line that approves it.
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
        zero lanes (the fallback lane covers a file no lane covers); a green certificate of that commit in this
        clone that holds the same lanes and commands is reused;
     b. `doctor --audit` on that commit, judged against the base branch's baselines: a finding in a file the PR
        changes blocks the merge; findings elsewhere are one note naming those files, never a block.
  7. Green → `gh pr merge … --match-head-commit <sha>` as today. Red → the merge stops naming the lane or finding.
Who can do what: only the owner approves (the Allow click); agents and Away never approve; only `trickster merge`
  merges (skill `ship-a-branch` never names `gh pr merge`); the PR's branch never chooses its own lanes, commands or
  baselines at merge.
Created / changed: a temp worktree per merge gate (`trickster-merge-<pid>-*` in the OS temp folder, removed after);
  the check record of the merge gate's lanes; nothing in the config or state format.
Ends / cleanup: the temp worktree is removed on green, red and error; one left by a dead merge is removed before the
  next merge adds its own (as the screenshot lane's Before worktree).
Settings: none new. The base branch's `lanes`, `fallbackLane`, `env.pass`, `runtime.scanRoots` and `.trickster-baselines/`.
Notifications: the audit note on merge; no CI change (docs-only PRs still skip CI; the local gate covers them).
Touches: `scripts/ship/merge.js` (the gate step), a new `scripts/ship/merge-gate.js` (worktree, lanes, audit),
  `scripts/lanes/base-worktree.js` (a worktree of any commit, not only origin/<base>), `scripts/lanes/check.js` and
  `scripts/ship/ship.js` (the early approvals stop), `scripts/lanes/approval.js` (the message names the running CLI),
  `scripts/lanes/approve-cli.js` (what it saved), `scripts/audit/run.js` (each finding carries its file; baselines
  read from a given folder), `scripts/audit/doc-sizes.js` (the line limit), `docs/specs/trickster.md` (split under
  the limit) and a new `docs/specs/importer-contract.md`; skills `ship-a-branch`,
  `setup`; agents `pr-shipper`, `builder`; `README.md`; `docs/specs/trickster.md` (Status).
Reuse: `makePlan` and `changedFiles` (`scripts/lanes/plan.js`); `isApproved` / `record`; `runCachedLane` and the
  lane certificate (`scripts/ship/status.js` `reusable`); `withBase`'s temp worktree, links and stale cleanup;
  `baseGate` (the base's config, fetched now); `audit()`; the `ask` rules of `scripts/install/plugin-settings.js`;
  the re-ship lookup of PR #71 (`find()` in `ship.js`).
Not included (part 2, next): auto-ship of approved builds and auto-merge (`autoMerge` per rigor); refusing a raw
  `gh pr merge` and the ruleset backing it; behind-main re-check; owner review of a big PR or one touching protected
  files; rounds moving every story on a branch; self-heal and two checks at once; #78. Also not here: a CI change.
Open questions: none (owner's answers 26-11).

## Spec values

- Unapproved lanes, ship and check: after reading the config (and before `syncBase`, the light check, the push or
  any gh call), the lanes of `makePlan(config, changedFiles, { light })`, plus every lane the branch adds or whose
  command or env.pass names differ from origin/<base>'s config, plus a custom `prGate.localCheck`, are
  checked with `isApproved`. Any unapproved → exit 5 (ship) / 1 (check), nothing run, this text on stderr:

  ```
  Unapproved lanes (the owner approves each in chat; Claude Code asks first):
  - <lane>: <command> [with env.pass A, B]
    <approve line>
  Approve them from the main conversation, then ship again. Agents never approve: report this list.
  ```

  A ship stopped here records a red run with reason `unapproved` (as today's red lanes) and pushes nothing.
- The approve line names the CLI that is running, so it always exists: `trickster approve <lane>` when the running
  `bin/trickster.js` is this project's pinned copy (`<state>/pkg/v<pin>/`, compared with `fs.realpathSync.native`);
  otherwise `node "<absolute path of the running bin/trickster.js>" approve <lane>` (setup's `ask` rule
  `node *trickster* approve*` covers it). The same rule applies to every message that names a trickster
  command (today: the unapproved-lane line in `approval.js`, ship's and merge's hints).
- `trickster approve <lane>` output, one line each, exit 0 only on the first:
  - saved: `Approved in this clone: lane <lane> runs <command>[ with env.pass A, B]; saved in <absolute approvals file>`
  - already: same line with `already approved;` in place of `saved in`, the file still named.
  - no config: `trickster approve: no trickster.config.json in <folder>: run /trickster:setup first`
  - no lane: `trickster approve: no lane <name> in <folder>'s trickster.config.json (lanes: a, b, c)`; a name with
    `/`, `,` or a space adds `: approve one lane per line`.
  - Away: today's text. Hidden characters: today's `refused command …` text.
  - not saved: the file read back after the write does not approve the command →
    `trickster approve: lane <lane> was not saved in <file> (<reason>)`, exit 1.
  The config read is the checkout's own (a worktree's branch config, so a lane the branch adds can be approved before
  its ship); the file is always the clone's trust folder, the same from every worktree.
- Merge gate order in `trickster merge <pr>`: Away refusal, PR open, valid head SHA, `baseGate`, status, required
  checks, template, tests-first, Look OK, then the local gate, then `gh pr merge` with `--match-head-commit`.
- Local gate steps: (1) `git fetch origin refs/pull/<n>/head`; the fetched SHA must equal `headRefOid`, else
  `PR #<n> head moved to <sha> during the merge; run trickster merge <n> again`; (2) a detached worktree of that SHA
  (`withBase` taking a commit, prefix `trickster-merge-`, `devEnv.linkDirs` linked); (3) changed files =
  `git diff --name-only --no-renames <merge-base(sha, origin/<base>)> <sha>`; (4) lanes = `makePlan(gate.config,
  files)` (no `light`: docs files select the lanes that cover them); none selected and no fallback → the gate runs
  every lane of the base config (never zero lanes); (5) each lane must be approved in this clone (as
  base config's command and env.pass), else the unapproved list above (exit 1, nothing run); (6) reuse: a green
  certificate of this SHA whose lanes and command hashes cover the plan → `Merge gate: reused green check of <sha>`;
  else each lane runs in the worktree (`runCachedLane`, the lane cache keyed as today) and the result certifies the
  SHA; (7) `audit(worktree, gate.config, { baselines: <origin/base's .trickster-baselines> })`.
- Audit rule: each finding is `{ file, text }`. Doc size, doc template and near-copy findings carry their file.
  A test-quality count is already keyed `<file>:<rule>`; its file is the part before the colon (e.g. on 26-11 main
  holds `literal-delay` and `child-not-stopped` findings in two test files: notes for any PR that does not change
  them). Blocks: a finding whose file
  is in the changed files. Note: every other finding, as one line. A finding with no file is a note.
- Doc line limit (#20 step 7; owner 26-11): `doctor --audit` finds every tracked `.md` file (`git ls-files '*.md'`)
  over 800 lines (`LINE_MAX`, a Windows line end counted as one): `<file>: <n> lines, over the 800-line limit: move
  a section to its own file and leave a one-line pointer`. No baseline, no slack: the limit is the same for every
  doc (the agents' existing "no file past 800 lines" made a check). Part 1 brings `docs/specs/trickster.md` (822
  lines on 26-11) under it: its `## Importer contract (phase 9)` section (about 63 lines) moves to
  `docs/specs/importer-contract.md` (unmarked: it has no spec template headings), replaced by one line pointing
  there; links to that section are updated.
- Merge gate messages (stdout for progress, an error for a stop; a stop leaves the PR open):
  - `Merge gate: PR #<n> at <sha7>: lanes <a, b> on <k> changed files`
  - lane red: `Merge gate red: lane <lane> failed on <sha7>; fix it on the branch and ship again` (the lane's output
    tail is printed above it, as `trickster check` does)
  - audit block: `Merge gate: doctor --audit finds problems in files this PR changes:` then `- <finding>` lines
  - audit note: `Audit note (files this PR does not change; not blocking): <file>, <file>`
  - green: `Merge gate green: <lanes>; audit clean in changed files`
- Failure modes: fetch of the PR ref fails → `could not fetch PR #<n>'s head from origin; the merge gate runs it
  locally` (stop); worktree add fails → stop naming git's line; worktree removal fails → a warning naming the folder,
  never a failure; a lane times out → red as in check; Ctrl+C / a killed merge → the next merge removes the stale
  worktree; two merges at once → each its own worktree, the lane cache and approvals under their existing locks.
- Abuse: the PR's branch cannot (a) change which lanes run or their commands (base config), (b) raise a ratchet
  (base baselines), (c) skip the gate by touching only docs (no docs-only skip at merge), (d) slip a new head past
  the gate (`refs/pull/<n>/head` equals `headRefOid`, and `--match-head-commit`). The lanes do run the PR's tests:
  that is the point; the commands are the base's approved ones.
- Issue #61 (re-ship): fixed by PR #71 (story #71): ship finds the open PR by `--head <branch>` and
  `headRefName === branch` (forks skipped), and a `pr create` that answers "already exists" re-finds it once. Part 1
  keeps those tests and adds the re-ship to its real run; no code change planned.
- Skills and agents: `ship-a-branch` gains the approvals step (exit 5: the main conversation runs each approve line;
  an agent reports it) and the merge gate; it never names `gh pr merge`. `pr-shipper` and `builder`: on exit 5,
  report the list, never approve. `setup` step 6 uses the same approve line.

## Test plan

Merge gate (`test/ship-merge.test.js`, a bare remote, fake `gh` answering `pr view`, statuses, `pr checks`, `pr
  merge`; a fake lane runner script; never the real codex):
  - a docs-only PR with a docs file that breaks the docs lane → merge refused naming the lane; `pr merge` never
    called; the same PR green → merged.
  - a docs-only PR whose lanes would be zero without the merge rule → the docs-covering lane runs (never zero lanes).
  - an audit finding in a changed file (a spec missing its template heading; a new literal sleep in a changed test)
    → refused, the finding listed; the same finding only in an untouched file → merged, the note names that file.
  - a green certificate of the head with the same lanes → reused, no lane run; a certificate with fewer lanes (ship's
    docs-only light plan) → the missing lane runs.
  - abuse: the PR changes the config to drop or weaken a lane → the base's lane and command run; the PR raises its
    audit baseline → the base's baseline judges it.
  - race: the fake `gh` reports a new head after the fetch → stop "head moved"; a push between gate and merge →
    `--match-head-commit` refuses (the fake `gh` checks it).
  - an unapproved base lane → refused with the approve line, nothing run.
  - cleanup: the temp worktree is gone after green, red and a thrown error; a stale `trickster-merge-<dead pid>-*`
    worktree is removed by the next merge; a failed removal is a warning.
Approvals (`test/ship-approvals.test.js`, fake `gh`):
  - a branch adding a lane → ship exits 5 before any push or gh call, the list names lane, command, env.pass and the
    approve line; `trickster check` exits 1 with the same list; after approving, ship runs and pushes.
  - a changed lane command or a new env.pass name → listed again.
  - the approve line: run from the pinned copy → `trickster approve <lane>`; run from another checkout's
    `bin/trickster.js` (a path with spaces and non-ASCII letters) → `node "<that path>" approve <lane>`; the named
    command exists (running it prints a saved line).
Approve (`test/journeys/approve.test.js`): saved line names lane, command, env.pass and the clone's approvals file;
  from a worktree on a branch that adds the lane → saved in the main clone's trust folder; again → `already approved`;
  `docs/codex` or two names → the one-lane-per-line error, nothing saved; a write that does not stick (a read-only
  approvals file) → `was not saved`, exit 1; Away → refused.
Re-ship (`test/ship-reship.test.js`, kept): stale head SHA reused; fork skipped; "already exists" race re-found.
Doc line limit (`test/phase4-tests-first.test.js`, beside the doc-size tests): a tracked `.md` of 801 lines (CRLF
  and LF) is a finding naming file and count; 800 lines is clean; an untracked or a non-`.md` file is not measured;
  this repository's own docs are all at most 800 lines (guards the split of `docs/specs/trickster.md`).
Rules (unit, `test/ship-merge.test.js`): findings carry files; block vs note split; the approve-line choice.
Test files: `test/ship-merge.test.js`, `test/ship-approvals.test.js`, `test/journeys/approve.test.js`,
  `test/ship-reship.test.js`
The real run: through Claude Code in this repository: a branch adding a lane, ship stops, the main conversation
  approves with one Allow click, ship again; a re-ship after a push; `trickster merge` of a docs-only PR that breaks a
  docs test (refused) and of a clean one (merged, an audit note for an untouched file).

## Status

Specced 26-11 from the agreed area spec of 24-11 (story #20 step 1) and the owner's decisions of 25-11 and 26-11
(steps 2-6 and 8): part 1 = the local merge gate (lanes and audit on every merge, docs-only included, no CI change;
an audit finding blocks only in changed files), approvals from chat, the approve bug and its cause, issue #61 (already
fixed by PR #71). Owner's answers 26-11: three drafted choices confirmed (the unapproved list, the approve line
naming the running CLI, the base's lanes and baselines on a head worktree with every lane when none is selected);
the 800-line doc limit brought into part 1 (`docs/specs/trickster.md` split under it). Main's `doctor --audit` on
26-11 has 3 findings in two test files (`literal-delay`, `child-not-stopped`): under the new rule they are notes for
every PR that does not change those files. Part 2 (auto-ship, merge safety, #78) is next. Not built; tests first.
