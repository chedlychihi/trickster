<!-- template: spec -->
# Feature spec: self-maintaining stories (story #313; typed steps and log, tool-written facts, invariants checked)

Feature: the story list keeps itself true: outcome mains, typed steps and log, facts only from tools, eight
  invariants checked by `trickster story check`, one migration and one cleanup sweep. The migration's rules and the
  build parts (each with its Done when) are in `docs/specs/self-maintaining-stories-parts.md`.
Targets: none (no screen change).
Goal: the list drifts from the truth unseen. A 28-11 audit (149 stories) found merged stories not Done, 17 Done
  without a merge record, stale needs-you lines, 29 report steps, 69% of steps cut at 120 characters, 23% of a day's
  facts written by hand; a main read 4/4 done yet held 5 open stories and could not retire.
Who: the owner, the orchestrator and agents, hooks and tools, session start and the local merge gate (the check).
Flow:
  1. Model. A main story is an outcome: a title and its own "Done when" (1-`stories.doneWhenMax` lines), not an area
     or a release. Releases are milestones (`milestone`); areas are labels (`labels`, no stage, no cap). A story sits
     under a main only if finishing it ticks or advances one of the main's "Done when" lines and it is one PR in
     size; else it stays loose (no main) or proposes a new main. Triage stores the line (`moves`); the main shows
     its stories per line.
  2. A main's cycle: `proposed` → `active` (owner accepts) → `done` when every "Done when" line holds and the owner
     confirms; its open children then go through the sweep (a new main, loose, or `wont-do`), never stranded; then
     `retired` (kept, read-only).
  3. Caps limit work in progress only: `inFlightPerMain` (2) per main and `inFlight` (4) across all mains; a story
     counts while in Tests, Build, Review or Checks. Planned stories (To do) are unlimited, ranked and visible. A
     story held by a cap waits in To do with a fact naming the cap; no cap-queued Inbox item.
  4. Steps are typed: `todo`, `question`, `parked`. Reports, findings and plans are never steps. The 11th open step
     on a story is refused, naming the way out (split the story or park a step); the 30-step cap goes.
  5. Log entries are typed (Spec values), each with required fields and named writers; a write missing a field or
     by a writer not allowed for its type is refused, naming the right command.
  6. Facts come only from tools and hooks: ship, merge, the watcher, and the agent-stop hook, which writes the agent
     facts (`tests-written`, `built`, `approved`) from the fact lines of the agent's report. Every fact carries `via`
     (`hook` | `tool` | `forced`). `trickster story fact` typed by hand is refused; the main conversation may pass
     `--force "<reason>"` (`via: forced`); a subagent's `--force` is refused. `story check` and the retro list every
     forced fact.
  7. Step text is stored whole, up to 2000 characters (Unicode code points); a longer text is refused with its
     length, never cut or split into `details`. Readers shorten on display with "…"; the store never does.
  8. `trickster story check` reads the list, facts, git and `gh` (when present), and prints each broken invariant
     with the story, cause and fix command, then the forced facts. It never writes the list or the facts; each run
     saves its breaks to `<state>/check-snapshot.json`. Session start (`story orchestrate`) runs it, saves the snapshot
     and puts the count with `trickster story check` in Needs you, never a block; `trickster merge` refuses a break
     new against that snapshot on the merging PR's own stories (its linked story, the stories linked to its number or
     branch; invariant 5 left out until part 2), saves today's breaks when there is no snapshot yet, and refreshes
     the snapshot after the merge; both print "story check: clean" when clean (owner 28-11; no CI run). Without `gh`,
     invariant 8 is skipped and the output says so. `story log` and `story show --full` print every entry, an Inbox
     item's too.
  9. At a story's merge: Done (stage-move and fact entries), its needs-you lines clear, a part story's link moves to
     its next open PR, and each leftover open step gets a proposed home (a new story, another open story, or
     `wont-do`), asked as one Needs-you question. No full board sweep at merge (the board sweep's rule).
  10. Migration (one time, `trickster update`): every step and log entry gets a type (unknown: `imported`, text
      whole); stories over 10 open steps are split; then one sweep proposes outcome mains and moves for one owner
      round (parts file).
Who can do what: the owner accepts, confirms and retires mains, answers questions and the cleanup round. The main
  conversation may force a fact with a reason; a subagent may not. Writers per type: Spec values. Agents tick steps
  of their own story only. Anyone may run `story check`; only its offered fixes write, each through its command.
Created / changed: `stories.json` version 2 → 3 (stories.js:13; step and log `type`, main `state`, `doneWhen`, story
  `moves`, `labels`); `MIGRATIONS` `to: 4` with config FORMAT 4 (config.js:8); a `REPAIRS` step; facts gain `via`;
  `scripts/story/check-invariants.js` (new); facts.js writer gate; steps.js; sync.js merge path; the agent-stop hook
  (`agents-status.js`) parses fact lines; config SCHEMA and DEFAULTS gain `stories.caps.inFlight` and
  `stories.caps.inFlightPerMain` (optional integers >= 1).
Ends / cleanup: nothing is deleted; retired mains and `imported` entries stay readable. Worktrees on merged-PR
  branches are named by invariant 8 and removed through `project-cleanup`.
Settings: `stories.caps.inFlightPerMain` (new, 2), `stories.caps.inFlight` (new, 4), `stories.caps.mains` (7,
  active mains), `stories.doneWhenMax` (5, also for a main). `stories.caps.openPerMain` is removed by part 5's update
  `REPAIRS` step (kept until then, owner 28-11) with one line: "stories.caps.openPerMain removed: caps now count in-flight stories
  (stories.caps.inFlightPerMain)".
Notifications: none. Session start and the merge gate print the check (clean: one line "story check: clean"); the
  merge's step-home question shows in Needs you.
Touches: `story-management.md` (mains, steps, log kinds, caps, the 120 limit: superseded here); `board-sweep.md`
  (#283): its rule and test "two accepts into one main respect the cap" are superseded (accepts go to To do,
  uncapped) and its test is updated; the five readers that count To do against the cap today: `inbox.js:33`,
  `mains.js:9` and `:40`, `management.js:25`, `stories.js:121`; dashboard `inbox.js:17`, `lanes.js:21`;
  `needs-you.js:31`; `management-facts.js:76`; `typed-set.js:12`; sync.js `applyFact`, restore.js;
  `agents/test-writer.md`, `agents/builder.md`, `skills/feature-build/SKILL.md` (fact lines replace `story fact …
  tests-written`); orchestrate, triage and retro skills; the merge gate (`scripts/ship/merge-gate.js`).
Reuse: orchestrate.js `--fix` (invariants 1-3); the `--force` gate (facts.js `forcedProblem`, `typed-set.js`);
  `migrate-steps.js` `REPORT`/`IDEA`; `sweep.js`, `sweep-apply.js` (#283); `resolve.js` `moved`; `mains.js`.
Not included: auto-closing or auto-retiring anything; a main under a main; issue sync beyond today's intake;
  rewriting `imported` text; a full sweep at merge; a Board redesign.
Open questions: none.

## Spec values

Step types (field `type`, required; at most 10 open per story; text 1-2000 code points):
- `todo`: `text`, `pr` (optional, one number), `done`, `doneBy`, `doneAt`. Writer: owner or orchestrator.
- `question`: `text`, `answer` (null until answered); an answer clears the needs-you line. Writer: orchestrator.
- `parked`: `text`, `story` (the id it moved to). Writer: orchestrator.

Log types (field `type`, required, with `at` and `by` on every entry):
- `stage-move`: `from`, `to`, `why`. Writer: the hook or the merge tool only.
- `fact`: `kind`, `by`, `via`. Writer: tools and hooks; `forced` only by the main conversation.
- `report`: `role`, `verdict` (APPROVED | CHANGES | BLOCKED | DONE), `sha`. Writer: the agent-stop hook.
- `decision`: `text`, `source` (a reference to the owner's message). Writer: the orchestrator, the owner's words.
- `proposal`: `text`, `exit` (the proposed decline, drop, `wont-do` or triage exit). Today's `later`. Writer: an
  agent or Away, through `inbox.js:15` and `typed-set.js:12`; read by `needs-you.js:31`.
- `moved-in`: `text`, `from` (the story or Inbox item id). Writer: the duplicate exit and `resolve moved`
  (`management-facts.js:76`).
- `finding`: `text`, `pr` or `sha`. Writer: any agent; read by retro, not the Board.
- `note`: `text`. Writer: anyone; no Board effect.
- `imported`: `text`, the old `kind` and `by` kept. Writer: the migration only.

Agent fact lines (the last lines of an agent's final report; the agent-stop hook reads `last_assistant_message`,
`agents-status.js:155`, and writes one fact per line, `via: hook`):
- `fact: tests-written branch=<branch> commit=<sha> failing=<n>` (test-writer, or the builder on a light card);
- `fact: built branch=<branch> commit=<sha>` (builder);
- `verdict: APPROVED|CHANGES|BLOCKED sha=<sha>` (reviewers; APPROVED writes `approved`).
A missing or malformed line writes no fact and a `finding` naming the line. Only the report's trailing block of such lines
counts (a quoted line in the body writes nothing); a verdict whose sha is not the head of the branch the agent was started on
writes no `approved`, only a `finding`. With no fact or verdict line at all, the first line (`DONE`, `APPROVED`) still gives `built`
and `approved` (older reports keep working); a malformed line of that kind switches that fallback off.
The `fact-guard` hook (PreToolUse, Bash, PowerShell and Monitor; owner 29-11) appends every call of a trickster project, with its agent (`agent_type`, else `agent_id`; null for the main conversation), to `<state>/hook-calls.jsonl` (the last 200 lines; `scripts/story/call-log.js`). The story CLI refuses `story fact … --force`, `story fact … look-ok` and `story set … --force` when `TRICKSTER_AGENT` is set or its caller is an agent. The caller is the latest call logged in the 30 s before its start (`WINDOW_MS`) whose `story fact` / `story set` text (the log keeps it, quotes dropped) holds the CLI's own command, id, kind and flags: an agent's line refuses (even with a later main-conversation line), a main-conversation line allows (even with an agent line seconds earlier, so a background agent does not block the main conversation). Only when no line matches (a command hidden in a variable, a script or a command substitution) does any agent call in the window refuse. No agent call in the window (a terminal run, an older call, a project without the hook) is allowed. The hook also covers Monitor (its command field is not documented: `command`, else every string field). Nothing is rewritten: an env rewrite (`export TRICKSTER_AGENT=…; <cmd>`) broke the user's allow rules (live test 29-11). Known limits: with no matching line it errs toward refusing the main conversation, and another session's on the same main checkout, for 30 s after an agent's call (it retries); an agent whose command reaches the CLI after the window passes; a main call with the same words as an agent's, logged later, clears it; the log file is writable by an agent's own shell (the text layer refuses a command naming it, no more); a CLI in another repo or with another `state.dir` than the hook's finds no log. The hook's text match (words, after quotes, escapes and empty `$()`) is a second layer; variables, splatting and command substitution inside a word pass it and are left to the call log. Every forced fact stores `agent` (the caller, or none) and `story check` lists one with an agent as a break of invariant 6.
A fact or verdict line before other text (e.g. "Processes left" after it) writes a `finding` saying fact lines are the last lines. Known limit: with no `agent-started` fact naming a branch (a start without a job card brief) the verdict sha is not compared.

Story field `moves`: the index of the main's "Done when" line it moves, set by triage; null for a loose story.

Invariants (`trickster story check`, exit 1 when any breaks; `--new` reports only those not in the last check's
snapshot, the merge gate's mode; `--json` for scripts):
1. A story with a merged linked PR is Done, or its link has moved to the next open PR; a merged part (`link.part`)
   leaves the story open (#347).
2. Done implies a merged record (a `pr` fact and a `merged` fact), not only a stage.
3. A needs-you line clears when its cause changes (PR merged, story Done, step answered or resolved).
4. Open steps per story <= 10, each a `todo` for one PR; reports go to the log.
5. Stored step text is whole (no silent cut).
6. Agent facts (lifecycle, `tests-written`, `built`, `approved`) have `via: hook` or `via: tool` (Codex
   collect, `scripts/codex/collect.js:142`), never a hand fact; facts before the migration (no `via`) are exempt.
7. A story waiting because of a cap is in To do and carries a fact naming the cap.
8. Every `link.pr` is a non-closed PR in `gh`; its worktree is removed after the merge. Skipped, and said so,
   without `gh`.

Main states: `proposed` | `active` | `done` | `retired`; facts `main-proposed`, `main-accepted`, `main-done`,
  `main-retired` (the last exists today). A `done` main needs each "Done when" line held and the owner's
  confirmation; `retired` needs no open child.

## Test plan

Journeys run the CLI in a temp project with spaces and non-ASCII letters in its path; `gh` is faked.

Part 1, journey `story check` (`test/journeys/story-check.test.js`):
  1. A fixture breaking each invariant once → 8 lines, each naming the story, the cause and its fix command; exit 1.
  2. A clean fixture → "story check: clean", exit 0; the store's bytes unchanged after either run.
  3. No `gh` on `PATH` → invariant 8 reported as skipped with the reason, the other 7 still run.
  4. `--new`: a snapshot taken by `story check`, then `--new` → exit 0; a change adding one break → `--new` names
     only it, exit 1; `trickster merge` refuses on that new break and passes once it is gone. `--json` → the same
     as data.
  5. An Inbox item with 4 `decision` entries → `story log` and `story show --full` print all 4.
  6. A forced fact → listed after the invariants; an old fact without `via` → not a break of invariant 6.
Part 1, rules (`test/story-invariants.test.js`): each invariant's pure function on its edge (a part story with its
  link on the next PR is clean; a Done story with `--no-pr` resolution is clean; exactly 10 open steps is clean).
Part 2, journey types (`test/journeys/story-types.test.js`):
  1. `story step` → a `todo`; a `question` step → a needs-you line; answering it → the line is gone.
  2. Refused: a `report` without `verdict`, a `stage-move` written by a person, a `decision` without `source`, the
     11th open step (naming split or park) → each refused by name; nothing written.
  3. An agent's decline → a `proposal` entry, read by Needs you; a duplicate exit → a `moved-in` entry.
Part 2, migration (`test/story-migration-types.test.js`): each old step and log shape → typed (`later` →
  `proposal`, `moved-in` kept), the rest `imported` with text, date and `by` kept; a story with 13 open steps → a main
  with its "Done when", 10 kept, 3 in a new child; at 7/7 mains → split anyway, a Needs-you line in `story check`;
  a 2001-code-point step → a log entry, whole; a cap-queued Inbox item → To do with a cap fact;
  list version 3, config FORMAT 4; a rerun is a no-op. `openPerMain` removed with its line: part 5's test (owner 28-11).
Part 3, journey facts (`test/journeys/story-facts-by-tool.test.js`):
  1. `story fact <id> merged` and `story fact <id> approved` by hand → refused naming the tool; nothing written.
  2. The main conversation's `--force "<reason>"` → a fact with `via: forced`; an agent's (`TRICKSTER_AGENT` set)
     `--force` → refused; the retro lists the forced fact.
  3. The agent-stop hook with a test-writer report ending in its fact line → one `tests-written` fact, `via: hook`;
     a malformed line → no fact, one `finding`; a reviewer's `verdict: APPROVED` → `approved` and a `report` entry.
  4. Codex collect (fake `codex`) → `tests-written` and `built` with `via: tool`; invariant 6 clean.
Part 4, journey whole text (`test/journeys/story-whole-text.test.js`): a 2000-code-point step with emoji and accents
  reads back whole; 2001 → refused with its length; the Board's step reader shows one line ending "…".
Part 5, journey merge and caps (`test/journeys/story-merge-sweep.test.js`):
  1. A fake merge with two open steps → Done, `stage-move` and `merged` entries, old needs-you lines gone, one
     Needs-you question proposing a home for each step.
  2. A part story's merge with a part open → its link moves to the next PR; invariant 1 clean.
  3. Two stories in Build/Review under one main, a third starts → To do, ranked, a cap fact naming
     `inFlightPerMain`; four in flight across mains, a fifth → To do naming `inFlight`; no Inbox item.
  4. Race: two merges for stories under one main at the same second → both Done, one locked write each, no lost fact.
  5. Triage accepts a story on line 2 of a main → `moves` 2; `story show <main>` lists it under that line; a sixth
     accept into one main is not refused (planned stories are uncapped).
Part 6, journey cleanup (`test/journeys/story-board-cleanup.test.js`): a messy fixture (area mains, merged-not-moved
  stories, report steps) → one sweep round proposes outcome mains and moves; an apply file of the owner's picks →
  `story check` clean; a declined proposal leaves its story where it was.
Rules (unit): main states; the writer table; typing patterns; fact-line parsing; cap counting; config refuses 0.
Test files: `test/journeys/story-check.test.js`, `test/story-invariants.test.js`,
  `test/journeys/story-types.test.js`, `test/story-migration-types.test.js`,
  `test/journeys/story-facts-by-tool.test.js`, `test/journeys/story-whole-text.test.js`,
  `test/journeys/story-merge-sweep.test.js`, `test/journeys/story-board-cleanup.test.js`; updated:
  `test/journeys/sweep.test.js` (the cap rule).
The real run: `trickster update` on a real list's copy, the cleanup round through Claude Code, `story check` clean.

## Status

Specced 28-11: the owner's Q&A rounds and decisions on #313's log, the 28-11 audit; spec review 28-11 (CHANGES, 5
gaps) applied. Parts 5 and 6 wait for the board sweep (#283). Part 1 tests first: commit "Tests first: #313 part 1
story check (failing)", then "Tests first: #313 part 1 snapshot instead of base (failing)" (owner 28-11: `--new`
against the last check's snapshot and the local merge gate replace `--base` and CI).
Part 1 built 28-11 (`scripts/story/check-invariants.js`; `trickster merge` runs it before its lane gate): `--new`
reads the snapshot but never saves it, so a refused merge stays refused until the break is fixed or a plain check
records it; invariant 7 counts today's `stories.caps.openPerMain` until part 5; a `--force` on a field no fact decided
now leaves a forced fact too. Owner 28-11 (no snapshot): with no snapshot yet the merge gate saves today's breaks as
the snapshot and passes; session start (`story orchestrate`, run by the welcome hook) runs the check, saves the
snapshot and shows the count in Needs you, never a block. Review 28-11 (CHANGES): "blocks only breaks the merge adds"
is the merging PR's own stories, never board-wide drift; the snapshot is refreshed after each merge; invariant 5
stays out of the gate until part 2.
Split (owner 28-11): the old story becomes a main (its "Done when" kept) holding the new child; over the mains cap
the split still happens and `story check` lists it in Needs you. No open questions.
Part 2 tests first: commit "Tests first: #313 part 2 typed steps, logs, migration (failing)" (22 failing).
Part 2 built 28-11 (`scripts/story/log-types.js`, `scripts/story/migrate-types.js`): `kind` stays beside `type` (a
proposal's is `later`); a report needs `role` and `verdict`, its `sha` comes with part 3's fact lines; a tool's report
text without an agent's verdict is a `note` of kind report; an old `moved-in` entry has `from: null`; a decision or
report whose fields can't be filled is `imported`; an idea step becomes an Inbox item and the step `parked` naming it;
a cap-queued Inbox item returns to To do with a `triaged` accept fact naming the cap; a Done story over 10 open steps
is not split (story check names it); the update backs the list up as `stories.json.before-types.bak`.
Review 28-11 (APPROVED); owner 28-11: these choices are accepted as built (a report needs `role` and `verdict`; an old
`moved-in` has `from: null`; a Done story is not split; the `.before-types.bak` backup), and so is the migration's
split of #64, #84 and #313 into mains. `stories.caps.openPerMain` stays until part 5, whose `REPAIRS` step removes it.
Part 3 tests first: commit "Tests first: #313 part 3 facts by tools (failing)" (7 failing). Part 3 built 29-11 (`scripts/story/fact-lines.js`,
`facts.js` `handProblem`/`stamp`, the agent-stop hook): `via` is top-level and stamped on every fact the store writes (`hook` for
the hook, `tool` for the rest, `forced` for `--force` and `set --force`); a core kind typed by hand is refused naming its tool
(`story fact <id> <kind> --force "<reason>"` repairs, main conversation only), an extension kind stays allowed by hand (owner
29-11); the hook writes `tests-written`, `built` and `approved` from the fact and verdict lines (a bad line: one `finding`, `sha`
`none` when it names no commit), `approved` and the report entry from `verdict:`; with no such line the first line (`DONE`,
`APPROVED`) still gives `built` and `approved`, so older reports keep working; `trickster ship` records `pr` and `shipped`; Codex
collect records via `tool`. The retro's gathered.json lists the forced facts. Old tests that typed a core fact switched to
`--force`, assertions unchanged. Fix round 1 (29-11): the `fact-guard` PreToolUse hook refuses a subagent's `story fact … --force`
and its `look-ok` (the owner's, allowed by hand); Light mode records `tests-written` and `built` through the check
(`scripts/checks/tool-facts.js`), never forced.
Part 4 tests first: commit "Tests first: #345 whole step text (failing)" (4 failing: whole storage, tick keeps it, `story show` shortening, panel row shortening).
Part 4 built (#345): `makeStep` stores the text whole (up to 2000 code points; 2001 refused with its length); `clip` cuts on code points; `story show` and the panel row shorten with `clip` at 200, `show --full` prints it whole; the dashboard's add-step limit is 2000 code points. Changed old tests: `story-management-mains.test.js` and `story-management-rules.test.js` (the 120 cut and `details` copy), `dashboard-part4.test.js` and `dashboard-part4-actions.test.js` (the add input's `maxlength` and refusal text).
Part 5 tests first: commit "Tests first: #346 merge path and caps (failing)" (14 failing). Part 5 built 29-11
(`sync.js`, `mains.js`, `store.js`, `inbox.js`, `migrations.js`): a merge is Done at once, open steps never hold it
(`closedBy.by` "merge" is exempt from the open-steps rule): a `stage-move` and a `fact` entry, and one `proposal`
entry (exit `step-home`) listing every open step, clipped to 160 characters each and 2000 in all, so Needs you asks once;
a part story's merge moves the link to its latest unmerged `pr` fact; a merge an older version left pending
(`pendingMerge`) is applied at the next reconcile. Away picks (decision on #346): a cap fact is a `capped` fact with
`data.cap` `inFlightPerMain` or `inFlight`; in flight is Tests, Build, Checks (Your look is not); a start is an
`agent-started` or `codex-started` fact through `store.record`, which writes the `capped` fact instead when a cap
holds (the story stays in To do; the CLI says so); planned stories are uncapped everywhere (add, `--parent`, triage
accept, main merge, the dashboard's menus, which show "n/2 in flight", amber when reached); triage `--moves <n>` (1-based,
within the main's Done when) is stored as `moves`, `story show <main>` lists its stories per line; invariant 7 counts
in-flight stories; `stories.caps.openPerMain` is still accepted by the schema and removed by the `REPAIRS` step with its one line.
Part 5 fix round 1 (owner 29-11): the start hook (`agents-status.js`) refuses a builder or test-writer start over
`inFlightPerMain` or `inFlight`, naming the cap, the stories in flight and where to raise it (`stories.caps` in
`trickster.config.json`), and leaves the `capped` fact; `store.record` checks the cap and appends the start under the
list's lock on the list as the facts already written leave it, so two starts at once never both pass; this repo sets
`inFlightPerMain` 3 and `inFlight` 6 (the product defaults stay 2 and 4).
Part 6 (#347) tests first: commit "Tests first: #347 merged parts stay open, cut steps repaired (failing)" (2 failing):
invariant 1 leaves an open story whose merged PR is a part (`link.part`) clean; a `REPAIRS` state step gives a step
stored cut by the old step migration its whole text back from `details` (open, done and resolved steps). Built:
`check-invariants.js` skips invariant 1 for `link.part`; the cut-steps repair is the last `REPAIRS` state step.
