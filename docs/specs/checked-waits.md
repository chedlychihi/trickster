<!-- template: spec v4 -->
# Waits that check themselves (story #931)

Feature: a story on hold says what it waits for in a form trickster can check: another story, a pull request or a date. When that is reached the story is free again by itself. A wait that only words can say is shown to the owner again after
  some days, with one question: is it still true?
Goal: the owner, 13-12: "old specs or notes get deprecated and its time to implement them we dont notice". Seen that day: #819, #836, #878 and #893 were on hold for stories already done; 29 stories carried a tag `after-gng`, 8 of them were
  built or covered meanwhile; the wait "two weeks of real use" of 05-12 was copied into a new spec and a new story.
Who: the owner (answers "still true?"), the main conversation (puts stories on hold, reads what is free), every project that uses trickster.
Targets: none (terminal text only; no screen).
Flow:
  1. Someone puts a story on hold with a reason and what ends it. Without an end it is asked again after 7 days.
  2. The named story is done, the pull request is merged or the date is there → the hold ends by itself, and the next status says so.
  3. A wait in words is 7 days old → it stands under "Needs you"; the owner answers still true, free it, or drop the story.
Who can do what: `hold` and `resume` stay as they are. The answer "still true" is the owner's; a subagent is refused.
Created / changed: one date and one day of the next question in a story's hold, one mark on a story that came free.
Ends / cleanup: the date and the day go with the hold; the mark goes when work on the story starts.
Settings: `work.profiles.<name>.waitDays` (value 4).
Notifications: the status, the session start and "Needs you"; no message of its own.
Reuse: the links a story already has for "comes after" (`item.after`; `scripts/story/links.js` `parseAfter`, `markMerged`), `wake` in `scripts/story/management-facts.js`, which ends snoozes and parked dates today, "Needs you" (`scripts/story/needs-you.js`).
Not included: waits written in the text of a spec, a rule or a private note (the critic looks at those, value 7); tags that say a wait; typed links other than "comes after" (#693); a new screen.
Open questions: none.

## Use cases

- The owner wants a story back in the list when the story it waited for is done → Spec value 2
- The owner wants a story back on a date when nothing else tells → Spec value 2
- The owner wants to be asked again about a wait only words can say when it has stood for a week → Spec value 4
- The owner wants one round and not ten when many old waits come due → Spec value 4
- The owner wants to be asked and not surprised when the awaited story was dropped → Spec value 3
- The owner wants no story to wait for ever when its end never comes → Spec value 3
- The main conversation wants a freed story not to block others with its old branch → Spec value 5
- The owner wants old waits in a spec found when the spec is written or refined → Spec value 7
- A teammate wants only their own clone's stories asked when they open a session → Spec value 4

## User journeys

First and daily:
- 1. a story is held after another 2. that one is merged 3. the status says the first is free again, with the reason → test: checked-waits
- 1. a story is held with words only 2. 7 days pass 3. the session start asks still true 4. the answer moves the next question → test: checked-waits
Failure and recovery:
- 1. the awaited story is closed as won't do 2. the hold does not end, the owner is asked → test: checked-waits
Another person or machine:
- 1. a teammate merges the awaited pull request on GitHub 2. the next sync frees the story here → test: checked-waits
Leaving and off:
- 1. the owner is away 2. a checked hold ends by itself, a question waits for the return → test: checked-waits
- 1. `waitDays` is 0 2. nothing is asked, checked holds still end → test: checked-waits

## Spec values

1. `trickster story hold <id> "<why>" [--after <n>|"PR <n>"]… [--until <yyyy-mm-dd>]`. `--after` writes the links `trickster story set --after` writes, with its checks; `--until` and the day of the next question are part of the hold. Several
   ends: all must be reached. Links the story had before count too. A story already on hold takes the new reason and ends in place of the old ones. The command prints what ends it: `Ends when #874 is done`, `Ends on 2027-01-10`, or
   `Nothing ends this by itself: asked again on 20-12`. When the reason names an open story and no end is given, it is refused and nothing is written: `the reason names #874: add --after 874, or --words when that is not the wait`.
   Also refused: a story that waits for itself or for one that waits for it, an Inbox idea, a date that is not in the future.
2. Ending: in `wake`, so at each sync, after the links are settled. Every awaited story really done (its resolution is `done`) or its pull request merged, and the date reached (the computer's own calendar day): the hold goes as with `story resume`, and the log says by trickster: `free again: #874 is done`.
   This is a check of its own in `waits.js`: the `finished` of `links.js`, which also counts a dropped or deleted story, keeps its meaning for stories that are not on hold. The hold fact carries the ends, so a list rebuilt from its facts frees the story again by itself.
3. Not ended, but asked as in value 4: an awaited story that was closed as won't do (`#874 was dropped`); an awaited pull request that was closed without a merge; an awaited story that is gone; and every checked hold that has stood for
   28 days, counted from its date when it has one: a date still to come is no stuck wait. "Still true" on these asks again after 28 days. An awaited duplicate or moved story is followed to the story that took it over, at most 5 steps.
4. The question. A hold without an end is asked after `waitDays`; "still true" asks again after twice the days, at most 28. From that day it counts under "Needs you" as `1 wait`, about 1 minute each. The main conversation asks them in one round, at
   session start or in the block before leaving, at most 4 in one question, oldest first, each with its reason and age. Answers: still true (`trickster story hold <id> --still-true`, refused to a subagent), free it (`story resume`), drop the
   story (`story resolve <id> wont-do`). Only this clone's stories. The knob: `work.profiles.<name>.waitDays`, 7 in every profile, 0 = never ask.
5. A story that came free by itself carries the mark `freed` with the day and the reason. While it has it, the status shows `Free again: #836 (One git helper): #874 is done`, at most 5, then `+<n> more`; and its old branch does not count as work
   in flight when it has no open pull request and holds only its spec and tests, no code, so it blocks no other story's files (seen 13-12: #836 blocked #874 one minute after it was freed by hand, through its branch). The mark goes when an agent starts on it, its card is saved or its brief printed, it is held again or
   done, and at the latest after 14 days. `story resume` by hand sets the same mark.
6. Holds from before the update: no format step. A hold without an end and without a stored day (all of today's) is asked at the first session start, in one round; nobody wrote down when it was set. One whose reason names a story that is done comes first, with
   `#870 is done since 12-12`.
7. Texts: skill `orchestrate` (`list.md`) says to hold with `--after` or `--until`, with words only when nothing else fits. The critic's checklist (`agents/spec-reviewer.md`) gets one line: every wait in the spec is checked against today, never copied
   from an older text.

## Touches

**Files and callers**: new `scripts/story/waits.js` (the ends, the questions, the lines), `scripts/story/cli.js` (`hold`), `scripts/story/moves.js`, `scripts/story/management-facts.js` (`wake`), `scripts/story/sync.js` (the hold fact),
  `scripts/story/needs-you.js`, `scripts/story/status.js` and `scripts/story/status-print.js` (the line), `scripts/story/overlap.js` (value 5), `scripts/lib/config-work.js` (the knob), `agents/spec-reviewer.md`, `skills/orchestrate/list.md`.
**Old tests**: the tests of hold and resume, snooze and parked dates, "Needs you", the status text, the claim guard; found by grep at build time.
**Lanes**: story, unit, docs.
**Build items**: 4.
**In flight**: after #874, which changes `status.js` and `status-print.js`.

## Alternatives and non-goals

A second list of waits inside the hold: the story has such links already, and two places can disagree (the critic, 13-12). Reading the words and guessing the wait: a wrong guess frees a story too early; the refusal of value 1 asks instead. A date on
every hold: people would type any date. Ending a wait in words by itself: the owner decides. Finding waits in the sentences of a spec, and refusing tags such as `after-x`: both guess from words; dropped from the draft.

## Design probe

Uncovered: a wait written in a spec, a rule, a tag or a private note → Not included, the critic's line only
General form: every "later" has an end a program can check, or a day it is asked again; snoozes and parked dates already do
Wins: finished waits free their stories the same day; old plans are questioned and not found by accident
Cost: about 1 minute per wait in words, after 7, 14, then every 28 days
Changeability: what ends a hold is one function; a new kind (a release, a GitHub issue) is one entry there

## Rollout

An optional knob and optional parts of the stored hold: no format step. An older trickster reads such a hold as a plain one. In this repository the first session start asks about the holds of #58, #441, #669, #678 and #790.

## Contract

New: `story hold --after`, `--until`, `--words`, `--still-true`; the line `Free again:`; `waits` under "Needs you"; the knob `waitDays`. Changed: a held story can come off hold without a person; a freed story's branch is not work in flight until work starts.
Kept: `story resume`, snoozes, parked dates, `--after` of `story set` and its meaning for stories that are not on hold.
Stored: `hold` gets `at`, `until`, `ask` (the day of the next question) and `days` (the last distance); the story gets `freed` (`at`, `why`).
Written by: the commands, and `wake` inside the sync's locked write; reading a list never writes.

## Test plan

Threat model: a story is freed although its wait is not over, or stays held for ever without anyone being asked.
Journey checked-waits (`test/journeys/checked-waits.test.js`):
  1. Held after a story → that one done → free, the log, the status line; held after two → free only after both; a pull request without a story, merged by a teammate → free at the next sync
  2. Held until a date → free on that day, not the day before
  3. Words only → nothing for 6 days, a question on day 7; still true → after 14, then 28 days; a subagent's `--still-true` → refused
  4. The awaited story is dropped, its pull request closed, the story deleted → no end, a question that says so; a duplicate → the wait follows; a circle of duplicates → a question; 28 days without an end → a question; a date 60 days ahead → none before that date
  5. The reason names an open story and no end is given → refused, nothing written; `--words` → held; a circle of two waits, an Inbox idea, today's date → refused
  6. A held story held again with another end → the new end only
  7. Freed with an old branch of spec and tests → another story's card on the same files is saved; its own card saved → it claims again; freed with code on its branch or an open pull request → it claims at once
  8. `waitDays` 0 → no question, checked holds still end; Away → a checked hold ends, the question waits
  9. A list from before: holds without an end, one naming a done story → one round, that one first; a list rebuilt from its facts → the same holds and ends
Rules (unit tests): the days 7, 14, 28; two syncs at once free a story once; each refusal's text; the calendar day at midnight in a zone east and west of UTC.
First real run: this repository's list, read only: which of today's holds end, which are asked, compared by hand.
Test files: `test/journeys/checked-waits.test.js`, `test/unit/checked-waits.test.js`

## Critique

Asked 13-12: every wait names a story or a date, a wait without one is shown again after 7 days; to be built right after #874 (the owner).
Critic: spec-reviewer 13-12 at 20393b87 (draft), 9 findings
- the links for "comes after" exist, a second copy would disagree → Spec value 1
- a second hold on a held story did nothing → Spec value 1
- a rebuild from the facts lost the end → Spec value 2
- closed pull requests, gone stories and circles would wait for ever → Spec value 3
- the claim came from the old branch, not from the card → Spec value 5, one mark instead of a card flag
- guessing waits in spec sentences and tags → dropped, Alternatives
- stored names, writer and calendar day were open → Contract, Spec value 2
Critic again at eb0e5c53, 4 findings: a branch with code still claims → value 5; a dropped story never counts as done → value 2; old holds have no day → value 6; a date still to come is no stuck wait → value 3
Round 13-12: a dropped story is asked about, the questions come later each time, named waits are asked after 28 days, waits inside spec text stay the critic's.
Owner: agreed 13-12, values 5cb3673a, main 20393b879

## Status

agreed 13-12 by the owner, all values as written. Next: tests first.
