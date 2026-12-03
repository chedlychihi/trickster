<!-- template: spec -->
# Feature spec: workflow trust (story #443)

Owner 02-12 from the gap review (items 1, 3, 8, 9, 10); pulse joined 02-12; spec Q&A 03-12. Where the 02-12 pulse
entry and the 03-12 answers differ, the 03-12 answers win (stale at 15 min, no auto-stop).

Feature: workflow trust
Goal: what the workflow records (test counts, verdicts, routes, running work) comes from tools and hooks, never from an
agent's claim, and shared state survives two writers.
Who: every session and agent of a project using trickster, all day; the owner reads the results on the dashboard.
Flow:
  1. A builder stops with `fact: built …` → the hook looks up the recorded check at that commit; the fact carries its
     counts, or the line is refused as a finding.
  2. Any subagent writes a file in another worktree of the clone → refused, with its own worktree named.
  3. A reviewer stops without a valid verdict line → the stop is refused once with the reason; the story's rounds do
     not move.
  4. The owner opens the dashboard → the Running row lists agents, check lanes, merge gates and background waits, each
     with its age; one silent for over 15 min is marked stale.
Who can do what: hooks and tools write facts and records; agents only report; the owner stops stale work by hand
(skill `project-cleanup`).
Created / changed: `<state>/checks/<id>.json` for a merge gate (kind `merge`); `<state>/background.json`;
`docs/status/<id>.md` per story; README and `docs/parity.md` status blocks rewritten at release.
Ends / cleanup: check records and `background.json` rows age out by `state.retentionDays` (`lib/retention.js`
`EXPIRING`); `background.json` is cleared at session start; `docs/status/<id>.md` stays with the repo.
Settings: none new. Lane key `passCount` (optional regex, as `failCount`).
Notifications: one hook notice line when something is stale (value 7); refusals name their reason and fix.
Reuse: test counts: `ship/status.js` `greens` and the #445 per-tree record; lock: `lib/artifacts.js` `withLock`,
`lockHolder`; worktree guard: the `Write|Edit` matcher and `hooks/references-write.js` `referencePath` (realpath
compare); verdicts: `hooks/agent-gates.js` `verdictOf`, `story/route.js` `rounds`; risky by path: `story/route.js`
`routeOf`, `matches`; pulse: `story/checkpoint.js` `runningAgents`, `dashboard/run-rows.js` `isRunning`, `alive`,
`lib/heavy-slot.js` `waiting`, `lib/artifacts.js` `lockHolder`, `lockFolder`; new: `scripts/lib/pulse.js` (no reader
of all four sources exists: grep `agents-active|lane-|heavy` in `scripts/lib`).
Not included: auto-stop of stale work; counting GitHub Actions results; a new command.
Open questions: the five named under "Unclear" in Status.

## Spec values

1. **Test counts**: a count in a fact comes from the recorded check at that commit, never from the report.
   - `fact: built branch=<b> commit=<sha>`: recorded only when a green check of the same tree is recorded for `<sha>`
     (the #445 per-tree record: `checks.json` greens keyed by `laneKey`, `docs/specs/ci-route-reuse.md` value 10, on
     `feature/a-445-ci-core`, not on main yet). The fact's data gains `lanes: [{ name, failCount, passCount }]`
     copied from the check record `<state>/checks/<id>.json` of that sha.
   - `fact: tests-written … failing=<n>`: `<n>` must equal the sum of `failCount` of a recorded red check at that
     commit.
   - No matching record: the line is refused (a finding "no recorded check at <sha7>: run `trickster check --light`
     in the worktree"), no fact. Tiny-route cards keep today's rule (`testsProblem` returns null for them).
   - A lane's optional `passCount` regex (first group, digits) fills `passCount`; without it, `null`.
2. **State lock**: every write of `stories.json` and `facts.jsonl` goes through `withLock` (already true on main:
   `store.change`, `store.record`, the `migrate-*` steps). What changes:
   - the lock file holds `{ pid, at, what }` (`what`: the command, e.g. `story watch`); the timeout error reads
     `stories.json held by pid <n> (<what>) since <time>`;
   - `trickster update`'s state migrations wait the store's lock timeout (10 s) and, on a lock error, restore the
     backup: plugin and pinned copy stay on the same version, the error line names the holder (#429).
3. **Worktree write guard**: a `Write|Edit` PreToolUse hook refuses a subagent's (`agent_id` set) `file_path` inside
   any worktree of this clone (`git worktree list`, compared with `fs.realpathSync.native`) other than the one whose
   branch is the agent's story branch (`agents-active.json` entry by `agentId`, story `link.branch`). Paths outside
   every worktree pass. An agent with no story passes. Refusal: `<path> is in <worktree>; your worktree is <own>`
   (#327).
4. **Per-story status files**: a story's status lines live in `docs/status/<id>.md` (one file per story, written by
   its own PR). README's status block and `docs/parity.md`'s status column are assembled from them at release; no
   PR edits those blocks by hand. `checks/specs-done.js` `statusOf` reads `docs/status/<id>.md` first, the spec's
   `## Status` second (v1 specs unchanged).
5. **Strict verdicts** (#419, #428; #427 is already fixed on main: `out.risen` approves when security approves last):
   - A reviewer stop with a missing or invalid verdict line is refused once (SubagentStop `decision: block`, the
     reason from `verdictOf`); with `stop_hook_active` set it is not refused again (no loop).
   - The fail-closed CHANGES fact stays (never approves) but carries `why: "no valid verdict line"` and
     `route.js` `rounds` skips it: it fails the hook, not the story.
   - The round-cap step lists the latest CHANGES findings of every reviewer role, not only the current report's.
6. **Risky by path, approval by tree** (#418, #396):
   - Risky is decided by the branch's changed files (`git diff --name-only <merge-base>..HEAD`) as well as the card's
     Files: any file matching the risky list (`routeOf`'s list) makes the story risky at reviewer start, at ship and
     at merge. `scripts/hooks/**` and `hooks/**` are on it (they are today, via `LIGHT_EXCLUDED` and `**/hooks/**`).
   - A security APPROVED at sha A holds for head H when `tree(H)` equals the tree of `git merge-tree --write-tree
     <H's base parent> A` (H is A plus the base sync, nothing else). Any other change needs a new verdict.
7. **Pulse**: one reader, `scripts/lib/pulse.js` `pulse(root, { now })` → rows `{ kind, name, story, since, lastAt,
   stale, why }` from: `agents-active.json` (`doingAt`), check records (running lanes, train, merge gate), heavy-slot
   and lane-lock holders, `background.json`. Stale: no output for over 15 min, a dead parent, or a dead-pid lock.
   - Merge gate: `runGate` writes a check record (kind `merge`, its lanes) as `check` does.
   - Background waits: `agents-status` PostToolUse records a `run_in_background` Bash/PowerShell call in
     `<state>/background.json` (command clipped to 80 chars, since); cleared at session start.
   - Shown: the dashboard Running row (every kind, age, `stale` marked); lines in `trickster story orchestrate`
     (stale + its fix) and `/checkup` step 1. No auto-stop; the fix line names skill `project-cleanup`.
8. **Security lows from #408** (story branches):
   - `gh api` writes to `git/refs` (POST, PATCH, DELETE) on `story/**` are refused for the main conversation too
     (`story-refs.js` `ghRefWrite` today runs only for agents).
   - Bare `git push` and `git push origin HEAD` on a branch whose upstream is `story/**`: refused by the shell gate
     (the upstream resolved), not only by the pre-push hook.
   - `story-branch.js` `checkedBranch` also runs on a read of `link.storyBranch` (`branch-setting.js` `nameOf`), so
     a hand-edited value is refused; `repoOf` refuses a redacted origin URL (`***`) with a clear line.
   - `setup` and `doctor` print the GitHub ruleset hint for `story/**` (the real backstop); trickster does not set it.

## Touches

Grep 03-12 against origin/main (e5297be). Lane per file from `trickster.config.json`.

**Files and callers**
- Value 1: `hooks/agents-status.js` `stop` (line 200: `invalid` for `tests-written`; `built` goes through `fact`),
  `hooks/agents-status-lib.js` `testsProblem`; `story/fact-lines.js` (`built`, `tests-written` keys);
  `lanes/check.js` `runCheck` (`run.end` keeps the lane result), `lanes/runner.js` (`failCount`, line 42),
  `lanes/check-record.js` `checkRecord`; `ship/status.js` `greens`, `save`; `checks/tool-facts.js` (Light `built`
  by check, line 27); `codex/collect.js` (`built` at line 152: same rule). Lanes: unit, story, lib, ship, codex.
- Value 2: `lib/artifacts.js` `withLock`, `lockHolder`; `story/store.js` `change` (line 110 maps the error to 423);
  `install/update.js` `update` (lines 195-200 read `is locked by pid`), `updateNow`; `lib/migrations.js` state steps.
  Readers of the old error text: `update.js` line 196, `store.js` line 110. Lanes: lib, story, install.
- Value 3: `hooks/hooks.json` `PreToolUse` `Write|Edit` (today `references-write` only); new check beside
  `hooks/references-write.js` `referencePath`; `story/cloud.js` writes `agents-active.json` cloud rows (no
  `agentId` path: passes). Lane: unit.
- Value 4: `checks/specs-done.js` `statusOf`, `inspectSpecs`; `ship/dev-release.js` `bump` (the release commit);
  `lib/config-planner.js` `sharedFiles` (README, CHANGELOG); `story/cloud.js` `statusOnly`; `CLAUDE.md` ("The spec's
  `## Status` changes in the same PR"). Lanes: unit, ship, lib, story, docs.
- Value 5: `hooks/agent-gates.js` `verdictOf`, `judge` (line 144 sets `findings`; line 167 passes `findings` to
  `RC.ask` only when this report counts); `hooks/agents-status.js` `stop`; `story/route.js` `rounds`, `due`;
  `story/round-cap.js` `ask`. Lane: story.
- Value 6: `story/route.js` `routeOf`, `chooseRoute`; `story/cards.js` `LIGHT_EXCLUDED`; `lib/config-router.js`
  `DEFAULTS.riskyPaths`; `hooks/review-gate.js` `atStart`; `ship/merge.js` `ready` (line 80: `verdictAt(…,
  pr.headRefOid)`); `hooks/agent-gates.js` `judge` (`risky`, `both`). Lanes: story, ship, lib.
- Value 7: new `lib/pulse.js`; `ship/merge-gate.js` `runGate`; `hooks/agents-status.js` `tool`;
  `hooks/welcome.js` (clear `background.json`); `dashboard/run-rows.js` `runningBlock`, `agentRows`;
  `dashboard/running.js` `agentsOf`; `dashboard/data.js` (reads `checks/`, `agents-active.json`);
  `story/orchestrate.js` `main`, `leftOut`; `skills/checkup/SKILL.md` step 1; `lib/heavy-slot.js` `waiting`;
  `lib/artifacts.js` `lockFolder`, `reapLaneLocks`; `lib/retention.js` `EXPIRING`. Lanes: lib, dashboard, ship,
  story, unit, docs.
- Value 8: `hooks/story-refs.js` `ghRefWrite`, `storyPush`; `hooks/git-flags.js` (lines 105, 160-163: `agent &&`);
  `ship/story-branch.js` `checkedBranch`, `open`; `story/branch-setting.js` `nameOf`; `ship/context.js` `repoOf`;
  `git-guard.js` `refusal` (pre-push stays). Lanes: unit, ship, story.

**Old tests**
- Break: `journeys/guardrails-counting.test.js` and `guardrails-rounds.test.js` (a no-verdict stop counts a round,
  value 5); `fact: built` with no check record (value 1): `journeys/story-facts-by-tool.test.js`,
  `journeys/derived-caps.test.js`, `journeys/small-route.test.js`, `story-fact-lines.test.js`,
  `helpers/review-gate.js`; `journeys/risky-approval.test.js` (approval on the exact head, value 6);
  `journeys/update.test.js` (the lock error text, value 2); `git/refs` writes (value 8):
  `journeys/story-branches.test.js`, `story-branch-gates.test.js`, `setup-install-part3.test.js`.
- Read the changed form, survive if kept: `journeys/review-gate.test.js`, `work-router.test.js` (`routeOf`),
  `phase3-stories.test.js` and `journeys/state.test.js` (store lock), `story-branch-gates.test.js`,
  `phase5c-checks.test.js` (specs-done, `riskyPaths`), `board3-dead-pid.test.js` (Running row).
**Lanes**: unit, story, lib, ship, install, dashboard, codex, docs.
**Build items**: 9 (values 1-8, value 6 counts 2).
**In flight**: #445 (`feature/a-445-ci-core`: `ship/status.js`, `lanes/check.js`, `ship/merge-gate.js`) lands
first: value 1 needs its record. #448 (`feature/a-448-one-away-mode`: `hooks.json`, `fact-guard.js`, `merge.js`)
lands before part (b). #444 (`rules/feature-spec.md`, the v2 template) is independent.

## Alternatives and non-goals

- Test counts: the stop hook runs the affected lanes itself (02-12 wording) vs reading the recorded check (03-12):
  the record won; a hook that runs lanes blocks the stop for minutes.
- Pulse: a new `trickster pulse` command vs the existing places: existing places won (no new command).
- Status: one shared Status block vs a file per story: per story won (no merge conflicts in README or parity).
- Not included: auto-stop; Bash-level file writes into another worktree (value 3 covers Write and Edit only); a
  GitHub ruleset set by trickster.

## Rollout

- Pin window: an older pinned copy ignores `passCount`, `background.json`, `docs/status/` and the `what` lock field;
  it reads a lock with an extra field as before (`lockHolder` reads `pid`, `at`).
- Migration: none for state. A `REPAIRS` step is not needed: no allowed config becomes refused.
- Undo: each part reverts alone; `docs/status/*.md` stay readable as plain files.

## Contract

- Kept: `fact: built branch= commit=` and `fact: tests-written … failing=` line forms; `verdict:` line form.
- Changed: `built` is refused without a recorded check (value 1); a no-verdict stop is blocked once and counts no round
  (value 5); the lock error text (value 2; readers in Touches); risky route from the diff (value 6).
- Added: lane key `passCount`; check record kind `merge`; `<state>/background.json`; `docs/status/<id>.md`; the pulse
  lines in `story orchestrate`, `/checkup` and the Running row; the worktree refusal line.
- Removed: none.

## Test plan

Journey test counts (`test/journeys/story-facts-by-check.test.js`, story lane):
  1. Builder stops with `fact: built` at a sha with a green record → fact with `lanes` counts.
  2. Refused: no record at the sha → finding "no recorded check at <sha7>", no fact; `failing=3` vs a record of 2 →
     refused.
Journey state lock (`test/journeys/state.test.js`, lib lane):
  1. A held lock times out with `held by pid <n> (<what>) since <time>`.
  2. Race: update while the lock is held → backup restored, plugin and pinned copy same version
     (`test/journeys/update.test.js`, install lane).
Journey worktree guard (`test/phase1-hooks.test.js`, unit lane):
  1. Subagent Write in its own worktree and in the scratchpad → allowed; in the main checkout or another worktree
     (8.3 short path, other case) → refused with both paths; main conversation → allowed.
Journey strict verdicts (`test/journeys/guardrails-counting.test.js`, story lane):
  1. Reviewer stop without a verdict → blocked once; again with `stop_hook_active` → CHANGES fact, rounds unchanged.
  2. Round cap after card APPROVED and security CHANGES → the step lists security's findings.
Journey risky by path (`test/work-router.test.js`, story lane; `test/journeys/risky-approval.test.js`, ship lane):
  1. Card Files say docs only, diff touches `scripts/hooks/x.js` → risky at reviewer start and merge.
  2. Security APPROVED at A, head = A merged with the new base → merge allowed; head with one more change → refused.
Journey pulse (`test/session-checkpoint-lib.test.js`, lib lane; `test/board3-dead-pid.test.js`, unit lane):
  1. Agent silent 16 min, merge gate record, dead-pid lane lock, background row → four rows, three stale.
  2. Running row shows each with age; `story orchestrate` prints the stale line and the `project-cleanup` fix.
Journey security lows (`test/journeys/guardrails-threats.test.js`, story lane; `test/story-branch-gates.test.js`,
ship lane): main-conversation `gh api -X POST repos/o/r/git/refs` for `story/x` refused; bare `git push` with a
`story/**` upstream refused; hand-edited `link.storyBranch` `main` refused; `https://***@github.com/o/r` refused.
Status files (`test/phase5c-checks.test.js`, unit lane): `statusOf` reads `docs/status/<id>.md` first; the release
assembles README and parity blocks from two files.
Rules (unit tests): `pulse` staleness edges (15 min exactly, future `doingAt`); merge-tree tree key; `passCount` parse.
Test files: `test/journeys/story-facts-by-check.test.js`, `test/journeys/state.test.js`, `test/journeys/update.test.js`,
`test/phase1-hooks.test.js`, `test/journeys/guardrails-counting.test.js`, `test/work-router.test.js`,
`test/journeys/risky-approval.test.js`, `test/session-checkpoint-lib.test.js`, `test/board3-dead-pid.test.js`,
`test/journeys/guardrails-threats.test.js`, `test/story-branch-gates.test.js`, `test/phase5c-checks.test.js`

## Build parts

In order; each ships alone. Parts (a), (b) and (f) touch hooks: risky route, security spec pass first.

- (a) Risky by path and strict verdicts: values 6, 5 (later parts' hook changes then route risky by their diff).
- (b) State lock and worktree guard: values 2, 3 (after #448).
- (c) Pulse: value 7.
- (d) Security lows: value 8.
- (e) Per-story status files: value 4.
- (f) Test counts: value 1 (after #445 merges).

## Known limits

- Value 3 sees Write and Edit only; a shell write (`>`, `Set-Content`) into another worktree is not refused.
- Background waits have no end event: a row stays until session start or retention.
- Value 6's tree key holds only for a pure base merge; a rebase needs a new verdict.

## Status

Spec drafted 03-12 from the owner's decisions; not yet reviewed. Unclear, for the owner:
- Value 5: #438 made a no-verdict stop a CHANGES fact that "counts as a round" (`agent-gates.js` line 3); the 02-12
  decision says it "fails the hook, not the story". The spec drops it from the rounds; confirm.
- Value 4: "assembled at release": on the dev channel every merge makes a Version commit (`dev-release.js` `bump`);
  is that the release, or only a stable tag? `CHANGELOG.md` is not named in the decision.
- Value 7: 02-12 said stale at 30 min and also named session-end, the planner and a hook notice; 03-12 says 15 min
  and the dashboard, orchestrate and /checkup. The spec follows 03-12 and keeps the one-line hook notice.
- Value 8: the line numbers in step 2 (`story-branch.js:251,256`) are #408's branch; on main the file is 76 lines
  (`checkedBranch` at line 11).
- Value 1: today's check record has `failCount` per lane but no pass count; `passCount` is this spec's addition.
