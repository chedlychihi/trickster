<!-- template: spec v4 -->
# A new story gets a real description (#1356)

Feature: a story's description says what is wrong today and what you get
Targets: none (no screen change by `ui.files`; one new line of words in the story window)
Goal: the story window never shows the title a second time as the description.
Concepts: problem duplicated information; design empty state; implementation derived description with fallback; code `about` (`scripts/story/extras.js`), `filed` (`scripts/dashboard/plain-words.js`), `describe` (`scripts/dashboard/story-data.js`)
Who: whoever files a story (main conversation, agents, owner), and everyone reading the dashboard.
Use case: a story filed with one text shows that text as title and as description.

Flow:
  1. Someone runs `trickster story idea "<title>"` or `story add` without `--about` → the story is saved, and the output adds `Next: trickster story set <id> --about "<what is wrong today>. <what you get>."`
  2. The reader opens a story with no real description → "No description yet." stands under Details.
Who can do what: anyone who may file a story may give `--about`; nothing is refused.
Created / changed: `about` on the story, at filing or by `story set`.
Ends / cleanup: none
Settings: none
Notifications: none
Reuse: `extras.js:applyBrief` (400 characters), `story-data.js:describe`, `text.js:wholeTitle`, `spec-agree.js:keepAbout`; new: one `repeatsTitle` helper in `scripts/story/text.js`.
Not included: bulk filling of old stories; a sentence count check; a new dashboard form field; `drift.js` lines for old stories.
Open questions: none open; see `## Status`.

## Use cases
- A person or agent files a story by command → Spec value 1
- A trickster flow files a story → Spec value 3
- A reader opens a story without a description → Spec value 4
- An old story in any project gets its description → Spec value 5

## User journeys
First and daily:
- 1. File with `--about`. 2. The window shows those two sentences. → test: real description
Failure and recovery: filed without it, the next command is printed; running it fills the window. → test: real description
Another person or machine: none: same as First and daily above.
Leaving and off: none: there is nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | filing asks for `--about` | 1 to 3 |
| B | the window does not repeat the title | 4 |
| C | the texts teach it | 5 |

## Spec values
1. `story idea` accepts `--about` (today it drops it silently). `story add` and `story idea` print the `Next:` line when `about` is missing or repeats the title. The story is saved and the exit code stays 0.
2. "Repeats the title": equal to the title or the whole title, ignoring spaces, case and end punctuation.
3. Filing callers:

| Caller | Result |
|---|---|
| Main conversation and agents by command (skills `orchestrate`, `regroup`, `setup`, `takeover`, `assess`, issue intake in `orchestrate/batch.md`) | saved, `Next:` line |
| `scripts/install/setup.js` (runs `story add`) | passes its own `--about` |
| In-process filers: `gap-place.js`, `lanes/history.js`, `round-cap.js`, `verdict-lows.js`, `learn-apply.js`, `retro.js`, `retro-log.js`, `track-todo.js`, `takeover/plan.js` | unchanged, nothing printed |
| Dashboard form (`dashboard/server.js`) | unchanged, the owner's words |

4. The window's description: `about` unless it repeats the title, else the agreed spec's Feature and Goal, else the filed text without the whole title, else "No description yet." The builders' notes are left out when they only repeat the title.
5. Old stories: nothing to run. Agreeing a spec already writes `about` from it (`spec-agree.js:keepAbout`), so a story gets one when its spec starts.

## Touches
**Files and callers**: `scripts/story/cli-inbox.js` (`idea`), `scripts/story/inbox.js:idea` (callers in value 3 pass no `about`), `scripts/story/cli.js` (`add`), `scripts/story/text.js`, `scripts/dashboard/story-data.js:describe`, `scripts/install/setup.js`, `rules/story-writing.md` (24 of 40 lines), `skills/orchestrate/list.md` (under 6 KB; about 200 bytes free).
**Gone or changed**: changed `story add` and `story idea` output (A): one more line.
**Old tests**: tests that assert the whole output of `add` or `idea` need the new line (not tried).
**Lanes**: those the files select (not tried).
**Build items**: 5: `idea --about`; `Next:` line; `setup.js`; window fallback; the two texts.
**In flight**: no open PR (`gh pr list`, 26-12). `fix/a-1299-decision-while-agents-work` edits none of these files.

## Alternatives and non-goals
- Refuse a filing without `--about`: surest, but `test/` holds about 900 filing calls in 362 files, and each caller breaks. Rejected.
- Save and print (chosen): the printed line is in the same output an agent reads.

## Design probe
Uncovered: the board card already hides a title repeat (`dashboard-src/board/data.js:aboutOf`): Not included. A needs-you "look" card reads `row.about` directly (`board/needs/say.js`): Not included.
General form: `repeatsTitle`, usable by the board and by `drift.js`.
Wins: new stories read well at once.
Cost: one more command when `--about` is forgotten.
Changeability: the words of the empty state and the `Next:` line each stand in one place.
Loop: opens at filing without `about`; closes with `story set --about` or the agreed spec; the reader sees "No description yet."

## Rollout
`about` already exists in the state; no migration. Reverting the commit undoes it.

## Contract
Changed: one added output line on `story add` and `story idea`; `--about` on `story idea`. Kept: exit codes, stored fields.

## Test plan
Journey real description (`test/story/real-description.test.js`):
  1. `idea` with `--about` → saved on the story, no `Next:` line; `add` the same.
  2. Without it, or equal to the title → saved, `Next:` names that id; running it fills `about`.
  3. Over 400 characters → refused, nothing created.
  4. Window: one-line filing and a long title cut with "…" → "No description yet.", no notes; details that say more → shown.
Rules (unit tests): `repeatsTitle` with punctuation, case, cut title, empty text.
Test files: `test/story/real-description.test.js`

## Status
Done: spec. Next: critic, then failing tests. Build items: 5.
Recommended options taken (owner asleep): (1) save and print, not refuse; (2) old stories filled at spec agreement, no bulk run; (3) words "No description yet."; (4) no sentence count check; (5) in-process filers unchanged.
In `list.md` the step `story idea "<text>"` gains `--about "<two sentences>"`; in `story-writing.md` one line: whoever files by command gives `--about`: two plain sentences, what is wrong today and what you get.
