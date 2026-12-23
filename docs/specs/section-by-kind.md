<!-- template: spec v4 -->
# The section above the message box: agent, title, progress (#1258)

Goal: one look at the section says who works on what, how far it is, what is in trouble and what can be done, with nothing that is already taken care of.
Who: every trickster user, all day, in the desktop app and in the terminal.
Way: short (one section, one draft, corrected with the owner)
Targets: docs/specs/pictures/section-by-kind-1.png@5f54457, docs/specs/pictures/section-by-kind-2.png@f4058e4, docs/specs/pictures/section-by-kind-3.png@52d49b0 (owner confirmed)
States: full docs/specs/pictures/section-by-kind-1.png; empty docs/specs/pictures/section-by-kind-1.png; narrow docs/specs/pictures/section-by-kind-2.png
Components: button row, night rectangle (new), agent row, progress bar (new), chip, opened line, question block, status line.
Reuse: `rowsOf`, `pageOf`, `compactLines`, `chip`, `chipButton`, `drawLine`, `withBlock` (`hooks/band/`); `recap` (`ask.tsx`) for Questions; `menu-section.js` for the count; `needsLines` and the due waits (`scripts/story/`).
Replaces in `menu-section.md`: values 1 to 4 (rows, height, how long, compact) and the row texts of value 7.

## Screen brief
- Asked (owner, 23-12): "find how can we display the information better and all the section together: night, close, report, also add /questions next to them, dashboard, recap".
- Agents first, then background commands, set apart by space (owner, over by state).
- "The first column should show the agent, then the title and story, then explore how to display the other information" (owner).
- "I wanted the progress version" (owner, look B over A and C).
- "No need for coloring the full line in red, the error icon says it" (owner). In compact no red outline either.
- "No need for dismiss and extra buttons in the line at the end" (owner).
- "Where is the rectangle for the night run" (owner).
- "Accept the new version and continue" (owner): this draft with progress and rectangle.
- Stands from before: dark look; chips on two lines at most, then "+n more"; X and status icon; End session and ending the night ask first.

## Use cases
- Looks up from the chat: who works on what, how far → Spec value 1
- Something failed and nobody repeats it → Spec value 3
- Something failed and runs again → Spec value 3
- Wonders whether Claude waits for an answer → Spec value 5
- Reads the night's state and ends it → Spec value 6
- Works folded, or in a narrow window → Spec value 7
- Works in a terminal, section on or off → Spec value 8

## User journeys
First and daily:
- 1. two agents and a command run 2. each row reads agent, title with number, progress 3. a row is pressed and its line opens under the title → test: section-progress
- 1. an agent ends 2. a new session starts the same role 3. its row has a bar → test: section-progress
Failure and recovery:
- 1. a command fails 2. the same command starts again 3. the failed row is gone → test: section-repeat
- 1. an agent fails and is not repeated 2. it stays over the user's message 3. pressed, Dismiss takes it away → test: section-repeat
Another person or machine:
- 1. a project without stories 2. Questions has no number, rows have no story number → test: section-progress
Leaving and off: none, `agentsBand: false` keeps its meaning and the status line's rows take over

## Problems
| # | What the user sees | Cause |
|---|---|---|
| 1 | "3 failed" above the agents that work | `rows.mjs` RANK puts failed first across kinds; only Dismiss clears it |
| 2 | One merge as failed and as running | nothing links a repeat to its first try |
| 3 | `cd /c/Users/…` as a name | `register.tsx` `shell`: description, else the raw command |
| 4 | An agent without its story | `todoOf` knows only "#number"; a pull request's number is taken for a story |
| 5 | The time is cut ("<1 m…") | the time column is narrower than its text |
| 6 | The background line has another form | its own last line in `draw.mjs` |
| 7 | The status line knows role, number and age only | `statusline.js` `cell` |

## Spec values
1. **Row**, open view: role icon and name in the role's colour; title bold with its number quiet beside it; progress. Nothing after it: no arrow, Dismiss or other button; no coloured ground.
   - A command: terminal icon, "Command", its description. Without a description: "Background command"; the raw text shows only in the opened line, control signs removed, cut.
   - Agents first, then commands, more space between the two. In each: failed, taking long, standing by, working (longest first), stopped, done.
   - Five lines at most, the paging button included. Two or more failures of one kind share a row ("3 agents", titles, "Failed").
   - The story comes, in this order, from: "story #n" in the start text, a branch name `<type>/<letter>-<n>-…`, "PR #n" through the stories' links, a bare "#n" not after "PR". No match: no number.
2. **Progress.**
   - Working, usual time known: "2 of about 8 min" with a bar filled to that share. Unknown: only "2 min", on the same left edge.
   - Twice the usual time or more: amber clock, "25 min, usually 10", full amber bar. This needs two remembered runs; the bar needs one.
   - Failed: red error icon, "Failed 02:14", no bar. Standing by, stopped and done keep their icon and word with the time.
   - **Usual time** = the median of the last five completed runs, kept across sessions and projects in `$.store` under `usual`: agents by role, commands by description. At most 60 names, the longest unused goes first. Failed, stopped and killed runs do not count; a command without a description is not remembered.
3. **A failed line goes** when the first of these happens:

   | Closes it | Agent | Command |
   |---|---|---|
   | The same work starts again: same role and story (no story: same role and job); same description, letter case and spaces ignored | yes | yes |
   | The user's next message (`BY_USER` origins) | no | yes |
   | Dismiss in the opened line | yes | yes |

   - Opens it: Claude Code's report that it failed. Nobody repeats a failed agent: its row stays until Dismiss, so the user is the one who notices.
   - Only a run that started after the failure closes it.
4. **Opened row** (press on the row's title): one quiet line from the title's edge: "Ran 12 min, opus 5.5", then for a failure Ask why and Dismiss as quiet chips.
   - A shared failure row opens to one line per failure, each with its Dismiss, as far as five lines allow; then "Dismiss all".
   - Opening never makes the open view higher: working rows go behind the paging button first, a failure last. Compact gets one line more, as today.
5. **Buttons**, right side, in pairs with a wider gap between: Questions, Recap · Dashboard, GitHub · End session, fold.
   - Questions runs `$.command.run({ command: "trickster:questions" })` at once, as Recap.
   - It shows how many are open in amber ("Questions 2"): the `needs` lines and the due holds of the status model. None, or not readable: no number.
   - Questions asked only in the chat are not counted.
6. **Night rectangle.** Moon, "Night to 12:00", X and status icon in one violet block, as high as a button, its left edge on the rows' edge. X and status stay two buttons with their names, presses and questions. "Night starting…" and "Night ending…" stand in the same block. Night off: "Start night".
7. **Compact and narrow.**
   - A chip reads role, title, number, progress; its own ground fills from the left in a stronger tone up to the progress (late: full, amber words). Failed: quiet ground, error icon, "failed", first in its kind; no outline.
   - 520 px: moon and "12:00"; Questions, Recap, Dashboard and End are words without icons; GitHub and fold are icons. The time is short: "2 of 8 min", in a chip "2 min". Titles are cut before the number; "usually 10" goes to the opened line.
   - No time, count or state is ever cut.
8. **Terminal.** The same rows and order; a rule under the buttons; a bar of six block characters beside the time, four at 80 columns; the night on a violet ground when the engine can draw it, else violet words.
   - Status line (section off): running agents and commands as role name, title with number, time; five rows, then "+N more". It has no bar and no failures (the sheet shows both, not built): its files hold neither, and `agents-status.js` stays as it is.
   - An agent started without a story number keeps its job's words there.
9. **Height.** App: 137 px calm, 185 px at most in the drawing, so about 197 px with the app's frame (the 191 of `menu-section.md` goes). Terminal 9 lines at most (8 before). A question stands under the buttons in place of the two calmest rows; pressing changes no height.
10. **Unchanged**: every question, its words except "command" for "background task", what is sent, `agentsBand`, VS Code, phone and engines below 2.1.354 as sentences and word buttons (Questions with its number as text; no bar).

## Layout note
| Piece | Stands |
|---|---|
| Night rectangle | left, on the rows' left edge |
| Agent, title, progress | three columns with one left edge each, the same calm and in trouble |
| Bar and time | as drawn in `section-by-kind-1.png` |
| Opened line | from the title's edge |

- Gives way, first to last: "Night to", button icons, "about", "usually 10", titles.

## Touches
**Files and callers**:
- A: `hooks/band/rows.mjs` (`rowsOf`, `usualOf`, order), `hooks/band/register.tsx` (`todoOf`, `upsert`, `shell`, `submitted`), new `hooks/band/usual.mjs` (remembered times), `hooks/band/rows.d.mts`
- B: `hooks/band/draw.mjs`, `hooks/band/compact.mjs`, `hooks/band/pages.mjs`, `hooks/band/sentences.mjs`, `hooks/band/chips.mjs`, `hooks/band/block.tsx`
- C: `hooks/band/buttons.tsx`, `hooks/band/ask.tsx` (`questions`), `hooks/band/icons.mjs`, `scripts/hooks/menu-section.js` (`questions`, `prs`)
- D: `scripts/hooks/statusline.js`, `scripts/story/agent-pulse.js` (`note` also stores the description)
- Docs: `docs/specs/menu-section.md`, `docs/specs/status-line.md`, new `docs/changes/1258-section-by-kind.md`

**Old tests**: `hooks/band/section-rows.test.tsx`, `section-fold.test.tsx`, `section-buttons.test.tsx`, `section-pictures.test.tsx`, `section-spacing.test.tsx`, `section-height.test.tsx`, `band.test.tsx`; `test/unit/agents-band.test.js`, `agents-band-rules.test.js`, `section-columns.test.js`, `menu-section.test.js`, `status-line.test.js`; `test/story/agent-pulse.test.js`
**Lanes**: unit, docs, install, story
**Build items**: 8
**Route**: risky (hook code that every user runs): security-reviewer, test-writer first.
**In flight**: none on these files (open pull requests checked 23-12). `scripts/hooks/agents-status.js` belongs to #1256 and is not touched.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | What a row knows: story, repeat, usual time | 2 |
| B | How rows and chips are drawn | 3 |
| C | Button row: Questions with its number, night rectangle | 2 |
| D | The terminal's status line | 1 |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| State first (first draft) | the owner wants the agent first |
| A: status at the right; C: what it does now | the owner chose progress; C has no data for commands |
| Usual times of this session only (today) | most rows would have no bar |
| Usual times from trickster's facts log | the section reads no files of the project; `$.store` is already there |

Not included: failures and bars in the status line; a command whose end notice is missed; counting questions asked in the chat; light look.

## Design probe
Relies on it: `$.store` is shared by all sessions; two sessions writing at once lose at most one time.
Uncovered: a role whose jobs differ much in length → "about" says it, five runs smooth it; nothing shows that a row can be pressed → First real run.
General form: a row is agent, title, progress on every surface; one function makes its three parts.
Wins: fewer lines, no line that is taken care of, one look says if something is late.
Cost: one small store write per ended run; the count once a minute with the state that is read anyway.
Changeability: a new state is one entry in the state table; the number of remembered runs is one constant.

## Rollout
- With the next version, after `/reload-plugins`. Nothing to migrate: without `usual` in the store the rows show times only.
- `background.json` rows without a description (older ones) show "Background command".

## Contract
- `menu-section.js` `state` adds `questions` (a whole number, or null when not readable) and `prs` ({ "<pull request>": "<story id>" }).
- `$.store` `usual`: { "<role>" or "cmd:<description in small letters>": { runs: [ms, …5], at: ms } }. An unreadable value counts as empty.
- `background.json` rows gain `name` (the description, secrets scrubbed, 80 characters); readers of the other fields are unchanged.

## Test plan
Journey section-progress (`hooks/band/section-progress.test.tsx`):
1. two agents and a command → three rows in the order agent, title with number, progress; no button in a row
2. a role with a remembered time → "2 of about 8 min"; without → "2 min"; twice the time with two runs → "usually"
3. an agent completes, a new session → remembered; a failed one is not
4. a row pressed → "Ran", model; same number of lines
5. `questions` 2 → "Questions 2"; 0 or null → "Questions"; pressed → `trickster:questions` ran once
6. night on → X and status inside one block, both still work
Journey section-repeat (`hooks/band/section-repeat.test.tsx`):
1. a command fails, the same description starts → one row, running
2. another description starts → the failed row stays; the user's message → gone; a notification → stays
3. an agent fails → stays over a message; same role and story starts → gone; another story → stays
4. several failures opened → one Dismiss each, then Dismiss all; dismissed ones stay away after a reload
- Rules: `test/unit/section-rows-rules.test.js`: story from each kind of start text, "PR #634" is never story 634; median, five runs, 60 names, unreadable store; order; no text cut in the progress column at 760 and 520 px; no raw command outside the opened line
- Rules: `test/unit/menu-section.test.js`: `questions`, `prs`, null on an unreadable list; `test/unit/status-line.test.js`: title, command, five rows, "+N more", control signs removed
- First real run: the owner's app after the update: heights, the bar, whether pressing a row is found.
- Test files: `hooks/band/section-progress.test.tsx`, `hooks/band/section-repeat.test.tsx`, `test/unit/section-rows-rules.test.js`, `test/unit/menu-section.test.js`, `test/unit/status-line.test.js`

## Critique
The first draft was read by a second ux-reviewer on 23-12 (5 large, 6 small findings; improved once), before the owner's corrections; that version was not committed.

## Status
- 23-12: spec written, the drawing is final. Not built.
