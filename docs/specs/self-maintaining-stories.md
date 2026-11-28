<!-- template: spec -->
# Feature spec: self-maintaining stories (story #313; typed steps and log, tool-written facts, invariants checked)

Feature: the story list keeps itself true. A main story is an outcome with its own "Done when"; steps and log
  entries carry a type with required fields; facts come only from tools and hooks; `trickster story check` proves
  eight invariants at session start and in CI; one migration types the history and one sweep cleans the board.
Targets: none (no screen change; the Board reads the new fields through its existing readers).
Goal: the list drifts from the truth unseen. A 28-11 audit (149 stories) found merged stories not Done, 17 Done
  without a merge record, stale needs-you lines, 29 report steps, 69% of steps cut at 120 characters, 23% of a day's
  facts written by hand.
Who: the owner, the orchestrator and agents, hooks and tools, CI and session start (the check).
Flow:
  1. Model. A main story is an outcome: a title and its own "Done when" (1-`stories.doneWhenMax` lines), not an area
     or a release. Releases are milestones (`milestone` field, as today); areas are labels (`labels`, free words, no
     stage, no cap). A story fits under a main only if it moves one of the main's "Done when" lines and is one PR in
     size; triage and the sweep refuse or re-home a story that does not (a bigger one is split first).
  2. A main's cycle: `proposed` (by the sweep or the orchestrator; owner accepts or declines) → `active` (owner
     accepted) → `done` when each of its "Done when" lines holds and the owner confirms; its still-open children are
     re-homed through the sweep (another main, the Inbox, or `wont-do`); then `retired` (kept, read-only).
  3. Caps limit work in progress only: `stories.caps.openPerMain` counts a main's stories in flight; planned stories
     (To do) are unlimited and stay visible under their main. A story over the cap waits in To do, not the Inbox.
  4. Steps are typed: `todo` (a to-do for one PR), `question` (asks the owner; its answer clears the needs-you line),
     `parked` (moved to another story). Reports, findings and lessons are never steps: they are log entries.
  5. Log entries are typed: `stage-move`, `fact`, `report`, `decision`, `finding`, `note`, and `imported` (history
     from before this change). Each type has required fields and named writers (Spec values); a write with a
     missing field or by a writer not allowed for its type is refused, naming the right command.
  6. Facts come only from tools and hooks. `trickster story fact` typed by hand (the owner or the main
     conversation) is refused; the owner alone may pass `--force "<reason>"`, recorded as a `forced` fact (today's
     gate, widened to every kind). A fact the hook already wrote is never written again by hand.
  7. Step text is stored whole: no 120-character cut, no silent `details` split. Readers that need one line shorten
     on display with "…"; the store never does.
  8. `trickster story check` reads the list, facts, git and `gh` (when present), and prints each broken invariant
     with the story, cause and fix command. It never writes. Session start runs it and offers fixes; CI runs it.
  9. At merge, the merge tool moves the story Done with its stage-move and fact entries, clears its needs-you lines,
     moves a part story's link to its next open PR, and runs the sweep's checks for that story's main (its "Done
     when" lines, its open children); proposals wait for the next attended sweep.
  10. Migration (one time, `trickster update`): every step and log entry gets a type; anything the rules cannot type
      becomes `imported` with its text kept; then one sweep proposes outcome mains and the moves of every story under
      them, asked in one owner round.
Who can do what: the owner accepts, declines, confirms and retires mains, answers questions, confirms the cleanup
  round, and alone may `--force` a fact (with a reason). The orchestrator writes `todo`, `question`, `parked` steps
  and `decision` entries (the owner's words with their source). Agents write `report` (through the SubagentStop hook),
  `finding` and `note`; they tick steps of their own story only. Hooks and tools write `fact` and `stage-move`; no
  person does. Anyone may read and run `story check`; only its offered fixes write, each through its own command.
Created / changed: `stories.json` FORMAT 3 (step and log `type`; main `state`, `doneWhen`; `labels`); `MIGRATIONS`
  `to: 3`; `scripts/story/check-invariants.js` (new); facts.js writer gate; steps.js; sync.js merge path.
Ends / cleanup: nothing is deleted; retired mains and `imported` entries stay readable. Worktrees on merged-PR
  branches are named by invariant 8 and removed through `project-cleanup`.
Settings: `stories.caps.openPerMain` (5, now in-flight stories only), `stories.caps.mains` (7, active mains),
  `stories.doneWhenMax` (5, also for a main). No new key.
Notifications: none. Session start prints the check's broken invariants (none: one line "story check: clean");
  CI's job log shows the same text.
Touches: `story-management.md` (mains, steps, log kinds, caps, the 120 limit: superseded here); the board sweep
  (#283); `needs-you.js`; sync.js `applyFact`, restore.js; dashboard readers (`lifecycle.js`, `board.js`); the
  SubagentStop hook; orchestrate and triage skills; the CI workflow.
Reuse: orchestrate.js `--fix` (invariants 1-3); the `--force` gate (facts.js `forcedProblem`, `typed-set.js`);
  `migrate-steps.js` `REPORT`/`IDEA`; `sweep.js`, `sweep-apply.js` (#283); `resolve.js` `moved`; `mains.js`.
Not included: auto-closing or auto-retiring anything; a main under a main; issue sync beyond today's intake;
  rewriting `imported` text; a Board redesign.
Open questions: listed at the end of `## Status` for the owner.

## Spec values

Step types (field `type`, required):
- `todo`: `text` (whole), `pr` (optional, one number), `done`, `doneBy`, `doneAt`. Writer: owner or orchestrator.
- `question`: `text`, `answer` (null until answered); an answer clears the needs-you line. Writer: orchestrator;
  answered by the owner.
- `parked`: `text`, `story` (the id it moved to). Writer: orchestrator.

Log types (field `type`, required, with `at` and `by` on every entry):
- `stage-move`: `from`, `to`, `why`. Writer: the hook or the merge tool only.
- `fact`: `kind`, `by` (the tool). Writer: tools only; a hand fact is refused.
- `report`: `role`, `verdict` (APPROVED | CHANGES | BLOCKED | DONE), `sha`. Writer: an agent, through the hook.
- `decision`: `text`, `source` (a reference to the owner's message). Writer: the orchestrator, the owner's words.
- `finding`: `text`, `pr` or `sha`. Writer: any agent; read by retro, not the Board.
- `note`: `text`. Writer: anyone; no Board effect.
- `imported`: `text` and the old `kind` and `by` kept. Writer: the migration only.

Invariants (`trickster story check`, exit 1 when any breaks; `--json` for scripts):
1. A story with a merged linked PR is Done, or its link has moved to the next open PR.
2. Done implies a merged record (a `pr` fact and a `merged` fact), not only a stage.
3. A needs-you line clears when its cause changes (PR merged, story Done, step answered or resolved).
4. Open steps per story <= 10, each a `todo` for one PR; reports go to the log.
5. Stored step text is whole (no silent 120-character cut).
6. Agent lifecycle facts come only from the hook, never by hand.
7. A story waiting because of a cap carries a fact naming the cap.
8. Every `link.pr` is a non-closed PR in `gh`; its worktree is removed after the merge.

Main states: `proposed` | `active` | `done` | `retired`; facts `main-proposed`, `main-accepted`, `main-done`,
  `main-retired` (the last exists today). A `done` main needs each "Done when" line marked held and the owner's
  confirmation; `retired` needs no open child.

Migration typing (per entry, first match wins, text and date kept): a step matching `REPORT` → log `report`; matching
  `IDEA` → `parked` or an Inbox item as the sweep proposes; other open steps → `todo`; a step that is a question to
  the owner (`?` at its end and `needs` set) → `question`; log kinds `report`, `decision`, `note` keep their name
  when their fields can be filled, else `imported`; `later`, `moved-in`, `auto:` lines and everything else →
  `imported`. A step whose `details` begins with its `text` gets the whole `details` back as `text`.

Build order (each part one PR, its own tests-first commit):
1. Invariant checker. `story check` with the 8 invariants, read-only; session start runs it; CI runs it.
   Done when: each invariant reports its broken stories with a fix command on a fixture; a clean list prints one
   line and exits 0; CI fails a pull request whose list breaks one.
2. Types and migration. FORMAT 3: step and log `type`, required fields, writers refused by type; the `to: 3` step.
   Done when: every write path stores a type; a write missing a field is refused by name; the migration types every
   entry of a real list copy, unknown ones `imported`, no text lost, twice without a change.
3. Facts by tools. `story fact` by hand refused except the owner's `--force "<reason>"`; agent lifecycle facts only
   from the hook. Done when: a hand fact of any kind is refused naming the tool that writes it; the owner's forced
   fact is stored with its reason; an agent cannot force.
4. Whole text. steps.js stores the whole text; readers shorten on display. Done when: a 300-character step reads back
   whole; the migration restores cut steps from their `details`; invariant 5 is clean on the migrated copy.
5. Sweep at merge and the caps change. The merge path (Flow 9); caps count in-flight stories only. Done when: a merge
   leaves invariants 1-3 clean for its story; a sixth planned story under a full main stays in To do with a cap fact;
   a main whose "Done when" lines all hold is proposed `done`.
6. One-time board cleanup. The migration's sweep proposes outcome mains and every move; the owner answers in one
   round; `sweep apply` writes it. Done when: after the round, `story check` is clean on the real list and every
   open story sits under an `active` main or in the Inbox.

## Test plan

Journeys run the CLI in a temp project with spaces and non-ASCII letters in its path; `gh` is faked.

Part 1, journey `story check` (`test/journeys/story-check.test.js`):
  1. A fixture breaking each invariant once → 8 lines, each naming the story, the cause and its fix command; exit 1.
  2. A clean fixture → "story check: clean", exit 0; the store's bytes unchanged after either run.
  3. No `gh` on `PATH` → invariant 8 reported as skipped with the reason, the other 7 still run.
  4. `--json` → the same findings as data.
Part 1, rules (`test/story-invariants.test.js`): each invariant's pure function on its edge (a part story with its
  link on the next PR is clean; a Done story with `--no-pr` resolution is clean; exactly 10 open steps is clean).
Part 2, journey types (`test/journeys/story-types.test.js`):
  1. `story step` → a `todo`; a `question` step → a needs-you line; answering it → the line is gone.
  2. Refused: a `report` entry without `verdict`, a `stage-move` written by a person, a `decision` without `source`
     → each refused naming the missing field or the right writer; nothing written.
  3. An agent (`TRICKSTER_AGENT` set) writing a `decision` → refused.
Part 2, migration (`test/story-migration-types.test.js`): a fixture with each old step and log shape (agent prefixes,
  date-led, `auto:`, `later`, `moved-in`, free text) → every entry typed, the untypeable ones `imported` with text,
  date and `by` kept; entry count before = after; a second run changes nothing; the `MIGRATIONS` step's own test.
Part 3, journey facts (`test/journeys/story-facts-by-tool.test.js`):
  1. `story fact <id> merged` by hand → refused naming the tool; nothing written.
  2. The owner's `--force "<reason>"` → a `forced` fact with the reason; an agent's `--force` → refused.
  3. The hook's `agent-started` → stored once; the same fact typed by hand → refused.
Part 4, journey whole text (`test/journeys/story-whole-text.test.js`): a 300-character step reads back whole in
  `story show`; a non-ASCII step keeps every character; a migrated cut step gets its `details` back; the Board's
  step reader shows one line ending "…".
Part 5, journey merge and caps (`test/journeys/story-merge-sweep.test.js`):
  1. A fake merge of a story's PR → Done, a `stage-move` and a `merged` fact entry, its needs-you lines gone.
  2. A part story's merge with a part open → its link moves to the next PR; invariant 1 clean.
  3. Five stories in flight under one main, a sixth added → To do with a cap fact; it stays visible under the main.
  4. Race: two merges for stories under one main at the same second → both Done, one locked write each, no lost fact.
  5. A main whose "Done when" lines all hold → proposed `done`, not done until the owner confirms.
Part 6, journey cleanup (`test/journeys/story-board-cleanup.test.js`): a messy fixture (area mains, merged-not-moved
  stories, report steps) → one sweep round proposes outcome mains and moves; an apply file of the owner's picks →
  `story check` clean; a declined proposal leaves its story where it was.
Rules (unit): main states and refusals; the writer table; typing patterns; cap counting. Test files: `test/journeys/story-check.test.js`, `test/story-invariants.test.js`,
  `test/journeys/story-types.test.js`, `test/story-migration-types.test.js`,
  `test/journeys/story-facts-by-tool.test.js`, `test/journeys/story-whole-text.test.js`,
  `test/journeys/story-merge-sweep.test.js`, `test/journeys/story-board-cleanup.test.js`.
The real run: `trickster update` on a copy of a real list, the cleanup round through Claude Code, then `story check`
  clean at the next session start.

## Status

Drafted 28-11 from the owner's direction on #313, the 28-11 story audit and the current story-management spec; no Q&A
round yet. Depends on the board sweep (#283), whose spec and code are not on main yet: parts 5 and 6 wait for it.
Next: the owner's Q&A on the open questions below, then the spec review, then part 1's tests first.

Open questions (for the owner; not settled by the inputs):
1. Flow 9 runs sweep checks at merge, but the board sweep spec says "never after a merge on its own". Which wins:
   only the merged story's own checks at merge, or a full sweep?
2. Which stages count as "in flight" for the cap (Spec, Build, Review, Merge?), and does the cap-queued Inbox item
   (today's `inbox.js` path) go away in favour of To do?
3. Which writers count as "tools" for facts: is the test-writer's `tests-written --by builder|test-writer` through
   the CLI a tool, or must every fact come from a hook or a script?
4. Should a story store which main "Done when" line it moves (a field), or is that only checked at triage?
5. `story check` in CI: fail the pull request on any broken invariant, or only on ones the pull request introduced?
   And without `gh` (offline session start), skip invariant 8 or fail?
6. Invariant 4: refuse the 11th open step at write time, or only report it? (Today's 30-step cap stays or goes?)
7. Whole text: is there still an upper bound on a step (today's 2000-character `details` limit)?
