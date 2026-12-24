<!-- template: spec v4 -->
# Recap and Night status are easy to read in the chat (#1270)

Feature: `/recap` and the Night status button answer with a short table: a name on the left, what you get on the right.
Targets: none (text in the chat; the user agreed to the sample of value 1 on 24-12).
Goal: the user takes in the night's result at one look, also on a phone.
Who: the user of any project, every morning and at each press. Notifications: none new. Settings: none.
Reuse: `text` and `mergedStories` in `scripts/story/recap.js`; `build` in `scripts/story/cli-status.js` (stories, states, needs); `switchLine` for the end of the night. New: one small file for the night table.
Not included:
- The full `trickster story status` and the board.
- Rewriting old recap lines by script: only the main conversation knows the shorter words (value 2).

**Root cause**: the recap was laid out for a terminal, with indents and two sentences of up to 140 characters. A chat wraps those lines and the indents break. The Night status has no form at all: the button sends a sentence and the model writes another answer each time, after reading over 100 lines.

## Use cases
- Types `/recap` in the app or on the phone → Spec value 1
- Reads a line without knowing the story → Spec value 2
- Runs `trickster story recap` in a terminal → Spec value 3
- Presses Night status while a night runs → Spec value 4

## User journeys
First and daily:
- 1. A night ends 2. the recap stands in the chat as a table with short names 3. the user knows what is new. → test: recap
- 1. A night runs 2. the user presses the status button 3. one table says until when, what merged, what is in work, what failed and what waits for them. → test: night-status
Failure and recovery:
- 1. A story still has a long line from before 2. `--next` prints its write command 3. the main conversation shortens it, and the recap is whole. → test: recap
Another person or machine:
- 1. A project with old long lines types `/recap` 2. they stand in the table as they are, nothing fails. → test: recap
Leaving and off:
- 1. The night has ended meanwhile 2. the command says so in one line. → test: night-status

## Spec values
1. **The recap in the chat** is Markdown. When the output is not a terminal, `trickster story recap` prints:

   ```
   **New since Wednesday 23-12**

   | New | What you get |
   |---|---|
   | **Board** | Sections you can drag, and cards that show who works on what |

   | Better | What you get |
   |---|---|
   | **Settings list** | Five settings that did nothing are gone |

   *Also 8 small fixes and 10 more: `/recap all`*
   ```
   - Order, the limit of 12, the count of small fixes and the empty groups stay as they are. The last line names only what there is; `--all` has none.
   - A story without a line stands in a third table, "Not described yet", with its title and an empty cell.
   - In a cell `|`, `<` and `*` are escaped, so a text cannot break the table. Words in backticks stay code.
   - The skill says: put the output into the answer as it is, never in a code block. `/recap all` is `--all`.
2. **Short lines**: the name is at most 40 characters, what it gives at most 90. The command refuses longer ones and says the limit. What else it refuses stays.
   - `--next` counts a line over these limits as missing, so it is written again once. A recap on request shows it as it is.
3. **In a terminal** the same content stands in two aligned columns under New and Better, without Markdown signs. A long second column goes on under itself, never under the first; 80 columns when the width is not known.
4. **Night status** comes from a script: `trickster story status --night`, always Markdown:

   ```
   **Night run until 12:00** (since 18:40)

   | | |
   |---|---|
   | **Merged** | 14: Board, Settings list, Memory limit for tests +11 |
   | **In work** | Automatic hand-offs: in review · Test groups: tests being written |
   | **Failed** | nothing |
   | **Waits for you** | nothing |
   ```
   - Merged: the recap names, newest first, without a line the title cut to 40; at most 3, then `+n`.
   - In work: each story an agent works on now or whose pull request is open, with its state in plain words; at most 5, then `+n`.
   - Failed: a red pull request, or an agent that stopped without a result and was not started again. Waits for you: the needs lines; at most 3, then `+n`.
   - The start is the later turn-on of the `nightRun` switch. No night on: `No night run is on`, exit 0.
   - The button's message becomes `Night status: run "trickster story status --night" and answer with its output as it is, nothing else. Change nothing.` The press, its consent and the untouched message box stay.
5. The older spec `docs/specs/recap.md` gets a line at values 1, 2 and 5 that points here.

## Touches
**Files and callers**: `scripts/story/recap.js` (called by `scripts/story/cli-more.js` and, for the Away return, `scripts/story/orchestrate.js`), `scripts/story/cli-status.js`, new `scripts/story/night-status.js`, `hooks/band/ask.tsx`.
**Texts**: `skills/recap/SKILL.md`, `docs/specs/recap.md`, `docs/specs/menu-section.md`, new `docs/changes/1270-recap-in-chat.md`.
**Gone or changed**: changed `trickster story recap` (A); changed `trickster story status` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/recap.test.js` | update | the form, the limits 40 and 90, a too long old line; the rest stays | A |
| `test/story/away-return.test.js` | update | the new heading | A |
| `hooks/band/section-ask.test.tsx` | update | the button's new message | A |

**Lanes**: story, unit, docs. **Build items**: 3. **Route**: normal.
**In flight**: "Every role gets used" (#1190) adds one line to `scripts/story/recap.js`; it is not being built yet, this story merges first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Both answers come from a script as a short table | 3 |

## Alternatives and non-goals

| Way | Result | Verdict |
|---|---|---|
| Script prints the table, short names enforced | the same form every time, few tokens | **taken** |
| Only tell the model to reformat | another form each time, and it reads the long text first | no |
| Keep the text, only drop the code block | still two long sentences a line | no |
| No recap, only the board | the board shows work, not what it gives the user | no |

## Design probe
Relies on it: Yes: every user at the end of a night.
Uncovered: Other commands whose output lands in the chat keep their form.
General form: What a script prints for a chat is Markdown; for a terminal, columns.
Wins: One look instead of a wrapped wall of text, and the Night status costs one short command.
Loop: The merge opens a line, `--next` asks for it and closes it; a missing or too long one is named before any recap is shown.
Cost: Shorter lines have to be written once for stories of the last night.
Changeability: The limits and the counts are named at the top of their file.

## Rollout
- No migration: old lines are shown as they are, and `--next` asks for shorter ones.
- A chat that is open sends the button's old message until `/reload-plugins`; that command still works.

## Contract
| Changed | Shape |
|---|---|
| `trickster story recap <id> <kind> "<name>" "<what you get>"` | 40 and 90 characters at most |
| `trickster story status --night` | new flag, Markdown, exit 0 |

## Test plan
Journey recap (`test/story/recap.test.js`, updated):
1. New and Better as tables in order, small fixes and the rest in one line; `--all` lists all
2. a text with `|`, `<` and `*` keeps its row; a command in backticks stays
3. 41 and 91 characters are refused, 40 and 90 taken; an old long line: named by `--next`, shown on request
4. in a terminal: aligned columns, a long line goes on under its column
Journey night-status (new `test/story/night-status.test.js`):
5. a night with merged, working, red and waiting stories → the four rows; over the limits → `+n`; nothing → "nothing"
6. no night on → one line, exit 0; a merge before the night does not count
Button (`hooks/band/section-ask.test.tsx`): one press sends the new message, the box is untouched.

## Critique

## Status
- 24-12: the user agreed to the recap's form and asked for the same at the Night status button. Next: critic, tests, build.
