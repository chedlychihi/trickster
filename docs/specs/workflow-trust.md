<!-- template: spec -->
# Feature spec: workflow trust (story #443)

Owner 02-12 (gap review items 1, 3, 8, 9, 10; pulse); spec Q&A and decisions 03-12; review round 1 (spec review
M1-M6/H1-H9, security pass S1-S26) settled 03-12 with the recommended fixes.

Feature: workflow trust
Goal: what the workflow records (counts, verdicts, routes, running work, causes of a red) comes from tools and hooks,
never from an agent's claim, and shared state survives two writers.
Who: every session and agent of a project using trickster, all day; the owner reads it on the dashboard.
Flow: a builder's `built` carries the trusted run's counts or blocks once; a subagent's write into another worktree
or the state folder is refused; a no-verdict reviewer stop blocks once; a red names its saved cause; the Running row
lists all running work with its age.
Who can do what: hooks and tools write facts and records; agents only report; the owner stops stale work by hand.
Created / changed: `<trust>/causes/<id>.json` + `.log` (value 9); `checks.json` `runs` (value 1); check record kind
`merge`; `<state>/background.json`, `<state>/pulse-seen.json`; `docs/status/<id>.md`.
Ends / cleanup: causes and `runs` pruned by their writer past `state.retentionDays`; `background.json` and
`pulse-seen.json` cleared at a SessionStart with `source: "startup"`; pulse drops rows past `retentionDays` on read.
Settings: lane key `passCount` (optional regex, as `failCount`); no other.
Notifications: the stale notice (value 7); every refusal names its reason, fix and cause record (value 9).
Reuse: counts `ship/status.js` `save`, `greenLanes`; lock `lib/artifacts.js` `withLock`, `removeLock`; guard
`hooks/references-write.js` `realFuture`; verdicts `hooks/agent-gates.js` `verdictOf`, `story/route.js` `rounds`;
risk `story/route.js` `routeOf`, `lightFile`, `matches`; causes `lib/failing-tests.js` `failing`; pulse
`dashboard/run-rows.js` `isRunning`, `alive`, `lib/heavy-slot.js` `waiting`, `lib/artifacts.js` `lockHolder`.
New: `lib/pulse.js`, `lib/causes.js` (grep `agents-active|lane-|heavy` and `cause` in `scripts/lib`: none).
Not included: auto-stop; GitHub Actions results; a new command; release automation.
Open questions: none.

## Spec values

1. **Test counts** (owner: `passCount` accepted).
   - Trusted source: `Status.save` (green) and a red save at a check's end store, in the trust folder's
     `checks.json` `runs[<full sha>]`, the newest finished run of the full plan: `{ kind (check|ship), clean: true,
     tree, ran: [names], lanes: [{ name, status, failCount, passCount }], at }` (<= 12 lanes, names <= 40 chars).
     Never a `--lane`/`--all` pick, a dirty tree, a stopped run or kind `merge`. A reused lane copies the counts of
     its source run, marked `reused: <sha>`. `<state>/checks/<id>.json` stays display only.
   - Lookup (one function for the `built` line, the `DONE` fallback (`agents-status.js` line 204),
     `checks/tool-facts.js` `recordBuilt` and `codex/collect.js`): resolve `commit` with `git rev-parse --verify
     --end-of-options <c>^{commit}` (argv; ambiguous refused); it must equal the head of `branch`, `branch` must be
     the story's `link.branch`, and `runs` must hold that full sha. `built` needs every lane green; the fact stores
     the full sha and sets `lanes` last (after `...one.data` and `...handoffOf`; `handoff.tests` kept as `claimed`).
   - `tests-written`: `failing` matches `^(0|[1-9]\d{0,5})$` and must be > 0; the stored `failing` is the sum of the
     red run's `failCount`, never the builder's number.
   - No trusted run: the builder's stop is blocked once (value 5's mechanism) with "no recorded check at <sha7>: run
     `trickster check --light`"; on the second stop a finding, no fact. Tiny route: `built` records without `lanes`.
   - `passCount`: added to the `LANE` schema (`lib/config.js`); `runner.js` takes the last line-anchored match of
     `failCount`/`passCount` in the output tail, ANSI stripped.
2. **State lock** (owner: accepted). The writers already lock and update already restores its backup on any error
   (`update.js` lines 172-185); this value changes:
   - lock file `{ pid, at, what }`, `what` a closed label (CLI subcommand words or hook name, <= 40 chars, never an
     argument). Error `<file> is locked by pid <n> (<what>, since <at>, <lock>)` with `code: "ELOCKED"` and
     `holder`; `store.js` `change`, `update.js` `update` and `latest.js` read the code, not the text. On read: `pid`
     a positive integer, `at` an ISO time, `what` stripped of control characters; else `unknown`.
   - stale removal is compare-and-delete (`removeLock(file, expected)`): two takers never both run `fn`.
   - update's restore goes per file, only files it changed, under that file's lock, temp + rename, and only when the
     file still equals what the migration wrote (else left and named); the pinned-copy swap is the last step (#429).
3. **Write guard**: hook `worktree-guard`, a second entry of the PreToolUse matcher, now
   `Write|Edit|MultiEdit|NotebookEdit` (`file_path ?? notebook_path`; no path = refused for a subagent).
   - Own worktree: the one on the story branch (`agents-active.json` by `agentId`, else the agent's facts); none:
     the one holding `input.cwd`, unless that is the main checkout; none: only paths outside every worktree pass.
   - A subagent's path in another worktree or the main checkout is refused: `<path> is in <worktree>; your worktree is
     <own>`. Worktrees are read with `fs` from `<common dir>/worktrees/*/gitdir` (no child process); the deepest root
     containing the path wins, compared by `path.relative`; any read error = refused for a story agent.
   - Paths: relative ones against `input.cwd`; `realFuture`; a `..` segment, `\\?\`, a UNC or admin share, a trailing
     dot or space, a `:` stream or a dangling link = refused; win32 compare lowercased after `realpathSync.native`.
   - Any subagent (story or none) is refused writes to the state and trust folders (`stories.json`, `facts.jsonl`,
     `agents-active.json`, `checks/`, `checks.json`, `background.json`, `causes/`, `runs.jsonl`); `fact-guard.js`'s
     shell word list gains `checks/`, `background.json`, `causes/` (#327).
4. **Per-story status files** (owner: no release automation). `docs/status/<id>.md`: line 1 `<word>: <one line>`
   (word: done, partial, open), line 2 `Parity: <row names>` or none. `trickster doctor --status` rewrites README's
   `<!-- status -->`…`<!-- /status -->` block and the first word of each named `docs/parity.md` row plus its count
   line. The friends-release checklist (#451) runs it; `doctor --audit` flags a README block out of date with the
   files. `statusOf` reads `docs/status/<id>.md` first, the spec's `## Status` second. `CHANGELOG.md` untouched.
5. **Strict verdicts** (owner: a no-verdict CHANGES counts no round; #427 already fixed by `out.risen`).
   - Order in `agents-status.js` `stop`: parse the report and run `verdictOf` read-only first; invalid and no
     `stop_hook_active` in the input → print `{"decision":"block","reason":…}` (fixed text + sha7, no report
     text), exit 0, before the entry removal, the run row and any fact. Only reviewer roles with a resolved story.
   - Second stop: today's path; the fail-closed CHANGES fact keeps `by: "hook"` and `why: "no valid verdict line"`;
     `rounds` skips exactly those. Two in a row since the last valid verdict → one owner question "reviewer cannot
     report", no round. The `agent-gates.js` header (lines 3-4) changes with it.
   - Verdict facts store `texts` (<= 8 findings, <= 200 chars, control and ANSI stripped as `merge.js` `plain`); the
     round-cap step lists the latest CHANGES `texts` of each reviewer role at that sha.
6. **Risky by path, approval by tree** (#418, #396; owner: computed, never stored).
   - `riskyAt(story, head)` = the stored route is risky, OR a file of `git diff --name-only -z --no-renames
     --end-of-options <merge-base> <head>` (base `refs/remotes/origin/<base>` of the base's config, after a fetch)
     matches the risky list through `lightFile`; tests and docs count. Any git failure, missing base or object =
     risky with the reason. Used in `review-gate.js` `atStart`, `agent-gates.js` `judge` (at the verdict's sha),
     `merge.js` `ready` (at `pr.headRefOid`) and ship. Never stored; an owner's route pick only raises it; it needs
     no `## First real run`.
   - A security APPROVED at A holds for head H only when: H has two parents, one is A, the other P passes
     `merge-base --is-ancestor P refs/remotes/origin/<base>`; `git merge-tree --write-tree --no-messages P A` exits 0
     and its tree equals `H^{tree}`; no later CHANGES/BLOCKED of that role at A or H; every sha `^[0-9a-f]{40}$`.
     Exit 1, 129 or a timeout = exact sha only. The card-reviewer and the green at H are still needed; merge stays
     pinned with `--match-head-commit`.
7. **Pulse** (owner 03-12: 15 min; Running row, orchestrate, /checkup, one notice; no session-end, no planner).
   - `async pulse(root, { now })` (`lib/pulse.js`) → rows `{ kind, name, story, since, lastAt, stale, why }` from
     `agents-active.json`, check records (check, ship, train, merge gate), heavy-slot (`waiting`) and lane-lock
     holders of this clone's key (read only, never `reapLaneLocks`), `background.json`, and cause records (value 9).
   - `lastAt`: agents `doingAt`; check records the file mtime; locks `startedAt`. Stale: a record or lock with a dead
     pid; an agent with `doingAt` > 15 min old that owns no live row of its story or branch; a background row with a
     pid that is dead or > 15 min old. A background row without a pid is never stale.
   - `merge-gate.js` `runGate` writes a check record (kind `merge`). `agents-status.js` records a
     `run_in_background` Bash/PowerShell call before its main-conversation early return (line 220): command clipped
     to 80 chars, `since`, `pid` when the tool response gives one.
   - Shown: the dashboard Running row (awaits `pulse`); one `Stale:` line each in `story orchestrate` and `/checkup`
     step 1, with the `project-cleanup` fix. Notice: `welcome.js` and `story orchestrate`, once per row per session
     (`pulse-seen.json`); never from PostToolUse.
8. **#408 security lows**.
   - The main conversation runs the whole `ghRefWrite` (`story-refs.js`) scoped to `story/**`: REST refs, merges,
     contents, GraphQL mutations, `gh pr update-branch`, `gh pr close --delete-branch`, `gh repo sync`, aliases.
     An unreadable ref (dynamic, `--input`, undecodable) is refused; other refs and tags stay allowed.
   - A push whose destination is not named: the shell gate reads `HEAD`, `branch.<b>.*`, `remote.<r>.push` and
     `push.default` from files (no child process; `include` present = unresolved) and computes `@{push}`.
     Unresolved, or a `story/**` target, is refused: "name the destination: `git push origin HEAD:<branch>`". The
     pre-push hook stays the backstop.
   - `checkedBranch` (`story-branch.js` line 11) or a pure check guards each read of `link.storyBranch`.
   - `setup` and `doctor` print once, when story branches are on: "protect story/** with a GitHub ruleset".
9. **Saved causes** (owner 03-12, every part). check, ship, merge, merge --train, update, codex run/collect, every
   refusing hook and every agent stop save the cause of a refusal or red as one record kind, `<trust>/causes/<id>.json`:
   `{ at, command, story, pr, head, reason, failing: [test names], output: "<id>.log" }` (`failing` from
   `failing-tests.js`; the full output beside it). The last output line is `cause: <reason> (<record path>)`, so a
   truncated read still shows it. Nothing is re-run to explain a red. #445 value 14 (merge) writes this record;
   pulse reads it. Rule rows go in `rules/no-shortcuts.md`: "I'll re-run it to see why it failed" (read the saved
   record; a cause not saved is a product bug) and "A quick patch for tonight" (fix the root in the product, on the
   owning story); the same line goes in `CLAUDE.md` under Corrections.

## Touches

Grep 03-12 against origin/main e5297be.

**Files and callers**
- V1: `hooks/agents-status.js` `stop` (lines 200, 204), `agents-status-lib.js` `testsProblem`; `story/fact-lines.js`;
  `ship/status.js` `save`, `greens`; `lanes/check.js` `runCheck`; `lanes/runner.js` (line 42); `lib/config.js`
  `LANE`; `checks/tool-facts.js`; `codex/collect.js` (line 152); `docs/specs/trickster.md` config section.
- V2: `lib/artifacts.js` `withLock`, `lockHolder`, `removeLock`; `story/store.js` `change` (line 110);
  `install/update.js` `update`, `updateNow` (lines 172-200); `install/latest.js` (line 27); `lib/migrations.js`.
- V3: `hooks/hooks.json` (`Write|Edit`, line 27); new `hooks/worktree-guard.js` beside `references-write.js`;
  `hooks/fact-guard.js` (word list, line 52).
- V4: `checks/specs-done.js` `statusOf`, `inspectSpecs`; `checks/doctor.js`; `bin/trickster.js` (doctor flags);
  `README.md`; `docs/parity.md`; `CLAUDE.md` (the "## Status in the same PR" rule).
- V5: `hooks/agents-status.js` `stop`; `hooks/agent-gates.js` header (lines 3-4), `verdictOf`, `judge` (lines 144,
  167); `story/route.js` `rounds`, `due`; `story/round-cap.js` `ask`.
- V6: `story/route.js` `routeOf`, `chooseRoute`, `lightFile`; `story/cards.js` `LIGHT_EXCLUDED`;
  `lib/config-router.js` `DEFAULTS`; `hooks/review-gate.js` `atStart`, `holdsApproval`; `ship/merge.js` `ready`
  (line 80), `mergePr`; `hooks/agent-gates.js` `judge` (`risky`, `both`); `ship/ship.js`.
- V7: new `lib/pulse.js`; `ship/merge-gate.js` `runGate`; `hooks/agents-status.js` `main` (line 220), `tool`;
  `hooks/welcome.js`; `dashboard/run-rows.js` `runningBlock`, `agentRows`; `dashboard/data.js`;
  `story/orchestrate.js` `main`; `skills/checkup/SKILL.md` step 1; `lib/heavy-slot.js` `waiting`.
- V8: `hooks/story-refs.js` `apiWrite`, `ghRefWrite`, `storyPush`; `hooks/git-flags.js` (lines 105, 160-163);
  `hooks/shell-gates.js`; `ship/story-branch.js` `checkedBranch`, `open`; `story/branch-setting.js` `nameOf`;
  `install/setup.js`, `checks/doctor.js` (hint).
- V9: new `lib/causes.js`; `lanes/check.js`, `ship/ship.js`, `ship/merge.js`, `ship/train.js`, `install/update.js`,
  `codex/jobs.js`, `codex/collect.js`; refusing hooks (`shell-gates.js`, `fact-guard.js`, `agents-status.js`,
  `references-write.js`, `worktree-guard.js`); `rules/no-shortcuts.md` (table rows); `CLAUDE.md` (Corrections).

**Old tests**
- Break: `journeys/guardrails-counting.test.js`, `guardrails-rounds.test.js` (no-verdict round); `fact: built` with
  no trusted run: `journeys/story-facts-by-tool.test.js`, `derived-caps.test.js`, `small-route.test.js`,
  `story-fact-lines.test.js`, `helpers/review-gate.js`; `journeys/risky-approval.test.js` (exact head);
  `journeys/update.test.js` (lock text); `git/refs` writes: `journeys/story-branches.test.js`,
  `story-branch-gates.test.js`, `setup-install-part3.test.js`.
- Survive (read the changed form): `journeys/story-set-parent.test.js` line 132 (the message keeps `is locked by pid
  <n> (… stories.json.lock)`), `journeys/review-gate.test.js`, `work-router.test.js`, `phase3-stories.test.js`,
  `journeys/state.test.js`, `phase5c-checks.test.js`, `board3-dead-pid.test.js`.
**Lanes**: unit, story, lib, ship, install, dashboard, codex, docs.
**Build items**: 11 (values 1-9; 6 and 8 count 2 each).
**In flight**: #445 (`ship/status.js`, `lanes/check.js`, `ship/merge-gate.js`; its value 14 uses value 9) lands
after part (a) and before parts (d) and (g); #448 (`hooks.json`, `fact-guard.js`, `merge.js`) lands before part (b);
#451 (friends-release checklist) runs `doctor --status`.

## Alternatives and non-goals

Won: the trusted run over a hook that runs lanes (no minutes-long stop); existing places over a pulse command; a
file per story over one shared block; risk computed at each gate over stored (a stored route goes stale, S8). Not
included: auto-stop; shell writes into another worktree; a ruleset set by trickster; release automation.

## Rollout

- Pin window: `passCount` is refused by an older copy's schema (`lib/config.js`): a project adds it only after
  `trickster update`; adding it changes `laneKey` (#445), so the lane reruns once. An old `{pid, at}` lock reads
  fine. An older copy has no `worktree-guard` hook (exit 1 = pass): no guard in the pin window.
- Migration: none; `checks.json` without `runs` = no trusted run (a check before the update must be run again).
- Undo: each part reverts alone; `docs/status/*.md` and cause records stay readable files.

## Contract

- Kept: the `fact:` and `verdict:` line forms; `is locked by pid <n> (` prefix.
- Changed: `built`/`tests-written` need a trusted run, block once; a no-verdict stop blocks once, counts no round;
  risk from the diff; the main conversation's ref writes and bare pushes to `story/**`; the lock error gains `code`.
- Added: lane key `passCount`; `checks.json` `runs`; verdict `texts`; check record kind `merge`; `background.json`,
  `pulse-seen.json`, `causes/`; `docs/status/<id>.md`; `doctor --status`; the `cause:` last line; the `Stale:` lines;
  hook `worktree-guard`.

## Test plan

Journey counts (`test/journeys/story-facts-by-check.test.js`, story): `built` with a trusted green → `lanes` counts;
`DONE` with no line and no run → blocked once, then a finding; a 7-hex prefix of another commit, main's sha under the
story branch, another story's branch, an ambiguous prefix, a moved head, green then red at one sha, a `merge` record,
a `--light` pick, a forged `<state>/checks/x.json` → refused; `failing=00002` or 21 digits refused; a stored `failing`
from the record; `lanes=` in the line and a handoff `tests` do not change `lanes`; tiny `built` without lanes.
Journey lock (`test/journeys/state.test.js`, lib): held lock → `ELOCKED` with label; `what` with `\n\x1b[31m` printed
clean; `story log --text secret` lock lacks `secret`; two takers on a dead-pid lock never both inside `fn`; N children
on one counter (stopped by the test). Update (`test/journeys/update.test.js`, install): a fact appended mid-update
survives the restore; a throwing rename leaves files whole; plugin and pin same version.
Journey guard (`test/phase1-hooks.test.js`, unit; temp folders with spaces and non-ASCII): own worktree and scratchpad
allowed; main checkout, a sibling `w443` vs `w4430`, a nested own worktree under main, a junction to another worktree,
`..`, 8.3 and upper case, `\\?\`, a stream `:`, a relative path, each tool name, a resumed agent's first call, a
state/trust file with no story → refused; main conversation allowed; fact-guard refuses Bash `> .trickster/checks/x`.
Journey verdicts (`test/journeys/guardrails-counting.test.js`, story): no line → `decision: block`, no
`agent-stopped` fact, entry still listed; with `stop_hook_active` → CHANGES fact, rounds unchanged; two in a row →
one owner question; the round cap lists security's `texts` after a card APPROVED; `\x1b[2J` stored clean.
Journey risk (`test/work-router.test.js`, story; `test/journeys/risky-approval.test.js`, ship; throwaway repos with
`HOME`/`GIT_CONFIG_GLOBAL` in temp): rename out of `scripts/hooks/`, `scripts/hooks/é x.js`, a deleted hook file,
`Scripts/Hooks/x.js`, missing base, no `git` → risky; docs-only → not; a hook pushed after a docs-only start → no
approved fact at the new head; stored normal + hook in the PR → merge refused. Tree key: pure sync → allowed; parent
not on base, octopus, evil merge, conflict tree, sync + one commit, CHANGES at H, fake git exit 129 → refused.
Journey pulse (`test/pulse.test.js`, new, added to the lib lane): an agent silent 16 min with no live row, a live
ship record of its story, a merge record, a dead-pid lane lock (`TRICKSTER_LOCKS_DIR` temp), a pid-less background
row → stale only where value 7 says; 15 min exactly not stale; the notice once per row per session. Running row
(`test/board3-dead-pid.test.js`, unit); merge record (`test/ship-merge.test.js`, ship); background write and startup
clear (`test/phase1-hooks.test.js`).
Journey security lows (`test/journeys/guardrails-threats.test.js`, story; fake `gh`): every S22 form for the main
conversation refused, a non-story PATCH and a tag POST allowed, `heads%2Fstory%2Fx` and `Story/x` refused; push
matrix (`git push`, `origin`, `-u origin HEAD`, `@`, `--all`, `--mirror`, `--delete`, `:story/x`, globs, `+HEAD:`,
wrappers, aliases, `GIT_CONFIG_PARAMETERS`, git off PATH) refused for a `story/**` target or unresolved.
`test/story-branch-gates.test.js` (ship): hand-edited `link.storyBranch` `main` refused.
Status (`test/phase5c-checks.test.js`, unit): `statusOf` reads the file first; `doctor --status` rewrites the block
and two parity rows; `--audit` flags a stale block.
Causes (`test/cause-records.test.js`, new, added to the lib lane): a red check, a refused merge and a refusing hook
each save one record with the failing names and the output file; the last line is `cause: … (<path>)`; a cause
record past `retentionDays` is pruned.
Test files: the 14 named above, each in backticks; two are new (`test/pulse.test.js`, `test/cause-records.test.js`).

## Build parts

In order, each ships alone: (a) saved causes, value 9 (the others write refusals through it); (b) values 6, 5 (after
#448); (c) values 2, 3 (after #448); (d) pulse, value 7 (after #445); (e) status files, value 4; (f) security lows,
value 8; (g) test counts, value 1 (after #445). Risky route (hooks; security spec pass done 03-12): (a), (b), (c),
(f), (g).

## Known limits

- Value 3 stops a confused agent, not a malicious one: Bash writes, a forged own entry, a link swapped after the
  check; a hook timeout passes with a notice; the pin window has no guard.
- A count is what the lane printed, not independent of the code under test; the trust rests on the trust folder.
- Value 6's tree key holds for one base sync; a second sync, a rebase or git < 2.38 needs a new verdict; base and
  branch are not reviewed together. The tiny route still reads the card's words (a diff over `tinyMaxLines` should
  mean normal: story list).
- A forged lock with a live pid blocks writes for 10 s; a reused pid keeps a dead holder until the timeout. Lock
  tests set `TRICKSTER_LOCKS_DIR`; git tests use throwaway repos and a fake `gh`.
- Background rows have no end event; `background.json` stores 80 characters of a command (env words, headers and
  `user:pass@` should be stripped; the dashboard escapes it); `agents-active.json` `doing` has the same exposure.
- `nameOf` validates in pure JS (no `check-ref-format` per read); `open` encodes `#` and `%` per segment; a redacted
  or credentialed origin URL gives `requireRepo`'s line and never prints the URL.
## Status

Spec agreed 03-12; review round 1 settled (must-fix and highs applied, lows in Known limits). Pushed back: H1 (cwd
first): a subagent's cwd is often the parent's worktree (#327), so the story branch wins, cwd is the fallback (S17.2);
L3 (fall through): the gate refuses instead (S20; `shell-gates.js` line 7). Next: tests first for part (a).
