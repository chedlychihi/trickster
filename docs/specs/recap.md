<!-- template: spec v4 -->
# Recap: what is new, and what it does for you (#1010)

Feature: the user reads in one minute what their project can do now that it could not do before, like the patch notes of a game.
Goal: the user, 17-12: "not only what merged but what changed, like patch notes, so the user knows which feature is implemented and its impact".
Who: the user of any project. Notifications: value 4. Settings: value 6.
Screens: none; the text is shown in the chat and saved as a file.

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
- 1. A merged story has no recap line 2. it stands under "Not described yet" with its title 3. the main conversation writes the line, the next recap has it. → test: recap
- 1. Nothing was merged 2. one line says so, with the time of the last merge. → test: recap
Another person or machine:
- 1. A project from before this version asks for a recap 2. old stories come with their titles, nothing fails. → test: recap
Leaving and off:
- 1. The user sets `recap` to `ask` 2. nothing comes by itself, `/recap` still works. → test: recap

## Spec values
1. **One recap line a story** (user-facing release note): `trickster story recap <id> new|better|fixed "<what is new>" "<what it does for the user>"`.
   - Each text is one sentence of at most 140 characters, in plain words: no file, no command that the user does not type, no story or pull request number. The command refuses a path, a `#<n>` and a longer text.
   - It is written by the main conversation at the merge: `story catch-up --merged` prints the command for each merged story without one. A story whose user is only the agent or the team is `fixed`.
   - A main story has one line for all its parts; a part has none.
2. **The command** `trickster recap [--since <date|24h|7d|handoff>]`, by script, without a model:

   ```
   Recap since Monday 21-12

   New
     Look OK in chat
       You approve a screen by writing "Look OK", no command to type any more.
   Better
     Checks run faster on Windows
       A run takes 11 minutes, before it was 47.
   Fixed
     6 small fixes (trickster recap --all shows them)
   ```
   - Order: New, Better, Fixed; inside, newest first. At most 12 entries, then "and <n> more". An empty group is left out.
   - Default since: the last recap shown, else the last session hand-off, else 24 hours.
3. **Small fixes are counted**: `fixed` entries are one number; `--all` lists them.
4. **When it comes**: by itself once at the end of a night run or an Away block and at Batch done, as the first part of the report; and with `/recap [period]`. Never twice for the same merges: the time of the last one shown is kept in the clone.
5. **One form everywhere**: the chat text is the command's output, unchanged. At a night's end the same text is saved as `recap-<date>.md` in the folder of the user's reports. The dashboard is not part of this story.
6. Knob `recap` in the work profile: `auto` (default) or `ask` (only on request).

## Reuse
`whatChanged`, `sincePoint` and the merged facts of `scripts/story/changes.js`; the catch-up line of `scripts/story/links.js`; the form of skill `checkup`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The line and the command | 2 |
| B | The skill, when it comes, the knob | 1 |

## Touches
| What | Files |
|---|---|
| Story | new `scripts/story/recap.js`, `scripts/story/cli.js`, `scripts/story/links.js`, `bin/trickster.js`, `scripts/lib/config-work.js` |
| Texts | new `skills/recap/SKILL.md`, `skills/skills/SKILL.md`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md` |
| Docs | new `docs/changes/1010-recap.md` |
| New tests | `test/story/recap.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The model writes the recap from the titles each time | another text each time, and it guesses what a title meant |
| The line in the change note | a user's project has no such folder |
| Before and now in every entry | the user chose the shorter form, 22-12 |
- Out: lines for the stories merged before this version; a page in the dashboard; the release's CHANGELOG.

## Design probe
Uncovered: a merge made outside trickster.
General form: work is told by what it changes for its user.
Wins: the user learns a new feature the day it is there.
Cost: one sentence pair at each merge.
Changeability: a new group is one word in one list.

## Rollout
- Shares `config-work.js` and `modes.md` with #1181: this story merges main in before its build ends, whoever is second.
- No migration: a story without a line is shown by its title.

## Contract
| New | Shape |
|---|---|
| `recap` on a story | `{ kind: "new" \| "better" \| "fixed", what, gives, at }` |
| `recapAt` in the clone's session file | time of the last recap shown |

## Test plan
Journey recap (`test/story/recap.test.js`):
- the three groups in order, the count of fixes and `--all`; more than 12 entries; nothing merged; a merged story without a line; a part folds into its main story
- refused: a path, a story number, a text over 140 characters, an unknown kind
- shown once for the same merges, again on request; the knob `ask`; the catch-up prints the missing command

## Critique

## Status
- 22-12: drafted from the user's answers of the same day. Next: a critic, then the tests.
