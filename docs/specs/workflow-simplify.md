<!-- template: spec -->
# Feature spec: workflow simplification (story #438)

A workflow review of 24-11 to 02-12 found a process that costs more than the work it guards. Seen in 9 days: 257
stories added, 163 done; 87 open steps left on Done stories; 70 stage regressions, 18 with forced facts; agents per
story p50 4, p90 9; 39% of verdicts CHANGES; red runs: ship 40%, check 26%, train 29%; about 71 h in check, ship and
train runs; median 3.2 h from the first agent to the merge. Owner decision 02-12: one PR implements all 8 fixes below.
The fixes remove state, rules and hops. None removes a safety gate. Fixes 1-4 are here; fixes 5-8 are in
[workflow-simplify-part2](workflow-simplify-part2.md) (the 260-line limit).

## Fix 1: one story, one branch, one PR

Current code:
- `scripts/story/stories.js:49-59` `linkFrom`: a `part` flag on `link`; a new PR without `--part` is "the last one".
- `scripts/story/extras.js:77-109`: `parts` (`applyParts`), `stillOpen`, `notePartial`, `mergedPrs`. Callers:
  `sync.js:101-107` (a merge with an open part sends the story back to To do), `orchestrate.js:44`, `resolve.js:41`,
  `check-invariants.js:47`, `print.js:11,42`, `import/shape.js:10`. Flags `--parts`, `--part`: `cli.js:34-35`.
- `scripts/story/mains.js` (main story, caps), `links.js:11-19` `childrenOf` and `groupStage` (a main takes its stage
  from its children).

New behaviour:
- A story has at most one `link.branch` and one `link.pr`. `story set <id> --pr <n>` (or `--branch`) on a story linked
  to another refuses: `#<id> is linked to PR #<a>: one story, one PR. Put the rest in a child story (story add "<title>"
  --parent <main>)`. Exception: the linked PR is CLOSED without a merge.
- `ship` (`scripts/ship/ship.js`) refuses to open a PR for a branch whose story already has a merged PR (same text).
- `--part`, `--parts`, `link.part`, `parts`, `mergedPrs`, `stillOpen`, `notePartial` and the part line of
  `check-invariants.js` are deleted. A `merged` fact moves its own story to Done and no other.
- A main is never closed by a merge or by its children: the owner runs `story done <main>` (or `story main retire`),
  refused while a Done-when line has no Done child (the open lines are named). `groupStage` shows, never writes.
- Inbox accept `--moves <n>` (`inbox.js:41`) links a child to the main's Done-when line.

Spec values:
1. Refusal status 409, checked in `applyFields` (`stories.js`): the CLI, the dashboard and a fact all pass through it.
2. Child stories are planned stories; the caps in `mains.js` stay (`inFlightPerMain` 2, `inFlight` 4).

Migration (config format 8, `to: 8` in `scripts/lib/migrations.js`; state part `scripts/story/migrate-parts.js`): for
each story with `parts`, `link.part` or `mergedPrs`:
- With a live link (a PR open, or a branch with commits) it stays as the child that owns it (its facts follow its id)
  and a new main is made with its title and Done-when. With none it becomes the main.
- Each PR of `mergedPrs` becomes a Done child "<title> (part <k>)" with `link.pr` and a done resolution; each part still
  to come becomes a To-do child.
- `parts`, `mergedPrs`, `link.part` go; each change is a fact and a printed line; backup `stories.json.before-parts.bak`
  (as `migrate-types.js`). This repo's own data: the parts on #406 become child stories by this step; the main cap (7)
  is lifted for the run.

Test plan:
- `test/journeys/one-pr.test.js`: a second `--pr` refused with the text; a closed-unmerged PR may be replaced; `ship`
  refuses a merged story's branch; a child's merge leaves the main alone; `story done <main>` refuses with an open line.
- `test/story-migration.test.js`: `parts: 3` with one merged and one live PR gives a main, a Done child, the live child,
  a To-do child; a second run changes nothing; no live link makes the story the main.
- grep test: no `link.part`, `stillOpen` or `--parts` in `scripts/`.

Safety: no gate touched. `ship` only gains a refusal; the merge gate and `Status` read as before.

## Fix 2: typed steps, findings only as ideas

Current code: `scripts/story/steps.js:2-3,13-16,56` (types `todo`, `question`, `parked`; `makeStep` stores `stage:
item.stage`; only agent reports are refused, `AGENT_REPORT`); `cli.js:146` (`story step|task <id> "<text>"
[--question]`); `migrate-types.js:75` and dashboard readers copy `step.stage`; `management.js:20` `doneWhenGate`.

New behaviour:
- `story step add <id> task|question "<text>" [--serves <n>]`. A task needs `--serves <n>`, a 1-based line of the
  story's `doneWhen` (refused with the lines listed). A question needs none. The old form `story step <id> "<text>"`
  refuses and prints this usage.
- Types are `task` and `question`; `todo` becomes `task`; `parked` is a resolution kind only.
- A subagent (`TRICKSTER_AGENT` set) may not add a step. Its findings enter only through `story idea "<text>" --from
  <story>` (Fix 3). `AGENT_REPORT` and `IDEA` (`migrate-steps.js:16`) stay as a second refusal for the main chat.
- `step.stage` is deleted (`makeStep`, `migrate-types.js`, every reader); the board shows a step's age instead.
- The cap of 10 open steps stays.

Spec values:
1. A step is `{ id, type, text, serves?, done, at, addedAt, answer? }`.
2. Refusals: `A task serves a Done-when line: --serves <1-n> (#<id> has: <lines>)`; `Agents add ideas, not steps: story
   idea "<text>" --from <id>`. A story with no Done-when line takes no task.

Migration (`to: 8`): `todo` becomes `task` with `serves` = the Done-when line whose words match best, else line 1 (a
story with no line gets one from its title, printed); `stage` is dropped from steps. The 87 open steps on Done stories
go to the Inbox as ideas with a 14-day expiry (`sweep.js` `buriedOf` finds them), each one a fact.

Test plan:
- `test/journeys/story-types.test.js`: no type refused; task without `--serves` refused; `--serves 9` on a 2-line story
  refused; question needs none; an agent's `step add` refused and its `idea --from` accepted.
- migration test: `task` with `serves`, no `stage` on any step, open steps on a Done story become expiring ideas.
- grep test: no `step.stage` in `scripts/`.

Safety: the tests-first gate reads facts, not steps.

## Fix 3: findings policy

Current code: `agents/card-reviewer.md:35` and `skills/orchestrate/notice.md` turn `Later:` lines into steps
(`faster-stories.md` decision 2); `scripts/story/sweep.js:41-52` `buriedOf`. The rule "any open low blocks the next
install" is an owner memory entry (`gng-install-gate`); a search of `skills`, `rules`, `agents` and `scripts` finds no
copy, so dropping it is the owner's deletion, not a code change.

New behaviour:
- A finding is must-fix (Spec value 6 of `faster-stories.md`, unchanged) or not. Must-fix is fixed in the same PR. A
  CHANGES verdict needs at least one must-fix finding; otherwise the verdict is APPROVED with `Later:` lines.
- Every other finding becomes an Inbox idea: `story idea "<text>" --from <id>` sets `from` and `expiresAt` = now + 14
  days. The orchestrator makes them at the reviewer's stop (reviewers stay read-only).
- Expiry: `story sweep` and `story orchestrate` decline each idea past `expiresAt` through the existing `decline` exit
  (`inbox.js` `triage`, reason `expired after 14 days`), as a fact. The owner promotes in the sweep (`accept`), which
  clears `expiresAt`. A snoozed idea has its expiry stopped.
- Open Inbox ideas never block an install, a release or a batch.

Spec values:
1. Config `findings.inboxDays`, default 14, range 1-90. Must-fix has no off switch.
2. Expiry runs at most once an hour per clone (a marker in the state folder).
3. The retro prints `expired: <n>, promoted: <n>` for the week.

Migration: ideas already in the Inbox get `expiresAt` = migration day + 14 (a grace period, one printed line).

Test plan:
- `test/journeys/findings.test.js`: `Later:` becomes an idea with `from` and `expiresAt`; on day 15 the sweep declines it
  (`expired`); `accept` clears the expiry; a snoozed idea is kept; a CHANGES verdict with no must-fix line is refused by
  the stop hook (a finding, no `approved` change).
- `test/faster-stories-rules.test.js`: card-reviewer.md and notice.md name the 14 days and `story idea --from`.

Safety: a security reviewer's finding is always must-fix; the merge gate is unchanged.

## Fix 4: rule churn

Current code: rules and skills change in any PR (`rules/*.md`, `skills/**`, `agents/*.md`, `CLAUDE.md`); product rules
also sit in owner memory files, outside the repository and untested. `scripts/checks/` holds the checks `trickster
check` runs (`cheap-gates.js`, `docs-impact.js`).

New behaviour:
- New check `scripts/checks/rule-churn.js`, run by `trickster check` and `check --light`: for the configured rule
  paths, a branch's diff against the base adds no more lines than it deletes, unless the branch or story is a retro
  (branch prefix `retro/`, or story tag `retro`). A change that replaces prose by a CLI or hook check passes when the
  diff holds a new or changed file under `scripts/` with its test.
- The weekly retro is the only place a rule is added: one `retro/<week>` branch, one PR.
- Product rules in owner memory move: each becomes a rule line (counted against the net rule), a CLI or hook check, or
  is deleted. The retro lists them; the owner decides.

Spec values:
1. Config `rules.churn`: `{ paths: ["CLAUDE.md","AGENTS.md"], retroBranch: "retro/", netMax: 0 }`. This repo adds
   `rules/**`, `skills/**`, `agents/**`.
2. Output: `rule-churn: +<added> -<deleted> in <n> files: a rule change deletes at least as many lines (retro/ branches
   are exempt)`; exit 1 on a breach. Counted by `git diff --numstat <base>...HEAD`; a pure rename counts zero.

Migration: none (an optional key with a default).

Test plan: `test/rule-churn.test.js`: +5/-2 in `rules/` refused; +2/-5 passes; +5/-2 on a `retro/` branch passes; a new
check file with its test and +3 prose passes; a file outside the paths is not counted.

Safety: the check only refuses more; the `retro/` exemption loosens no other gate.

## Orchestrator choices

Open design choices; the recommended answer first.

- A. A story with a live PR in the parts migration: it stays the child and a new main is made. Recommend: yes (the
  branch's facts and PR link stay on one id).
- B. Old CLI forms (`story step <id> "<text>"`, `--part`, `--parts`, `set --stage`): refuse. Recommend: refuse with the
  new usage; aliases keep the old model alive.
- C. Who closes a main: the owner (`story done <main>`), refused while a line has no Done child. Recommend: yes.
- D. `view.json` refresh: `watch`, session start and `story show` only, never in a hook. Recommend: yes.
- E. Move this repo's tests into `test/<lane>/` in one commit (a depth fix of each `require`), or keep a legacy list
  beside the glob. Recommend: move; a legacy list keeps the shared-line conflicts.
- F. Rule-churn default paths `CLAUDE.md` and `AGENTS.md`; this repo adds the rest. Recommend: yes.
- G. Reviewer `Later:` ideas count in the 3-per-batch improvements line. Recommend: no.
- H. Tree reuse across a sync merge that changes the tree: not reused. Recommend: yes.
- I. The must-fix rule in Light mode: the same. Recommend: yes.
- J. A hold's reason is one required line. Recommend: yes.

## Build parts inside the one PR

One branch, one PR; commits in this order, each green on its affected test files before the next.
1. `Tests first: ...`: the failing tests of Fixes 1-8, verified failing; no code.
2. Fix 5 tooling: `testGlob`, `rule-churn`, pre-commit lint, `red` in `runs.jsonl`.
3. Fix 2: typed steps, `story step add`, the `step.stage` removal and its migration part.
4. Fix 1: one story one PR, the parts removal and migration (this repo's #406 converts here).
5. Fix 3: findings as expiring ideas; `notice.md`, `card-reviewer.md`.
6. Fix 6: the small route (`builder.md`, `notice.md`); Fix 5: the builder's own check and the tree reuse.
7. Fix 7: readers move to `stageOf`, then the writes and `stageLog` go, then the migration.
8. Fix 8: scope lock and the session-start skill text.
9. Fix 5: the test-file move into lane folders (one mechanical commit) and this repo's config migration.
10. `README.md`, the spec `## Status` (no net line in `trickster.md`), the version bump with config format 8. This PR
    passes its own Fix 4 check: it deletes more rule lines (parts, qa-runner, any-low) than it adds.

Config format 8 has one step in `scripts/lib/migrations.js`: `config(raw)` for lanes, `state(dir)` for Fixes 1, 2, 3 and
7 in that order, one backup per part.

## Known limits

The GitHub view can be 10 minutes old, so a merged PR shows Done after the next refresh. Tree reuse needs an identical
tree. Expiry deletes nothing: a declined idea stays in its log. The review's numbers are the owner's; the next retro
measures them again.

## Status

Spec draft (02-12, story #438; owner decisions 1-8; no spec review round yet). Fixes 5-8:
[workflow-simplify-part2](workflow-simplify-part2.md).
