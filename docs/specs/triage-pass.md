<!-- template: spec v4 -->
# Triage that keeps up: a home for every story, and list stories that empty themselves (story #713)

Feature: every untreated story gets a home cheaply (a track, a main story, a step of an open story, a duplicate, or closed), and the notes collected in
  list stories (punch lists, session problems) become part of related work or of small fix stories.
Goal: the owner, 12-12: work does not pile up, and the orchestrator carries the managing and planning at low cost. Measured 12-12 on this repository: 184 open
  stories, 113 in the Inbox, 94 with neither a track nor a main story; the sweep shows 4 a time and proposes a home only when the text names a story.
  Nineteen list stories hold 180 open notes; nothing proposes work from them, and 40 of the 180 name a file.
Who: the owner of any project (approves one list per batch); the main conversation (homes, applies); one cheap agent (reads the pile at Batch done).
Flow:
  1. Someone files an idea. The command prints up to 3 likely homes from the code, without a model call. The main conversation places it in the same turn.
  2. A story gets its spec. The open notes about its files are offered in that Q&A round; the picked ones become part of it.
  3. The batch ends. One command writes the pile to a file; one cheap agent reads that file and answers with a proposal per story and per note.
  4. The main conversation applies the homes and says one line. Closing, duplicates, steps and new fix stories are shown as one numbered list.
  5. The owner approves all, all but the numbers they name, or none. One command applies it.
Who can do what: a home (track, main story): the main conversation, unasked. Closing, a duplicate, a step of another story, a new fix story: after the owner's
  yes. An agent: proposals only, refused as today.
Created / changed: a story's `homed` mark; on a list note `files`, `closed`; one pass file under `.trickster/triage/`; nothing closes before the owner's yes.
Ends / cleanup: a note closes when its work takes it or the owner closes it; a list story with no open note is Done; the last 5 pass files are kept.
Settings: `work.profiles.<name>.triage` (value 13), per clone.
Notifications: none of their own; one line at filing, one at Batch done, the count in `story status`.
Reuse: `scripts/story/inbox.js` `triage` (the exits), `scripts/story/sweep-apply.js` (one locked write, `updatedAt` check, names what it dropped),
  `scripts/story/retro-log.js` `openProblems` and `close` (the `closed` mark on a log entry as the model for notes), `scripts/story/tracks.js` `write`,
  `scripts/story/migrate-steps.js` `AGENT_REPORT`. New: the likely-home function; none exists (searched `similar`, `duplicate`, `home` under `scripts/story`).
Not included: closing anything without the owner; reading code for every story in the pass (only its proposals to close name a proof); moving a story that already
  has a home; the gain and aim of a story (#855 proposes them in the same answer); ranking (#855); a dashboard page for triage; the Windows CI look at Batch done (#788).
Open questions: value 2 (does a home take a story out of the Inbox), value 10 (how many fix stories a batch), value 12 (the first run over today's pile).

## Use cases

- The owner wants a new idea to land where it belongs when they say it mid-batch → Spec value 1
- The owner wants no question for a plain home when a story is filed → Spec value 2
- The owner wants one list to approve when a batch ends → Spec value 6
- The owner wants already built stories off the board when nobody noticed they were built → Spec value 7
- The owner wants the same gap filed three times to be one story when they plan → Spec value 7
- The owner wants to see what a punch list holds when they open it → Spec value 8
- The owner wants small leftovers fixed with the work that opens the same files when a story gets its spec → Spec value 9
- The owner wants the rest of the leftovers to become work when a batch ends → Spec value 10
- The owner wants a wrong home put right when they see it in the line → Spec value 11
- The owner wants triage to cost little when the pile is large → Spec value 5
- The owner is away when a batch ends → Spec value 14
- A new project wants no triage noise when it has ten stories → Spec value 5
- A builder finds something small when it works on a story → Spec value 8

## User journeys

First and daily:
- 1. an idea is filed 2. its likely homes are printed 3. it is placed and one line says where → test: triage-filing
- 1. a batch ends 2. the pass file is answered 3. the homes are set, the list is shown 4. "all but 3 and 7" applies the rest → test: triage-pass
- 1. a story gets its spec 2. two notes on its files are offered 3. the picked one is closed as taken by that story → test: list-notes
Failure and recovery:
- 1. a story changed while the agent read 2. its proposal is dropped and named 3. the others apply → test: triage-pass
- 1. the agent's answer does not parse or names an unknown story 2. nothing is written 3. the line says what to run again → test: triage-pass-bad
Another person or machine: none: stories and lists live in the clone's own state, as today
Leaving and off:
- 1. the owner is away 2. the pass waits 3. the return report names it → test: triage-away
- 1. the knob is off 2. filing and Batch done are as today → test: triage-off

## Spec values

1. At filing, `trickster story idea` prints `Likely home: track <name> | #<id> (<title>) | looks like #<id> (<title>)`, at most 3, computed without a model: a story the text names, an
   open story or track whose stories name the same file, an open or recently merged story sharing most of the title's words. Nothing likely: no line.
2. A home is a track or a main story. The main conversation sets it unasked with `trickster story home <id> --track <track> | --main <id>` and says `#<id> (<title>): placed in <home>`.
   The story leaves the Inbox to To do: it is then accepted as work, not as a design; its spec round still comes before any build (#857).
3. Untreated means: an open story, not a main or a list story, not snoozed, on hold or started, with neither a track nor a main story; plus every open note of a list story.
4. The pass runs at Batch done, after `story batch done`, when anything is untreated. Never at session start, never after a merge. "triage" typed by the owner runs it at any time.
5. Cost: `trickster story triage pack` writes one file: a line per untreated story (id, title, the first 200 characters, its likely homes) and per note, the active tracks with their
   directions, the main stories. At most 150 lines, oldest first; the rest waits for the next pass and is counted. One agent on the cheapest model reads that file. Fewer than 5
   untreated: no agent, the main conversation answers itself.
6. The agent answers with one JSON line per item: `home`, `step`, `duplicate`, `close` or `keep`, with a reason of at most 15 words. `trickster story triage check <file>` validates it,
   applies the homes and prints the rest as one numbered list grouped by exit. The owner's answer is one of three: all, all but the numbers they type, none. `trickster story triage apply <file>
   [--except 3,7] | --none` writes it.
7. Closing needs a proof the command checks: `built` names a merged PR, `outdated` names the story or PR that replaced it, `duplicate` names an open story or one closed as done.
   A proposal without a proof that holds is printed as `keep`, never offered for closing.
8. A list story keeps one structure until its notes are treated. `trickster story show` prints: what it collects, `<n> open notes, oldest <d> days`, then the notes grouped by file or
   folder, each with a number, its text, where it came from. A note is one line: `<file>: <what is wrong>`; one written without a file gets its files from the next pass. A list story has no
   card, no spec and no "Done when", and it is never proposed as a quick win or put in a plan.
9. With related work: `trickster story notes --for <id>` prints the open notes whose files are in that story's spec (`## Touches`), at most 5, oldest first. Skill `feature-build` offers them in the
   first Q&A round. A picked note is closed as `taken by #<id>` and becomes a line of that spec.
10. The rest at Batch done: the same agent groups notes left for more than one batch into at most 2 fix stories, each 3 to 8 notes on the same files, with its "Done when". They are in the owner's
   list. On the yes the story is made and its notes close as `taken by #<id>`. A note whose code is gone is proposed as `outdated`.
11. Undo: `trickster story triage undo` takes back the whole last apply, homes and closings, as long as a story did not change since; the ones that did are named.
12. First run: today's pile goes through the same pass in parts of 150, with the same list to approve.
13. `work.profiles.<name>.triage`: `on` (default), `ask` (homes are in the list too) or `off` (as today).
14. Away: no home is set and no pass runs; the return report says `Triage waits: <n> stories, <n> notes`.
15. `trickster story status` shows `Untreated: <n> stories, <n> notes` and nothing when both are 0.
16. The sweep keeps Re-home, Quick wins and Path; its Triage section becomes this pass.

## Touches

**Files and callers**: new `scripts/story/homes.js` (likely homes, untreated), `scripts/story/triage-pass.js` (pack, check, apply, undo), `scripts/story/list-notes.js` (open notes, structure,
  close); `scripts/story/cli-inbox.js`, `scripts/story/inbox.js`; `scripts/story/sweep.js`, `scripts/story/sweep-apply.js` (the Triage section; callers `scripts/story/needs-you.js`, the dashboard's
  sweep page); `scripts/story/log-types.js` (`files`, `closed` on `note` and `moved-in`); `scripts/story/retro-log.js` (shares the close); `scripts/lanes/history.js` `fileNotes`;
  `scripts/story/cli-status.js`; `scripts/lib/config-work.js`; `scripts/hooks/fact-guard.js`; `agents/tracker.md`; `skills/triage/SKILL.md`, `skills/orchestrate/list.md`,
  `skills/orchestrate/batch.md`, `skills/orchestrate/notice.md`, `skills/feature-build/SKILL.md`.
**Old tests**: `test/story-sweep.test.js`, `test/journeys/sweep.test.js` (the Triage section), `test/story-management-skills.test.js`, `test/journeys/retro-intake-close.test.js`.
**Lanes**: story, dashboard, unit, docs.
**Build items**: 8.
**In flight**: after #855 (its triage fields and its Batch done look are in the same files) and #857.

## Alternatives and non-goals

Everything asks: declined 12-12, 113 stories mean many rounds. Everything alone: declined 12-12, a wrong close is easy to miss. A look at every session start: declined 12-12, it costs tokens
and a question each time. Notes treated only at Batch done: declined 12-12, the same files would be opened twice. A model call at filing: the main conversation already holds the context.

## Design probe

Uncovered: whether a home was right, when nobody looks → Spec value 11
General form: one proposal format and one locked apply for stories and notes; the sweep's apply is the same writer
Wins: the board's count says what is really waiting; small fixes ride along with work that opens the file anyway.
Cost: one small-model call per batch, about 10,000 tokens for 150 lines (estimate, measured at the first run); one owner question per batch.
Changeability: the exits and their proofs are one table in `scripts/story/triage-pass.js`.

## Rollout

Optional fields on log entries and stories; no format step. An older pinned copy ignores them. The first run treats today's pile (value 12).

## Contract

New: `story home`, `story notes --for`, `story triage pack | check | apply | undo`, the `Likely home:` line, the `Untreated:` line, the list view of `story show`, `work.profiles.<name>.triage`.
Changed: `story sweep` has no Triage section; `story sweep --json` keeps `triage` as an empty list for one release. Kept: `story triage <id> <exit>`.

## Test plan

Journey triage-filing (`test/journeys/triage-pass.test.js`):
  1. An idea that names a file of a track's story → that track is printed; `story home` places it, one line, To do
  2. Refused: an agent sets a home → told to propose it, nothing changed
  3. Nothing likely → no line
Journey triage-pass (`test/journeys/triage-pass.test.js`):
  1. Pack, answer, check → homes set, the rest numbered, nothing closed
  2. `--except` leaves the named ones untouched; `--none` writes nothing
  3. Race: a story changed after the pack → dropped and named
  4. Undo → every home and closing is back, a changed one is named
Journey triage-pass-bad (`test/journeys/triage-pass.test.js`):
  1. An answer that does not parse, an unknown id, a close without a holding proof → refused or printed as `keep`
Journey list-notes (`test/journeys/list-notes.test.js`):
  1. `story show` of a list story → count, oldest, notes by file
  2. A spec that touches a note's file → the note is offered; picked, it is closed as taken
  3. The last open note closes → the list story is Done
  4. A list story is in no plan and no quick win
Journey triage-away (`test/journeys/triage-pass.test.js`):
  1. Away → no home, no pass, the count in the return report
Journey triage-off (`test/unit/triage-homes.test.js`):
  1. `off` → filing and Batch done print what they print today
Rules (unit tests): likely homes on names, files and titles; the 150 line cut and its count; proofs; grouping limits; text with markup is printed as text.
First real run: this repository's pile of 12-12, the owner reads the numbered list.
Test files: `test/journeys/triage-pass.test.js`, `test/journeys/list-notes.test.js`, `test/unit/triage-homes.test.js`

## Critique

Scope round 12-12: homes alone, closing asks; at filing and at Batch done; notes go with related work, the rest is grouped at Batch done.

## Status
draft 12-12. Next: the critic, then the Q&A round.
