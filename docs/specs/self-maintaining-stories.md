<!-- template: spec -->
# Feature spec: self-maintaining stories (story #313; typed steps and log, tool-written facts, invariants checked)

Feature: the story list keeps itself true: outcome mains, typed steps and log, facts only from tools, eight
  invariants checked by `trickster story check`, one migration and one cleanup sweep.
Targets: none (no screen change).
Goal: the list drifts from the truth unseen. A 28-11 audit (149 stories) found merged stories not Done, 17 Done
  without a merge record, stale needs-you lines, 29 report steps, 69% of steps cut at 120 characters, 23% of a day's
  facts written by hand; a main read 4/4 done yet held 5 open stories and could not retire.
Who: the owner, the orchestrator and agents, hooks and tools, CI and session start (the check).
Flow:
  1. Model. A main story is an outcome: a title and its own "Done when" (1-`stories.doneWhenMax` lines), not an area
     or a release. Releases are milestones (`milestone`, as today); areas are labels (`labels`, no stage, no cap). A
     story sits under a main only if finishing it ticks or advances one of the main's "Done when" lines and it is one
     PR in size; else it stays loose (no main) or proposes a new main. Triage names and stores the line it moves;
     the main shows its stories per line.
  2. A main's cycle: `proposed` → `active` (owner accepts) → `done` when every "Done when" line holds and the owner
     confirms; its open children then go through the sweep (a new main, loose, or `wont-do`), never stranded; then
     `retired` (kept, read-only).
  3. Caps limit work in progress only: 2 per main and 4 across all mains (Settings); a story counts while in Tests,
     Build, Review or Checks.
     Planned stories (To do) are unlimited, ranked and always visible. A story held by a cap waits in To do with a
     fact naming the cap; the cap-queued Inbox item goes away: nothing hides in the Inbox for capacity.
  4. Steps are typed: `todo` (one thing, at most one PR), `question` (asks the owner; its answer clears the needs-you
     line), `parked` (moved to #x). Reports, findings and plans are never steps: they are log entries. The 11th open
     step on a story is refused, naming the way out (split the story or park a step); the 30-step cap goes.
  5. Log entries are typed (Spec values), each with required fields and named writers; a write missing a field or
     by a writer not allowed for its type is refused, naming the right command.
  6. Facts come only from tools and hooks: ship, merge, the watcher, and the agent-stop hook, which writes the agent
     facts (`tests-written`, `built`, `approved`) from the agent's report and the reviewer's verdict. `trickster story
     fact` typed by hand is refused; the owner alone may pass `--force "<reason>"`, recorded as a `forced` fact.
  7. Step text is stored whole, up to 2000 characters; a longer text is refused with its length, never cut, never
     split into `details`. Readers that need one line shorten on display with "…"; the store never does.
  8. `trickster story check` reads the list, facts, git and `gh` (when present), and prints each broken invariant
     with the story, cause and fix command. It never writes. Session start runs it and offers fixes. In CI a pull
     request fails only for invariants it breaks compared with its base. Without `gh`, invariant 8 is skipped and
     the output says so.
  9. At a story's merge: the story goes Done (stage-move and fact entries), its needs-you lines clear, a part story's
     link moves to its next open PR, and each leftover open step gets a proposed home (a new story, another open
     story, or `wont-do`), asked as one Needs-you question. No full board sweep at merge (the board sweep's rule).
  10. Migration (one time, `trickster update`): every step and log entry gets a type; anything the rules cannot type
      becomes `imported`, its text kept whole; then one sweep proposes outcome mains and the moves of every story
      under them, asked in one owner round.
Who can do what: the owner accepts, confirms and retires mains, answers questions and the cleanup round, and alone
  may `--force` a fact. Writers per type: Spec values. Agents tick steps of their own story only. Anyone may run
  `story check`; only its offered fixes write, each through its own command.
Created / changed: `stories.json` FORMAT 3 (step and log `type`; main `state`, `doneWhen`; story `moves`; `labels`);
  `MIGRATIONS` `to: 3`; `scripts/story/check-invariants.js` (new); facts.js writer gate; steps.js; sync.js merge path;
  inbox.js (no cap-queued item); the agent-stop hook; `story log`/`show --full` print every entry; config.js SCHEMA
  and DEFAULTS gain `stories.caps.inFlight` (optional integer >= 1; no migration step).
Ends / cleanup: nothing is deleted; retired mains and `imported` entries stay readable. Worktrees on merged-PR
  branches are named by invariant 8 and removed through `project-cleanup`.
Settings: `stories.caps.openPerMain` (default 2, was 5; stories in Tests, Build, Review or Checks under one main),
  `stories.caps.inFlight` (new, default 4; the same stages across all mains), `stories.caps.mains` (7, active mains),
  `stories.doneWhenMax` (5, also for a main).
Notifications: none. Session start and CI print the check (clean: one line "story check: clean"); the merge's
  step-home question shows in Needs you.
Touches: `story-management.md` (mains, steps, log kinds, caps, the 120 limit: superseded here); the board sweep
  (#283); `needs-you.js`; sync.js `applyFact`, restore.js; dashboard readers (`lifecycle.js`, `board.js`, `inbox.js`,
  `lanes.js` caps); the agent-stop hook; orchestrate and triage skills; the CI workflow.
Reuse: orchestrate.js `--fix` (invariants 1-3); the `--force` gate (facts.js `forcedProblem`, `typed-set.js`);
  `migrate-steps.js` `REPORT`/`IDEA`; `sweep.js`, `sweep-apply.js` (#283); `resolve.js` `moved`; `mains.js`.
Not included: auto-closing or auto-retiring anything; a main under a main; issue sync beyond today's intake;
  rewriting `imported` text; a full sweep at merge; a Board redesign.
Open questions: none.

## Spec values

Step types (field `type`, required; at most 10 open per story; text 1-2000 characters):
- `todo`: `text`, `pr` (optional, one number), `done`, `doneBy`, `doneAt`. Writer: owner or orchestrator.
- `question`: `text`, `answer` (null until answered); an answer clears the needs-you line. Writer: orchestrator;
  answered by the owner.
- `parked`: `text`, `story` (the id it moved to). Writer: orchestrator.

Log types (field `type`, required, with `at` and `by` on every entry):
- `stage-move`: `from`, `to`, `why`. Writer: the hook or the merge tool only.
- `fact`: `kind`, `by` (the tool). Writer: tools and hooks only; a hand fact is refused.
- `report`: `role`, `verdict` (APPROVED | CHANGES | BLOCKED | DONE), `sha`. Writer: the agent-stop hook.
- `decision`: `text`, `source` (a reference to the owner's message). Writer: the orchestrator, the owner's words.
- `finding`: `text`, `pr` or `sha`. Writer: any agent; read by retro, not the Board.
- `note`: `text`. Writer: anyone; no Board effect.
- `imported`: `text` and the old `kind` and `by` kept. Writer: the migration only.

Story field `moves`: the index of the main's "Done when" line it moves, set by triage; null for a loose story.

Invariants (`trickster story check`, exit 1 when any breaks; `--base <ref>` reports only those new against the
base, CI's mode; `--json` for scripts):
1. A story with a merged linked PR is Done, or its link has moved to the next open PR.
2. Done implies a merged record (a `pr` fact and a `merged` fact), not only a stage.
3. A needs-you line clears when its cause changes (PR merged, story Done, step answered or resolved).
4. Open steps per story <= 10, each a `todo` for one PR; reports go to the log.
5. Stored step text is whole (no silent cut).
6. Agent facts (lifecycle, `tests-written`, `built`, `approved`) come only from the hook, never by hand.
7. A story waiting because of a cap is in To do and carries a fact naming the cap.
8. Every `link.pr` is a non-closed PR in `gh`; its worktree is removed after the merge. Skipped, and said so,
   without `gh`.

Main states: `proposed` | `active` | `done` | `retired`; facts `main-proposed`, `main-accepted`, `main-done`,
  `main-retired` (the last exists today). A `done` main needs each "Done when" line held and the owner's
  confirmation; `retired` needs no open child.

Migration typing (per entry, first match wins, text and date kept): a step matching `REPORT` → log `report`; matching
  `IDEA` → `parked` or an Inbox item as the sweep proposes; other open steps → `todo`; a step that is a question to
  the owner (`?` at its end and `needs` set) → `question`; log kinds `report`, `decision`, `note` keep their name
  when their fields can be filled, else `imported`; `later`, `moved-in`, `auto:` lines and everything else →
  `imported`. A step whose `details` begins with its `text` gets the whole `details` back as `text`. Today's
  cap-queued Inbox items return to To do under their main with a cap fact.

Build order (each part one PR, its own tests-first commit):
1. Invariant checker and readable log. `story check` with the 8 invariants, read-only; session start runs it; CI
   runs it `--base`. `story log` and `story show --full` print every log entry, also on an Inbox item (today they
   print none there). Done when: each invariant reports its broken stories with a fix command on a fixture; a clean
   list prints one line and exits 0; CI fails a PR only for an invariant it newly breaks; an Inbox item's entries
   all print.
2. Types and migration. FORMAT 3: step and log `type`, required fields, writers refused by type, the 10-step limit;
   the `to: 3` step. Done when: every write path stores a type; a write missing a field is refused by name; the
   migration types every entry of a real list copy, unknown ones `imported`, no text lost, twice without a change.
3. Facts by tools. The agent-stop hook writes agent facts from the report; `story fact` by hand refused except the
   owner's `--force "<reason>"`. Done when: a hand fact of any kind is refused naming the tool that writes it; the
   owner's forced fact is stored with its reason; an agent cannot force.
4. Whole text. steps.js stores the whole text up to 2000 characters; readers shorten on display. Done when: a
   2000-character step reads back whole, 2001 is refused with its length; invariant 5 is clean on the migrated copy.
5. Merge and caps. The merge path (Flow 9); caps count Tests, Build, Review, Checks; `moves` stored by triage. Done
   when: a merge leaves invariants 1-3 clean and asks one step-home question; a story over the cap stays in To do
   with a cap fact; a main lists its stories per "Done when" line.
6. One-time board cleanup. The migration's sweep proposes outcome mains and every move; the owner answers in one
   round; `sweep apply` writes it. Done when: after the round, `story check` is clean on the real list and every
   open story sits under an `active` main or is loose with a reason.

## Test plan

Journeys run the CLI in a temp project with spaces and non-ASCII letters in its path; `gh` is faked.

Part 1, journey `story check` (`test/journeys/story-check.test.js`):
  1. A fixture breaking each invariant once → 8 lines, each naming the story, the cause and its fix command; exit 1.
  2. A clean fixture → "story check: clean", exit 0; the store's bytes unchanged after either run.
  3. No `gh` on `PATH` → invariant 8 reported as skipped with the reason, the other 7 still run.
  4. `--base`: a break present on the base → exit 0; a new break → exit 1 naming it. `--json` → the same as data.
  5. An Inbox item with 4 `decision` entries → `story log` and `story show --full` print all 4.
Part 1, rules (`test/story-invariants.test.js`): each invariant's pure function on its edge (a part story with its
  link on the next PR is clean; a Done story with `--no-pr` resolution is clean; exactly 10 open steps is clean).
Part 2, journey types (`test/journeys/story-types.test.js`):
  1. `story step` → a `todo`; a `question` step → a needs-you line; answering it → the line is gone.
  2. Refused: a `report` without `verdict`, a `stage-move` written by a person, a `decision` without `source`, the
     11th open step (naming split or park) → each refused by name; nothing written.
  3. An agent (`TRICKSTER_AGENT` set) writing a `decision` → refused.
Part 2, migration (`test/story-migration-types.test.js`): each old step and log shape → typed, the rest `imported`
  with text, date and `by` kept; counts equal; a cap-queued Inbox item → To do with a cap fact; a rerun is a no-op.
Part 3, journey facts (`test/journeys/story-facts-by-tool.test.js`):
  1. `story fact <id> merged` and `story fact <id> approved` by hand → refused naming the tool; nothing written.
  2. The owner's `--force "<reason>"` → a `forced` fact with the reason; an agent's `--force` → refused.
  3. The agent-stop hook with a reviewer's APPROVED report → one `approved` fact and one `report` entry.
Part 4, journey whole text (`test/journeys/story-whole-text.test.js`): a 2000-character non-ASCII step reads back
  whole in `story show`; 2001 characters → refused with its length; a migrated cut step gets its `details` back;
  the Board's step reader shows one line ending "…".
Part 5, journey merge and caps (`test/journeys/story-merge-sweep.test.js`):
  1. A fake merge with two open steps → Done, `stage-move` and `merged` entries, old needs-you lines gone, one
     Needs-you question proposing a home for each step.
  2. A part story's merge with a part open → its link moves to the next PR; invariant 1 clean.
  3. Two stories in Build/Review under one main, a third starts → it stays in To do, ranked, with a cap fact naming
     `openPerMain`; four in flight across mains, a fifth → To do with a fact naming `inFlight`; no Inbox item.
  4. Race: two merges for stories under one main at the same second → both Done, one locked write each, no lost fact.
  5. Triage accepts a story on line 2 of a main → `moves` 2; `story show <main>` lists it under that line.
Part 6, journey cleanup (`test/journeys/story-board-cleanup.test.js`): a messy fixture (area mains, merged-not-moved
  stories, report steps) → one sweep round proposes outcome mains and moves; an apply file of the owner's picks →
  `story check` clean; a declined proposal leaves its story where it was.
Rules (unit): main states; the writer table; typing patterns; cap counting; config refuses `inFlight` 0.
Test files: `test/journeys/story-check.test.js`, `test/story-invariants.test.js`,
  `test/journeys/story-types.test.js`, `test/story-migration-types.test.js`,
  `test/journeys/story-facts-by-tool.test.js`, `test/journeys/story-whole-text.test.js`,
  `test/journeys/story-merge-sweep.test.js`, `test/journeys/story-board-cleanup.test.js`.
The real run: `trickster update` on a real list's copy, the cleanup round through Claude Code, `story check` clean.

## Status

Specced 28-11: the owner's 3 Q&A rounds on #313's log, the overall cap and readable log (owner 28-11), the 28-11
audit. Parts 5 and 6 wait for the board sweep (#283). Next: spec review, part 1's tests first. No open questions.
