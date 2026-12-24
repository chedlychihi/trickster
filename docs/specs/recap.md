<!-- template: spec v4 -->
# Recap: what is new, and what it does for you (#1010)

Feature: the user reads in one minute what their project can do now that it could not do before, like the patch notes of a game.
Goal: the user, 17-12: "not only what merged but what changed, like patch notes, so the user knows which feature is implemented and its impact".
Who: the user of any project. Notifications: value 4. Settings: value 6.
Screens: none; the text is shown in the chat.

**Build items:** 1 one recap line a story · 2 the command · 3 the skill and when it comes

## Problem
| Today | Effect | Where |
|---|---|---|
| `trickster changes` lists merged stories by main story, with titles and pull request numbers | the user sees work, not what it gives them | `scripts/story/changes.js` |
| Titles are written for the builder: "Merge on a held lock queues the PR" | not understood without the story | the same |
| The night report is written by hand each time | another form every night, some nights forgotten | `skills/orchestrate/modes.md` |

## Use cases
- Reads after a night what is new → Spec value 4
- Asks "what changed this week?" → Spec value 2
- Understands an entry without knowing the story → Spec value 1
- Wants to see the small fixes too → Spec value 3

## User journeys
First and daily:
- 1. A night run ends 2. the recap stands in the chat: New, Better, Fixed 3. the user knows what they can do now. → test: recap
- 1. The user types `/recap 7d` 2. the last seven days come in the same form. → test: recap
Failure and recovery:
- 1. A merged story has no recap line 2. the command names it first 3. the main conversation writes the line and runs it again: the recap is whole. → test: recap
- 1. Nothing was merged 2. one line says so, with the time of the last merge. → test: recap
Another person or machine:
- 1. A project from before this version asks for a recap 2. old stories come with their titles, nothing fails. → test: recap
Leaving and off:
- 1. The user sets `recap` to `ask` 2. nothing comes by itself, `/recap` still works. → test: recap

## Spec values
Values 1, 2 and 5 changed with #1270: `docs/specs/recap-in-chat.md` (short names, the tables in the chat, columns in a terminal).

1. **One recap line a story** (user-facing release note): `trickster story recap <id> new|better|fixed "<what is new>" "<what it does for the user>"`.
   - Each text is one sentence of at most 140 characters, in plain words. The command refuses only: a longer text, a line break, `#<number>`, `PR <number>`, a backslash, or a word with a slash that ends in a file extension (`a/b.js`). The rest is the skill's writing rule.
   - Written when the recap is made: `trickster story recap --next` first prints the write command for each story merged in its period without a line, or whose line is older than its newest merge (a second pull request); the main conversation writes them from `story show`, then runs it again. A story whose user is only the agent or the team is `fixed`.
   - The line belongs to the story whose pull request merged, part or not; a part the user cannot see alone is `fixed`.
2. **The command** `trickster story recap [--next | --since <…>] [--all]`, by script, without a model:

   ```
   Recap since Monday 21-12

   New
     Look OK in chat
       You approve a screen by writing "Look OK", no command to type any more.
   Better
     Checks run faster on Windows
       A run takes 11 minutes, before it was 47.
   Fixed
     6 small fixes (--all shows them)
   ```
   - Order: New, Better, Fixed; inside, newest first. At most 12 entries, then "and <n> more"; small fixes do not count toward the 12. An empty group is left out.
   - On request without a period: 24 hours; `--since` takes what `trickster changes` takes. A story without a line stands there under "Not described yet" with its title.
3. **Small fixes are counted**: `fixed` entries are one number (`1 small fix`, `6 small fixes`); `--all` lists them in the form of the others and lifts the limit of 12.
4. **When it comes**: at the end of a night run or an Away block, one recap of the whole block; at Batch done only when the user is there; and with `/recap [period]`. The return message shows it in place of the "Merged:" list; `story status --since` keeps its line.
   - `--next` shows what merged since the last `--next` (the first time: 24 hours) and moves that time only when no line is missing: with one missing it prints only the write commands. A recap on request never moves it.
5. **One form everywhere**: the chat text is the command's output, unchanged. Dates are local, `21-12`; nothing merged is one line: `Nothing merged since Monday 21-12, last merge 18-12`. No file: `--since` prints it again.
6. Knob `recap` in the work profile: `auto` (default) or `ask` (only on request).

## Reuse
`whatChanged`'s filter of merged facts and `sincePoint` in `scripts/story/changes.js`; the form of skill `checkup`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The line and the command | 2 |
| B | The skill, when it comes, the knob | 1 |

## Touches
| What | Files |
|---|---|
| Story | new `scripts/story/recap.js`, `scripts/story/cli-more.js`, `scripts/story/orchestrate.js`, `scripts/lib/config-work.js` |
| Texts | new `skills/recap/SKILL.md`, `skills/skills/SKILL.md`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md` |
| Docs | new `docs/changes/1010-recap.md` |
| New tests | `test/story/recap.test.js` |
| Old tests | `test/unit/work-profiles.test.js`, `test/unit/budgets.test.js`, `test/story/status-readers.test.js` |
- Sizes: `scripts/story/cli.js` and `bin/trickster.js` are full (260 lines), nothing goes there. The skill's name and description: at most 200 characters together. `batch.md` and `modes.md` stay under 6,144 bytes.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The model writes the recap from the titles each time | another text each time, and it guesses what a title meant |
| Write the line at the merge | a queued, automatic or GitHub merge has no conversation that would write it |
| A saved file | the command prints the same text again at any time |
| The line in the change note | a user's project has no such folder |
| Before and now in every entry | the user chose the shorter form, 22-12 |
- Out: lines for the stories merged before this version; a page in the dashboard; the release's CHANGELOG.

## Design probe
Uncovered: a merge made outside trickster.
General form: work is told by what it changes for its user.
Wins: the user learns a new feature the day it is there.
Cost: one sentence pair for each merged story.
Changeability: a new group is one word in one list.

## Rollout
- Shares `config-work.js` and `modes.md` with #1181: this story merges main in before its build ends, whoever is second.
- No migration: a story without a line is shown by its title.

## Contract
| New | Shape |
|---|---|
| `recap` on a story | `{ kind: "new" \| "better" \| "fixed", what, gives, at }` |
| `<state>/recap.json` | `{ recapAt }`, the time of the last `--next` |

## Test plan
Journey recap (`test/story/recap.test.js`):
- the three groups in order, the count of fixes and `--all`; more than 12 entries; nothing merged; a merged story without a line; two parts give two lines
- refused: `a/b.js`, a story number, a text over 140 characters, an unknown kind; allowed: "and/or", "24/7", `/recap`
- `--next` names what has no line and keeps its time, then shows each merge once; a request does not move it; a hand-off saved in between changes nothing; a batch done inside a night, then its end: every entry once; the knob `ask`

## Critique
Critic: spec-reviewer at d4a2b4eb, 8 findings
- 1 taken: nobody would write the line at a merge → value 1, written when the recap is made.
- 2 taken: entries were lost or shown twice → value 4, Contract.
- 3 taken: the default period was empty → value 2.
- 4 taken: a batch in the night used up the morning's recap → value 4.
- 5 taken: parts ship on their own → value 1.
- 6 taken: good sentences were refused → value 1.
- 7 taken: full files and sizes → value 2, Touches.
- 8 taken: no saved file → value 5.
Owner: recommended answers, unattended 23-12, values ac46a831, main ef23761e0

## Status
- 22-12: drafted from the user's answers of the same day. Next: a critic, then the tests.
