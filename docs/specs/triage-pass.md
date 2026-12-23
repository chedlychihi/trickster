<!-- template: spec v4 -->
# Triage that keeps up: a home for every story, and list stories that empty themselves (story #917, part 2 of #713)
Replaced in part by `docs/specs/story-three-things.md` (#1192): no main stories, parts, triage or sweep.

Feature: every untreated story gets a home cheaply (a track or a main story) or is proposed as a step, a duplicate or closed, and the notes collected in punch
  lists become part of related work or of small fix stories. Built in two parts.
Goal: the owner, 12-12: work does not pile up, and the orchestrator carries the managing and planning at low cost. Measured 12-12 on this repository: 66 open
  stories without a home, not held and not started, 54 of them in the Inbox; 89 stories filed in 7 days; the sweep shows 4 at a time. Six punch lists hold 101 open notes, 38 name a
  file; nothing proposes work from them. An Inbox story untouched for 14 days is closed without a word.
Who: the owner of any project (approves short lists at the end of a batch); the main conversation (places, applies); one cheap agent (reads the pile at Batch done).
Flow:
  1. An idea is filed. The main conversation places it in a track or under a main story in the same turn and says one line. It stays in the Inbox.
  2. The batch ends. One command writes the pile to a file; one cheap agent reads that file and answers with a proposal per item.
  3. The main conversation applies the homes and says one line. Accepting, closing, duplicates, steps and new fix stories come as a numbered list of at most 20 lines.
  4. The owner answers all, all but the numbers they name, or none. One command applies it. The next 20 follow while there are any; the owner can stop after any round.
  5. Part 2: a story gets its spec. The open punch-list notes about its files are offered in that Q&A round; the picked ones become part of it.
Who can do what: a home: the main conversation, unasked. Accepting, closing, a duplicate, a step of another story, a new fix story: after the owner's yes. An agent: proposals
  only, refused as today.
Created / changed: one pass file per pass under `.trickster/triage/`; in part 2 `files` and `closed` on a punch-list note. Nothing closes before the owner's yes.
Ends / cleanup: a note closes when work takes it or the owner closes it; a punch list with no open note is Done; the last 5 pass files are kept.
Settings: `work.profiles.<name>.triage` (value 12), per clone.
Notifications: none of their own; one line at filing, one at Batch done, the count in `story status`.
Reuse: `scripts/story/tracks.js` `VERBS` (`move` places a story in a track) and `story set --parent`, so no new placing command; `scripts/story/inbox.js` `triage` (the exits);
  `scripts/story/sweep-apply.js` (one locked write, the `updatedAt` check, names what it dropped); `scripts/story/findings.js` `dueReason` (what is due);
  `scripts/story/retro-log.js` `close` (the `closed` mark on a log entry as the model for notes). New: the pack and its answer check; none exists (searched `pack`, `similar`, `duplicate`
  under `scripts/story`).
Not included: closing anything without the owner; a guess of the home by code (the critic tried it on ten Inbox stories of this pile: none right); the session problems, which the retro
  gathers and closes as today; the gain and aim of a story (#855); ranking (#855); a dashboard page for triage; the Windows CI look at Batch done (#788).
Open questions: none.

## Use cases

- The owner wants a new idea to land where it belongs when they say it mid-batch → Spec value 1
- The owner wants no question for a plain home when a story is filed → Spec value 1
- The owner wants no idea to vanish unseen when nobody touched it for two weeks → Spec value 3
- The owner wants a short list to approve when a batch ends → Spec value 6
- The owner wants already built stories off the board when nobody noticed they were built → Spec value 7
- The owner wants the same gap filed three times to be one story when they plan → Spec value 7
- The owner wants triage to cost little when the pile is large → Spec value 5
- The owner is away when a batch ends → Spec value 13
- A new project wants no triage noise when it has ten stories → Spec value 5
- The owner wants to see what a punch list holds when they open it → Spec value 9
- The owner wants small leftovers fixed with the work that opens the same files when a story gets its spec → Spec value 10
- The owner wants the rest of the leftovers to become work when a batch ends → Spec value 11
- The owner wants a wrong close taken back when they see it late → Spec value 8
- A builder finds something small when it works on a story → Spec value 9

## User journeys

First and daily:
- 1. an idea is filed 2. it is placed and one line says where 3. it waits in the Inbox with its home → test: triage-filing
- 1. a batch ends 2. the pack is answered 3. the homes are set, 20 lines are shown 4. "all but 3 and 7" applies the rest → test: triage-pass
- 1. a story gets its spec 2. two notes on its files are offered 3. the picked one is closed as taken by that story → test: list-notes
Failure and recovery:
- 1. a story changed while the agent read 2. its proposal is dropped and named 3. the others apply → test: triage-pass
- 1. the agent's answer does not parse or names an unknown story 2. nothing is written 3. the line says what to run again → test: triage-pass-bad
Another person or machine: none: stories and lists live in the clone's own state, as today
Leaving and off:
- 1. the owner is away 2. the pass waits 3. the return report names it → test: triage-away
- 1. the knob is off 2. filing, the 14 days and Batch done are as today → test: triage-off

## Spec values

Part 1, stories:
1. At filing the main conversation places the story in the same turn with today's commands (`trickster story track move <id> <track>` or `trickster story set <id> --parent <id>`) and says
   `#<id> (<title>): placed in <home>`. No home fits: it stays unplaced and the pass looks again. `story idea` prints the active tracks' names, one line, so no list is read for it.
2. A placed story stays in the Inbox until the owner accepts it. A home is never an acceptance: the plan, quick wins and night runs take no Inbox story because of its home.
3. Nothing is closed silently: an Inbox story untouched for `findings.inboxDays` (14) is no longer declined by itself. It comes up in the next list as `accept or close: untouched for <n> days`.
   It stays until the owner answers. A design-probe follow-up and a snoozed story stay out of it, as today.
4. The pass runs at Batch done, after `story batch done`, when anything is untreated or due. Never at session start, never after a merge. "triage" typed by the owner runs it at any time.
   Untreated: an open story in no track and under no main story, not a main, not a punch list or a session-problems story, not snoozed, on hold or started. Part 2 adds the open punch-list notes.
5. Cost: `trickster story triage pack` writes one file: a line per item (id, title, the first 200 characters, the stories it names with their state), the active tracks with their
   directions, the main stories. At most 150 lines, oldest first; the rest is counted and waits. One agent on the cheapest model reads that file only. Fewer than 5 items: no agent, the main conversation answers.
6. The agent answers one JSON line per item: `home`, `accept`, `step`, `duplicate`, `close` or `keep`, with a reason of at most 15 words. `trickster story triage check <file>` validates it, sets the
   homes, and prints the others as one numbered list: at most 20 lines, those with the strongest proof first, then the due ones, oldest first. The answer is one of three: all, all but the numbers typed, none.
   `trickster story triage apply <file> [--except 3,7] | --none` writes it and prints the next 20, if any.
7. Closing needs a proof, and the proof's title stands in the line. `built` names a merged PR that changed a file the story names, or, when it names none, is shown as `built? (your look)`.
   `outdated` names the story or merged PR that replaced it. `duplicate` names an open story or one closed as done. A proof the command cannot confirm: the item is `keep`, never offered for closing.
8. Undo: `trickster story triage undo` takes back the last apply, closings and homes, for every story unchanged since; the changed ones are named. It is part of part 1.

Part 2, punch lists:
9. A punch list keeps one structure until its notes are treated. `trickster story show` prints what it collects, `<n> open notes, oldest <d> days`, then the notes grouped by file or folder, each with
   its number, its text and the story it came from. A new note is one line, `<file>: <what is wrong>`. A punch list has no card, no spec and no "Done when", is never a quick win and never in a plan.
10. With related work: `trickster story notes --for <id>` prints the open notes whose files are in that story's spec (`## Touches`), at most 5, oldest first. Skill `feature-build` offers them in the first Q&A
   round. A picked note is closed as `taken by #<id>` and becomes a line of that spec. A file the agent added to a note is shown as `file (proposed)` in the owner's list and counts only after the yes.
11. The rest at Batch done: the same agent groups notes older than one batch into at most 2 fix stories, each 3 to 8 notes on the same files, with a "Done when". They are in the numbered list; on the yes the story is
   made and its notes close as `taken by #<id>`. A note whose code is gone is proposed as `outdated`.

Both:
12. `work.profiles.<name>.triage`: `on` (default), `ask` (the homes are in the numbered list too) or `off` (filing, the silent 14 days and Batch done as today).
13. Away: no home is set and no pass runs; the return report says `Triage waits: <n> stories, <n> notes`.
14. `trickster story status` shows `To triage: <n> without a home, <n> to accept or close, <n> notes`, only the parts over 0.
15. The sweep keeps Re-home, Quick wins and Path; its Triage section becomes this pass.

## Touches

**Files and callers**: part 2: new `scripts/story/list-notes.js`; `scripts/story/log-types.js` (`files`, `closed` on `note` and `moved-in`); `scripts/lanes/history.js` `fileNotes`;
  `skills/feature-build/SKILL.md`.
**Old tests**: `test/story-sweep.test.js`, `test/journeys/sweep.test.js` (the Triage section), `test/story-management-skills.test.js`, `test/attended-away-rules.test.js` (Inbox ideas leave `Needs you`); the tests of the 14 days (by grep on `inboxDays`).
**Lanes**: story, dashboard, unit, docs.
**Build items**: 4 in part 1, 3 in part 2.
**In flight**: after #857 and #855, in that order: #855 writes its triage fields and its Batch done look in the same skill files. Part 2 after part 1.

## Alternatives and non-goals

Everything asks: declined 12-12, many rounds. Everything alone: declined 12-12, a wrong close is easy to miss. A look at every session start: declined 12-12, it costs tokens and a question each
time. A placed story goes to To do: declined 12-12, To do would fill with ideas nobody said yes to. The silent 14 days: declined 12-12, a wanted idea can vanish. One list of everything: declined
12-12, over 100 lines cannot be checked. One change: declined 12-12, two parts.

## Design probe

Uncovered: whether a home was right, when nobody looks → Spec value 8
General form: one proposal format and one locked apply for stories and notes; the sweep's apply is the same writer
Wins: the board's count says what is really waiting; small fixes ride along with work that opens the file anyway.
Cost: one small-model call per batch, about 10,000 tokens for 150 lines (an estimate, measured at the first run); normally one owner round per batch.
Changeability: the exits and their proofs are one table in `scripts/story/triage-pass.js`.

## Rollout

Part 1 (built): new `scripts/story/triage-pass.js` (the commands), `triage-proofs.js` (the pile, the answer, the proofs), `triage-state.js` (the locked write, undo); `scripts/story/findings.js` (`expireIdeas`, `dueReason`);
  `scripts/story/cli-inbox.js`, `cli-cards.js`, `cli.js`, `cli-status.js`, `call-log.js`, `orchestrate.js`, `needs-you.js`; `scripts/story/sweep.js`, `sweep-apply.js` and `scripts/dashboard/sweep.js` (the Triage section);
  `scripts/lib/config-work.js`; `scripts/hooks/fact-guard.js`; `agents/tracker.md`, `agents/card-reviewer.md`; `skills/triage/SKILL.md`, `skills/orchestrate/list.md`, `batch.md`, `notice.md`; `docs/checks.md`, `docs/changes/713-triage-pass.md`.

No format step: the knob and the note fields are optional, and an older pinned copy ignores them. Until every clone runs the new version, an older copy still closes untouched ideas after 14 days.

## Contract

New: `story triage pack | check | apply | undo`, `story notes --for`, the `To triage:` line, the punch-list view of `story show`, `work.profiles.<name>.triage`.
Changed: an untouched Inbox story is asked about, no longer declined; `story sweep` has no Triage section, and `story sweep --json` keeps `triage` as an empty list for one release.
Kept: `story triage <id> <exit>`, `story track move`, `story set --parent`.

## Test plan

Journey triage-filing (`test/journeys/triage-pass.test.js`):
  1. An idea is filed and placed in a track → one line, still in the Inbox, in no plan and no quick win
  2. Refused: an agent places it → told to propose it, nothing changed
  3. Fourteen days untouched → open, and in the next list
Journey triage-pass (`test/journeys/triage-pass.test.js`):
  1. Pack, answer, check → homes set, at most 20 lines, nothing closed
  2. `--except` leaves the named ones untouched, the next 20 follow; `--none` writes nothing
  3. Race: a story changed after the pack → dropped and named
  4. Undo → homes and closings are back, a changed one is named
Journey triage-pass-bad (`test/journeys/triage-pass.test.js`):
  1. An answer that does not parse, an unknown id, a close whose proof does not hold → refused or `keep`
Journey triage-away (`test/journeys/triage-pass.test.js`):
  1. Away → no home, no pass, the count in the return report
Journey triage-off (`test/unit/triage-rules.test.js`):
  1. `off` → filing, the 14 days and Batch done do what they do today
Journey list-notes (`test/journeys/list-notes.test.js`):
  1. `story show` of a punch list → count, oldest, notes by file
  2. A spec that touches a note's file → the note is offered; picked, it is closed as taken
  3. The last open note closes → the punch list is Done
  4. A punch list is in no plan and no quick win
Rules (unit tests): what is untreated and what is due; the 150 line cut and its count; each proof; the order of the 20; the grouping limits; text with markup is printed as text.
First real run: this repository's pile of 12-12. Target: no unplaced story older than one batch, every wrong home counted; over 4 wrong in the first 20 homes: the pack's lines are improved before part 2.
Test files: `test/journeys/triage-pass.test.js`, `test/journeys/list-notes.test.js`, `test/unit/triage-rules.test.js`

## Critique

Scope round 12-12: homes alone, closing asks; at filing and at Batch done; notes go with related work, the rest is grouped at Batch done.
Critic: spec-reviewer 12-12 at c88a90df, 8 findings
- a home only relabels the pile and removes a story's only expiry → owner: it stays in the Inbox, and after 14 days it is asked about, never closed silently
- a placed story skips the owner's accept, and `story home` is a third verb → Spec value 2, today's commands place it
- the likely home found by code was right for none of ten stories → dropped, the main conversation and the agent place it
- the session problems already have the retro as their consumer → taken, only punch lists count (Spec value 4)
- most notes name no file, a guessed one would steer silently → Spec value 10, a proposed file counts after the yes
- 150 numbers cannot be answered with "all but 3 and 7" → owner: 20 lines a round
- a wrong close can go unseen → Spec value 7, the proof's title is in the line and checked against the PR's files
- too big for one story → owner: two parts
Owner: agreed 12-12, values aca3846d
Checked: 13-12 at main 20393b879, part 1 (#713) is what values 9 to 11 build on; #843 only made reading the store cheaper, #877, #911 and #314 touch no notes or punch lists

## Status
agreed 12-12. Part 1 built (values 1 to 8 and 12 to 15). Next: part 2 (values 9 to 11, punch lists).
#1151: punch lists take no new note and the pass packs none (value 11 is gone); `docs/specs/board-keeps-itself.md`.
tests first (part 2): "Tests first: punch lists that empty themselves (#917) (failing)". Part 2 built (#917).
