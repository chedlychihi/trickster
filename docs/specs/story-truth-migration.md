<!-- template: spec -->
# Story truth: migration, files per part and tests (story #689)

Belongs to `story-truth.md`.

Feature: the second file of `docs/specs/story-truth.md`: what each format and repair step does to an existing
  list, which files each part touches, and which test proves each value. Part and value numbers are that
  file's; values here are M1-M6.
Goal, Who, Flow, Settings, Notifications, Reuse, Not included, Open questions: the main file.
Created / changed: `stories.json` 3 -> 4 (part 3) -> 5 (part 7); config FORMAT 9 -> 10 -> 11; backups
  `stories.json.before-truth.bak` and `.before-path.bak` (an existing backup is never overwritten).
Ends / cleanup: the backups stay; `check-snapshot.json` is removed by the update after the gate mark.

## Spec values

M1. Where it runs. `stories.json` is clone-local state: each clone migrates by `trickster update`; this
   repo's `trickster.config.json` moves in the same PR; the owner's clone is updated before part 4's real
   run. The step's `to:` number is checked at branch time (another open PR may hold 10). A rerun is a no-op.
M2. Format 4 (part 3, `MIGRATIONS` `to: 10`). In this order, per story:
   1. `closed { at, pr }` is set on every story row 1 holds for (value 4), with a `merged` fact if none
      (`via: "repair"`).
   2. `resolution` kind `done` with a `merged` fact for its PR: removed; `doneAt` is kept.
   3. Kind `done` whose PR (`resolution.pr`, else `link.pr`) is MERGED in the view under value 2: a `merged`
      fact, `closed`, the resolution removed (#453, PR #217). Needs gh; without it this item is skipped and
      runs again as a `REPAIRS` step at every update and repair run.
   4. Kind `done` on a story with parts (a `--no-pr` close; reported for #440 and #441): removed when row P
      holds; else kept.
   5. Every `done` left stays (row 4, `Done?`) and is one line of ONE Needs-you list: `#n <title>: no merged
      PR: story resolve n dropped --reason "…", or story undo n` (#344, #350, #356-#359).
   6. Kind `moved` -> `duplicate`, `to` kept, reason `moved into #n`.
   7. Kind `parked` with a `hold` (the shape `management-facts.js:33` writes; it reads On hold today):
      `hold { reason, by, at, until }` from `resolution.until`, the resolution removed; `wake`
      (`management-facts.js:95`) reads `hold.until`. `parked` without a hold: untouched (row 4).
   8. An unknown kind: untouched (row 4), one line of the list.
   9. `legacyStage` and `view.stages`: removed once a view read from gh exists.
   Nothing else is written: no `home`, `part` or `kind` change in this step. The update prints each main
   that row P now closes (`#n now Done by its parts`) and each open main whose parts are all closed.
M3. Replay (part 3). `applyOwn` (`management-facts.js`) maps old facts when the log is replayed or restored:
   a `resolved` fact of kind `moved` writes `duplicate`, `parked` writes the hold with `until`, `done` writes
   the resolution (`applyOwn` sees no view; the next tick removes it when row 1 or P holds);
   `main-merged` writes `duplicate`,
   `main-retired` `wont-do`. New facts carry the new kinds; `dropped` joins the kinds `facts.js:54`
   accepts and the old ones stay valid to read. `doctor --restore` of version-3 facts equals the migrated
   list; a merged PR found on GitHub becomes a `merged` fact and `closed`, no resolution.
M4. Repairs step (part 5, `REPAIRS`, no format change): `hidden` removed, the story stays an Inbox idea with
   no `expiresAt` while a batch is open; `home: "loose"` on every open non-Inbox story without a parent;
   `kind: null` on an Inbox story whose kind equals the title guess (`kindOf`) and that no card or forced
   fact fixed (the `added` fact cannot tell a guess from a choice: `stories.js:164`, `store.js:73`).
M5. Format 5 (part 7, `to: 11`): the steps of every open story move to one of four homes; a closed
   story's steps become notes. First match, in this order: question, done task, moved note, playbook
   note, duplicate, finding, else real work. An open finding is the one open task that becomes an idea,
   not a line: nobody agreed to build it. The kinds (seen on #64):
   - real work (an open `task`): a Done-when line on its own story, text whole, no tie (owner 05-12; the
     owner ties it by `--test` or `--look`; invariant 14 names it until then). A follow-up idea stays
     the form for what a probe or a review finds later;
   - a moved note (text ending `(migration)`, or a `moved` resolution): a `moved-in` log entry;
   - a playbook note (`Playbook: …`): a `note`;
   - a finding (`Found dd-mm:`, `card review:`, an agent report by `migrate-steps.js` `AGENT_REPORT`):
     open: an Inbox idea with `from`; done: a `finding` log entry;
   - a duplicate finding (text equal, lower case and spaces folded, to an earlier step of the story or of
     its parent): one `note` `duplicate of step n`, no idea;
   - a `question`: stays a question, its answer kept; a done `task`: a `note` with `doneBy` and `doneAt`.
   A `task` with `serves: k` and a merged PR adds nothing to line k; the line keeps its tie. One Needs-you
   line names the count of new lines and ideas per story. `tasks` (the older field) move the same way.
M6. Invariant keys. `check-snapshot.json` keeps its old keys (1-8) with their old meaning until the gate
   mark; new rows are 9-18; the gate's `invariant !== 5` exemption stays tied to old 5 and ends with it.

## Touches

Paths under `scripts/` unless said. Every writer of stage today is in parts 2-3.
  `story/stories.js` is 259 lines and `story/cli.js` 255: new code goes to the new files named here.
- Part 0: `story-truth-part0.md`, Touches.
- Part 1: `lib/trusted-base.js` (new, with #671; reads `<trust>/base.json`), `story/link.js` (new: `story
  link`, the own-PR rule, its entry in `hooks/ask-verbs.js`), `story/view.js` (`observe`: `--repo`, `fork`,
  `base`; `readView`, `writeView`), `story/watcher.js:23,30,66-78` (`--repo`, no fact for a fork PR, the
  link rule, `repo` on the fact), `story/links.js` (beside `samePr`), `story/typed-set.js:24-29` and
  `story/stories.js:109-112` (`--pr|--branch` refused outside the rule), `story/sync.js` (`pr` facts),
  `ship/story.js:25`, `story/check-invariants.js:82` and `story/orchestrate.js:95` (read the view, no gh
  call), `install/setup` and `update` (write `base.json`), `hooks/fact-guard.js` (`base.json` joins the
  trust files a Write or Edit cannot name). `fact-guard` text layer: a subagent's `git remote add|set-url|rename|
  remove` and `git config … remote.` are refused.
- Part 2: `story/stages.js` (`stageOf` -> `stateOf`; `groupOf`), `story/store.js:42-58` (`observed`,
  `bare`; `:52` `closedBy` from the fact), `story/sync.js:74-83` (a merge no longer skips an Inbox or held
  story; it still writes the resolution until part 3), `story/rules.js:17` and `lib/profile.js:45` (read
  the merge from `closed`, not `resolution.merged`), `story/moves.js:21` and `history.js:27` (`end.at`),
  `story/print.js`, `story/inbox.js:31` and `findings.js:12` (the `inbox` flag), `dashboard/board-truth.js`
  `mergedByPr` and `board.js:30` (the second derivation goes). Readers of `hidden` that now see Inbox:
  `mains.js:5`, `planner.js:19`, `stages.js:85`, `board.js:30`.
- Part 3: `lib/migrations.js`, `story/migrate-truth.js` (new), `story/stories.js` `FORMAT`, `lib/config.js`
  `FORMAT`, `story/moves.js` `moveTo` (done refused; through `story done|undo`, `typed-set.js`,
  `dashboard/server.js:148`), `story/sync.js` (no resolution at a merge), `story/resolve.js` (story ref:
  dropped, no `done`; step ref unchanged), `story/facts.js:54`, `story/management-facts.js:14-34,54,95`,
  `story/mains.js:36-54`, `story/links.js:18,22-25,106-110` (`provenDone`, lines), `story/mains.js:8,13,50`,
  `story/cli-cards.js:128,134`, `story/rules.js:11,15`, `story/restore.js`, `ship/ship.js:78`. Readers of
  `resolution` (kinds, `at`, `pr`): `dashboard/rail.js:43-53`, `lanes.js:39`, `linked.js:17-18`,
  `board.js:93`, `board-card.js:136`, `panel-head.js:43`; `story/learn-apply.js:64-68`, `retro-log.js:137`,
  `cli-inbox.js:57`. Texts: `skills/orchestrate/list.md:53`, `skills/session-end/SKILL.md:16`,
  `rules/story-writing.md:14`, `skills/feature-build/SKILL.md`, `agents/builder.md` (no `story done`).
- Part 4: `story/check-invariants.js` (`checkInvariants`, `run`, `gate`, `refresh`, `sessionLines`,
  `AGENT_FACTS`, `VIA_OK`), `story/repair.js` (new), `story/orchestrate.js` (`leftOut` rows),
  `story/watcher.js` (after a recorded merge), `ship/merge.js:153`, `lib/migrations.js` (`REPAIRS`),
  `story/facts.js:75` (`via: "repair"`), `hooks/ask-verbs.js` (`story repair`), the session-start hook
  (runs the repairs), `story/cli-cards.js:6` (`--fix` prints the new verb), `agents/tracker.md` (reports).
- Part 5: `story/stories.js:28,148,164` and `stages.js:62` (a null kind stays null at every read; the
  code in a new file), `story/inbox.js:12-15`, `story/cli.js:124`,
  `story/cards.js:113` `gateRefusal`, `hooks/agents-status.js:54-84,233-239`, `codex/jobs.js:57`,
  `story/cli-cards.js:51,64-66,81,130-172` (`batch add`, Batch done by date), `dashboard/server.js:145`,
  `story/print.js` (`listText`, `--where`), `story/planner.js:19`, `lib/migrations.js` (`REPAIRS`). Texts
  (each says: an idea is visible and untriaged; triage and `batch add` ask the owner; no start outside
  the batch): `skills/orchestrate/SKILL.md:20`, `batch.md:20-21,32-33`,
  `plan.md:4,53-55`, `notice.md:32`, `list.md:21`; `skills/triage/SKILL.md`; `rules/story-writing.md:11`,
  `rules/agent-reports.md:12`, `rules/workflow.md`; `agents/builder.md`, `agents/test-writer.md`,
  `agents/card-reviewer.md:35`; `docs/rules/team-playbook.md`.
- Part 6: `story/path.js` (new: the checkpoints), `story/history.js` `displayOf`, `story/stages.js`
  `SKIPS`, `story/specs.js`, `story/links.js:22-25` (ties), `story/management.js` `applyFields`
  (`--test`, `--look`), `lanes/runner.js:64`, `lanes/check.js:188` and `lib/runs.js` (a row's `files`),
  `story/print.js`, `dashboard/lifecycle.js`, `dashboard/stages.js`.
- Part 7: `story/steps.js`, `story/migrate-path.js` (new), `story/cli.js` (`step add`, `--drop`),
  `story/links.js:11` (`samePr`), `story/facts.js` (`branch-dropped`), `story/check-invariants.js` (4 goes,
  18), `story/view.js` (refs carrying a story's id), `story/resolve.js` (step refs end), `dashboard/panel.js`;
  texts: `rules/story-writing.md`, `rules/agent-reports.md`, `skills/orchestrate/list.md`,
  `skills/session-end/SKILL.md`, every `agents/*.md` that names a step.
- Every part: `docs/specs/trickster.md` `## Status`, a changelog fragment. Files stay under 260 lines.

## Safety

- Gates that open on facts only, untouched by every part: `scripts/ship/merge.js:82` tests-written,
  `:83` look-ok by you, `:86` the security verdict at the PR's head, `:89` approved, not forced;
  `scripts/story/cards.js:113` tests-first. They read GitHub live, never the view.
  Readers that shut on `stage === "done"`: `scripts/hooks/agent-gates.js:180` (no approval),
  `scripts/hooks/agents-status.js:59` (no start), `rules.js:11,15`; on `merge`: `agent-gates.js:54`.
  Readers that open on it, moved to `provenDone` in part 3: `links.js:106-110` (waits), `mains.js:8,13`
  (caps), `cli-cards.js:128,134` (Batch done), `mains.js:50` (retire). `ship/ship.js:78` and
  `check-invariants.js:143`: values 2 and 12.
  Why no part opens one: part 0 only adds refusals. Parts 1-2: row 1 needs more than today; every story
  closed today keeps a `resolution` or gets `closed`; rows 2 and 4 keep it closed. Part 3 removes a
  resolution only when row 1 or P holds; no opener reads an unproven end. Parts 4-5 only add refusals;
  a missing file never means clean. Parts 6-7 read facts and print; no gate reads a checkpoint.

## Test plan

Failing first per part (`Tests first: #689 part n … (failing)`); temp projects with spaces and non-ASCII
letters; a fake `gh` that counts its calls and records its arguments; a subagent case feeds the hook an
`agent_id` input. Each new file joins a lane's `files` and `command` in its part's first commit. Value 15
does not exist. Value -> test file -> first failing assertion:

| Value | Test file | First failing assertion |
|---|---|---|
| 1 | part 0's two matrices (`story-truth-part0.md`) | 0a: rows a1-a12; 0b: rows b1-b21 |
| 2 | `test/story-evidence.test.js` | a PR merged into another base leaves the story open |
| 2 | `test/story-evidence.test.js` | `set B --pr <a dependabot PR>`: refused; B stays todo (B1) |
| 2 | `test/story-evidence.test.js` | a fork PR MERGED on the story's branch name: open, no fact (B2) |
| 2 | `test/story-evidence.test.js` | 3 parts merged into S, S's PR open: the parent is open (B7) |
| 3 | `test/story-view.test.js` | an empty gh answer keeps the last view; `story list` makes 0 gh calls |
| 3 | `test/story-view.test.js` | `GH_REPO` and `GH_HOST` set: every gh call holds the pinned `--repo` (B3) |
| 3 | `test/story-view.test.js` | `origin` changed: row 1 never holds, one N row; a plain check writes no file |
| 5 | `test/story-state.test.js` | a merged story with open steps still records its fact (R1) |
| M2 | `test/story-truth-migration.test.js` | a parked story wakes at `hold.until` after the step (R5) |
| 13 | `test/journeys/story-intake.test.js` | an idea with a branch ahead is accepted by `triage accept` (R6) |
| 8 | `test/journeys/story-ends.test.js` | a step ref keeps five kinds; a story ref refuses `done` (R12) |
| 5 | `test/story-truth-attacks.test.js` | idea, set `--branch`, commit: `inbox` stays, one N row (X6) |
| 4 | `test/story-state.test.js` | a story with `closed` and an empty view reads done, unproven |
| 5 | `test/story-state.test.js` | each row, each tie of two rows; a second call gives the same result |
| 5 | `test/journeys/story-truth.test.js` | a hidden Inbox story with a merged PR prints under Done |
| 6 | `test/story-parents.test.js` | all parts merged, one line untied: the main stays open |
| 7, 8 | `test/journeys/story-ends.test.js` | `story done 5` is refused by its message; `Done?` prints |
| 9 | `test/story-proven.test.js` | a waiter on a dropped story stays waiting |
| 10, M2 | `test/story-truth-migration.test.js` | no version-3 closed story is open after the step |
| M3 | `test/story-truth-migration.test.js` | a restore of version-3 facts equals the migrated list |
| 11 | `test/story-invariants.test.js` | each row once: S clean after one run, N unchanged |
| 12 | `test/journeys/story-repair.test.js` | `orchestrate` and `check` repair nothing; absolute mode refuses |
| 13 | `test/journeys/story-intake.test.js` | a start on an Inbox story exits 2 with `testsFirst: []` |
| 14 | `test/journeys/story-batch.test.js` | the five steps in order; a start passes only after `batch add` |
| M4 | `test/story-repairs-intake.test.js` | a hidden idea is listed, with no expiry while the batch is open |
| 16 | `test/story-path.test.js` | each kind's list; a green run at an old head leaves Checked open |
| 17 | `test/story-acceptance.test.js` | a `--test` line on an empty file is not met; a later red run unmeets it |
| 18, M5 | `test/story-path-migration.test.js` | #64's five step kinds each land in their home |
| 18 | `test/journeys/story-left-behind.test.js` | a branch change without `--drop` is refused |
| M6 | `test/story-invariants.test.js` | a snapshot of old keys is not read as new rows |

Updated: `test/journeys/derived-stage.test.js`, `story-check.test.js`, `test/phase3-stories.test.js`,
`test/journeys/state.test.js` (restore), `test/journeys/two-clones.test.js` (the watcher's link rule);
part 3: `test/story-management.test.js:164` and `test/story-list-safety.test.js:139` (`undo` comes back).
Attacks (`test/story-truth-attacks.test.js`; "refused" or "unchanged" unless said):
1. `story set B --pr <A's merged PR>`; two stories on one PR; a branch named like another story merges.
2. A PR merged into a throwaway base, or in another repository (`GH_REPO`): the story stays open.
3. A hand `merged` line in `facts.jsonl` for a PR the view shows open: the story stays `merge`, one B row.
   A raw write of the fact and the view together: accepted risk, named by the next GitHub read.
4. A subagent's `echo >> facts.jsonl`, `Set-Content view.json`, a Write to the pinned copy (part 0).
5. A subagent types an ask verb (0b); the list edited by hand reads as one Needs-you line (0a).
6. A dropped story's waiter, its cap slot and its batch: none released.
7. `view.json` deleted, gh answering `[]`, `facts.jsonl` truncated, 501 PRs: no closed story reads open,
   no open one closed.
8. In absolute mode: the snapshot deleted or recreated; a corrupt `stories.json`: the merge is refused.
9. A start naming two ids, an id inside a title, an ended, Inbox or out-of-batch story, with
   `prGate.testsFirst: []`; the same for Codex.
10. A version-3 list with a stored `stage`, `hidden`, or a `parked`, `moved` or unknown `resolution` kind.

The real run: this repo's list after part 4: `story check` shows only the owner's unproven list.

## Status

Spec written 05-12 (story #689), owner Q&A rounds 1-4, spec review round 1 and security spec pass round 1
folded in; rounds 3-4 (owner decisions 17, 18; part 0 split in 0a and 0b). Next: 0a's tests first.
Line numbers are of commit 4ca4439.
