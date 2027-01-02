# Planning and the story list
Covers: scripts/story/one-list.js, scripts/story/cli-line.js, scripts/story/next-start.js, scripts/story/tracks.js, scripts/story/waits.js, scripts/story/ends.js, scripts/story/recap.js

What is to be done, in which order, and how you are told. The steps a session follows: skill `orchestrate` (`list.md`, `idea.md`, `plan.md`); story text: rule `story-writing`.

## Main rules

1. There is one ordered list, and a line in it says how far to go.
2. An idea waits in the Inbox until you say yes.
3. One story is one branch and one pull request.
4. A story's state comes from what really happened, never typed by hand.
5. A story closes only by its merge or by your yes.

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- The list's decision log and review-round records (`story decision`, `decisions`, `round`).
- The re-check of old open points (`story points`, `pointsDays`).
- Milestones, "next up" and release priority.
- A track's "still to do" lines; the 4 lines that exist become ideas.
- Copying the other clone's stories into the list; the clone letter stays.

## Three things

| Thing | What it is |
|---|---|
| Idea | no story yet, in the Inbox; it needs only its text |
| Story | one branch, one PR, a checklist; its parts are steps, not stories |
| Track | stories with one goal; at most 9 active, closed only on your yes |

## The list and the line

- Every story has its own place; a new one goes below the line, at the end of its track.
- Nothing below the line starts but a blocker, a hotfix or a story with its own open PR (`scripts/story/cards.js`).
- Only the main conversation moves the order, the line or a track; only your yes moves the line.
- The next start is the first story above the line with an agreed spec that is not held, waits for none and shares no file with running work.
- Nothing open above the line: "Line reached", with the next five stories; unattended, their specs are written instead.
- `Planning is due` joins that line, or `Line nearly reached: <n> can still start.`, when at most three stories can still start and an idea or a story below the line exists; not unattended.
- At most `stories` of your work profile are in flight; a story with nothing built never refuses another one's start or ship, it warns.

## State, checklist, ending

- The stage is derived from holds, the end, the branch and the PR; a merged PR moves its story, a PR with specs only does not.
- A story holds at most 10 open lines; the merge waits until each is ticked with its commit, moved or dropped.
- Without a merge a story ends only by `story put <x> into <y>` or `story end <id> answered|dropped --why`; a Done one reopens with `story reopen`.
- Ending, moving in and reopening are refused to agents; in Away they are proposals.
- A hold names its end: a story, a PR, a date, or "ask me". A question comes after 7 days, then doubling to 28; a freed story says why for 14 days.
- A list the tool did not write is one "state changed outside the tool" line under Needs you, never a repair.

## Ideas, gaps, questions

| Case | Rule |
|---|---|
| Idea or wish | recorded at once, then its one round, ending in "spec now" or "save" (`idea.md`); no spec and no build before your answer |
| Idea that joins a story | the spec answers it first (`story log --idea`, rule `feature-spec`) |
| Workflow gap | placed at once without a yes; asked only when it changes what you agreed to |
| Open questions | skill `questions`; an answer closes its source in the same turn |

## What you see

| Command | Shows |
|---|---|
| `story status` | the plan: line, tracks, needs-you, notes |
| `next [#id]` | what comes next for a story, who does it, what is yours |
| `next session-end` | the steps of ending a session |
| `story list`, `story line`, `story orchestrate` | the list, the line, what the list misstates |
| `story recap` | what is new and what it does for you (skill `recap`) |

- A story is named by its title first, its number after; `--json` and stored texts keep the number form.
- A recap shows at most 12 entries; small fixes are counted in one line.
- The story window opens with What it is, Why, How it works for you, What changes.
- Old texts of stories done for `archiveDays` days (profile, 14; 0 off) move to an archive file; their rows stay.
- The story list is copied before each change: `story restore` lists the copies and puts one back;
  refused to agents (`scripts/story/copies.js`, `cli-moves.js`).
- Before context runs out: a compact rewrites `status.md`. With Claude Code's autocompact off, one warning comes at
  `handoff.warnPercent` (40) of the window (`scripts/hooks/context-size.js`).

## Moments

A moment is a list of steps that belongs to no story, held in the workflow map (`workflow-map-steps.js`). A step whose setting is off is left
out.

| Moment | Opens on your words | Steps |
|---|---|---|
| Session start | "orchestrate" | the clone up to date, doctor, dashboard, the list, a due job, what is next |
| Planning | "replan", "sweep", "regroup", "plan the line" | one table (take in, merge, drop, next order), one yes |
| End of a session | "wrap up", "finish the session", "end the session" | the wrap-up |
| Hotfix | `/hotfix` | fix a live bug |

Planning is also due before a night run, and once at a session start when the line says so. A blocker or a wanted idea only
moves one story.

## Rule growth

A branch that grows `CLAUDE.md` or `AGENTS.md` deletes at least as many lines, unless it is a `retro/` branch or the rule ships with checked code (`rules.churn`, `scripts/checks/rule-churn.js`).
