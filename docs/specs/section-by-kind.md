<!-- template: spec v4 -->
# The section above the message box: agent, title, progress (#1258)

Goal: one look at the section says who works on what, how far it is, what is in trouble and what can be done, with nothing that is already taken care of.
Who: every trickster user, all day, in the desktop app and in the terminal.
Way: short (one section, one draft, corrected with the owner)
Targets: docs/specs/pictures/section-by-kind-1.png@5f54457, docs/specs/pictures/section-by-kind-2.png@f4058e4, docs/specs/pictures/section-by-kind-3.png@52d49b0 (owner confirmed)
States: full docs/specs/pictures/section-by-kind-1.png; empty docs/specs/pictures/section-by-kind-1.png; narrow docs/specs/pictures/section-by-kind-2.png
Components: variant button row, new night rectangle, variant agent row, new progress bar, variant chip, variant opened line, same question block, variant status line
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
   - The story comes, in this order, from: "story #n" in the start text; a branch name `<type>/<letter>-<n>-…`; "PR n", "PR #n" or a `/pull/n` link, when exactly one story has it; a bare "#n" in the description or the start text's first line, not after "PR".
   - The start text gives this ordered list of references (`#1256`, `PR 634`), kept with the agent. Drawing and "same work" both resolve it with the newest `titles` and `prs`; the first that is a story of this project counts. No match: the job's words, no number.
2. **Progress.**
   - Working, usual time known: "2 of about 8 min" with a bar filled to that share. Unknown, or under 1 min: only "2 min", on the same left edge.
   - Over the usual time, not yet taking long: "15 min, usually 10" in the normal grey, bar full and grey. The usual time is always in minutes: "50 of about 70 min", "1 h 05, usually 45". When it does not fit, "about" goes first.
   - **Taking long**: more than twice the usual time and longer than each remembered run, from three remembered runs on: "25 min, usually 10" in amber with a full amber bar, no clock. Where "usually" is left out (520 px, its chips, 80 columns) the amber clock stands in the bar's place. The bar alone needs one run.
   - Failed: red error icon, "Failed 02:14", no bar. Standing by, stopped and done keep their icon and word with the time.
   - **Usual time** = the median of the last five runs that count, kept across sessions in `$.store` under `usual`: agents by role, commands by a short hash of project folder and description. At most 60 names, the longest unused goes first.
   - A run counts only when this session saw it start and saw its report `completed`. Not counted: failed, stopped, killed, first seen ended, gone from the list without a report, the later part of a resumed agent, a command without a description. Time spent standing by is part of the run; its end is value 3's.
   - Numbers: the median in whole minutes, rounded; of two or four runs the longer of the middle two; a median under 60 s counts as unknown. Running time is rounded down, as shown. Over: shown minutes above the usual. Taking long: shown minutes above twice the usual and above the longest remembered run, rounded down (20 of 10 is grey, 21 amber).
   - Written with the store's version check and one retry; a second conflict drops this one time.
3. **A failed line goes** when the first of these happens:

   | Closes it | Agent | Command |
   |---|---|---|
   | The same work starts again: same role and story (no story: same role and job); same command text, else same description; letter case and spaces ignored | yes | yes |
   | The user's next message (`BY_USER` origins), when the failure is at least 10 s old | no | yes |
   | Dismiss in the opened line | yes | yes |

   - **Opens it**: an agent's end is its `agent.report` (the hook returns what `next(e)` answers, unchanged); a command's end is its notice in `session.append`. Without a report (an engine that has none), the first look that sees an agent ended gives the time. The first end known sets the time; a later one never moves it.
   - An agent listed as running after its report is the same run, unless its `lastRequest.at` is later than its end.
   - A start closes the failure of the same work that ended before it.
   - After a reload a failed agent that is still listed shows "Failed" without a time.
   - Another agent of the same role and story was at work when it failed: only Dismiss closes it, because a later start may be for another part.
   - A closed failure is stored with the dismissed ids, an agent's references by its id, both under the session's key: a reload brings neither back wrong.
   - Nobody repeats a failed agent: its row stays until Dismiss, so the user is the one who notices. The command's text stays in memory, never in the store.
4. **Opened row** (press on the row's title): one quiet line from the title's edge: "Ran 12 min, opus 5.5", then for a failure Ask why and Dismiss as quiet chips.
   - A shared failure row opens to one line per failure, each with Ask why and Dismiss, as far as five lines allow; then "Dismiss all". Failures that do not fit are counted in the paging button and come first on its next page; the button then says how many it takes ("Dismiss all 5").
   - With one or two rows the opened line adds one line. From three rows on the height stays: working rows go behind the paging button first, a failure last. Compact gets one line more, as today.
5. **Buttons**, right side, in pairs with a wider gap between: Questions, Recap · Dashboard, GitHub · End session, fold.
   - Questions runs `$.command.run({ command: "trickster:questions" })` at once, as Recap.
   - It shows how many are open in amber ("Questions 2"): the lines of `needsLines`, the open notes of the plan and the due holds. Never `low` or `red` lines; a story's proposals count as one; `merge` lines count only with auto merge off, because Claude does those itself.
   - No list or an unreadable part: null; an empty list: 0. Both show no number. Questions asked only in the chat are not counted.
6. **Night rectangle.** Moon, "Night to 12:00", X and status icon in one violet block, as high as a button, its left edge on the rows' edge. X and status stay two buttons with their names, presses and questions. "Night starting…" and "Night ending…" stand in the same block. Night off: "Start night".
   - Built as three `Svg` pieces without a gap: moon and text (round left corners), X, status (round right corners); X and status are `plain` buttons. A `Box` has no round corners without a border.
7. **Compact and narrow.**
   - A chip reads role, title, number, progress; its own ground fills from the left in a stronger tone up to the progress (late: full, amber words "25 min, usually 10"). The words keep a contrast of 4.5 on the stronger tone in every role colour. Failed: quiet ground, error icon, "failed", first in its kind; no outline. A shared failure chip opens one line: the titles, cut, then "Dismiss all"; Ask why and single Dismiss stand in the open view only.
   - 520 px: moon and "12:00"; Questions, Recap, Dashboard and End are words without icons; GitHub and fold are icons. The time is short: "2 of 8 min", in a chip "2 min". Titles are cut before the number; "usually 10" goes to the opened line.
   - No time, count or state is ever cut.
8. **Terminal.** The same rows and order; a rule under the buttons; a bar of six block characters beside the time, four at 80 columns; the night on a violet ground.
   - No blank line between agents and commands. The role column holds the longest name of the role table and one space; the title gives way. A role name of trickster is never cut, another plugin's longer one is.
   - Status line (section off): running agents only, as role name, title with number, time; five rows, then "+N more". Title: the job's words of `agents-active.json`, without a read of the story list; its leading `#n` stands once, after the title. The role name comes from `look(roleOf(role))` of `hooks/band/rows.mjs`, loaded with `import()`; if that fails, the raw name.
   - It has no commands, no bar and no failures (the sheet shows them, not built): `background.json` has no end of a command, the list drops failed agents, and `agents-status.js` stays as it is.
9. **Height.** App: 137 px calm, 185 px at most in the drawing, so about 197 px with the app's frame (the 191 of `menu-section.md` goes). Terminal 9 lines at most (8 before). A question stands under the buttons in place of the two calmest rows, so it changes no height; the opened row as in value 4.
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
- A: `hooks/band/rows.mjs` (`rowsOf`, `usualOf`, order), `hooks/band/register.tsx` (`upsert`, `poll`, `spawned`, `appended`, `submitted`, new hook `agent.report`; at 255 of 260 lines, so `todoOf` and `shell` move out), new `hooks/band/work.mjs` (story of a start text, same work, which failure closes), new `hooks/band/usual.mjs` (remembered times), their `.d.mts`, `scripts/hooks/menu-section.js` (`prs`); `test/helpers/section-kit.ts` (store with versions; ids apart from descriptions; the command's text as a parameter), the store mock of `hooks/band/band.test.tsx`
- B: `hooks/band/draw.mjs`, `hooks/band/compact.mjs`, `hooks/band/pages.mjs`, `hooks/band/sentences.mjs`, `hooks/band/chips.mjs`, `hooks/band/block.tsx`
- C: `hooks/band/buttons.tsx`, `hooks/band/ask.tsx` (`questions`), `hooks/band/icons.mjs`, `scripts/hooks/menu-section.js` (`questions`)
- D: `scripts/hooks/statusline.js`
- Docs: `docs/specs/menu-section.md`, `docs/specs/status-line.md`, new `docs/changes/1258-section-by-kind.md`

**Old tests**: `hooks/band/section-rows.test.tsx`, `section-fold.test.tsx`, `section-buttons.test.tsx`, `section-pictures.test.tsx`, `section-spacing.test.tsx`, `section-height.test.tsx`, `section-old-engine.test.tsx`, `band.test.tsx`; `test/unit/agents-band.test.js`, `agents-band-rules.test.js`, `section-columns.test.js`, `menu-section.test.js`, `status-line.test.js`; `test/install/status-line.test.js` (`/builder.*#785/`)
**Lanes**: all (`test/helpers/**`)
**Build items**: 9
**Route**: risky (hook code that every user runs): security-reviewer, test-writer first.
**In flight**: none on these files (open pull requests checked 23-12). `scripts/hooks/agents-status.js` belongs to #1256 and is not touched.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | What a row knows: story, repeat, usual time | 3 |
| B | How rows and chips are drawn | 3 |
| C | Button row: Questions with its number, night rectangle | 2 |
| D | The terminal's status line | 1 |

One branch, in this order: A and C both change `menu-section.js` and its test.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| State first (first draft) | the owner wants the agent first |
| A: status at the right; C: what it does now | the owner chose progress; C has no data for commands |
| Usual times of this session only (today) | most rows would have no bar |
| Usual times from trickster's facts log | the section reads no files of the project; `$.store` is already there |

Not included: commands, failures and bars in the status line; a command whose end notice is missed; counting questions asked in the chat; light look.

## Design probe
Relies on it: `$.store` is shared by all sessions; the version check keeps two writers apart.
Uncovered: a role whose jobs differ much in length → "about" says it, and late needs more than the longest remembered run (twice the median alone marked 29 % of good runs, measured 23-12); nothing shows that a row can be pressed → First real run.
General form: a row is agent, title, progress on every surface; one function makes its three parts.
Wins: fewer lines, no line that is taken care of, one look says if something is late.
Cost: one small store write per ended run; the count once a minute (about 0.1 s: story list and facts).
Changeability: a new state is one entry in the state table; the number of remembered runs is one constant.

## Rollout
- With the next version, after `/reload-plugins`. Nothing to migrate: without `usual` in the store the rows show times only.

## Contract
- `menu-section.js` `state` adds `questions` (a whole number, or null when not readable) and `prs` ({ "<pull request>": "<story id>" }).
- `prs` leaves out a pull request that more than one story has.
- `$.store` `usual`: { "<role>" or "cmd:<hash>": { runs: [ms, …5], at: ms } }; `story/<session>`: { "<agent id>": ["#1256", "PR 634"] }. An unreadable value counts as empty; the newest 20 sessions stay, as for `dismissed/`.

## Test plan
Journey section-progress (`hooks/band/section-progress.test.tsx`):
1. two agents and a command → three rows in the order agent, title with number, progress; no button in a row
2. a role with a remembered time → "2 of about 8 min"; without → "2 min"; over twice the median and over the longest of three runs → "usually"
3. an agent completes, a new session → remembered; not remembered: failed, first seen ended, gone without a report, a resumed part
4. a row pressed with 1, 2, 3 and 5 rows → "Ran", model; one line more, one more, same, same
5. `questions` 2 → "Questions 2"; 0 or null → "Questions"; pressed → `trickster:questions` ran once
6. night on → X and status inside one block, both still work
Journey section-repeat (`hooks/band/section-repeat.test.tsx`):
1. a command fails, the same text starts under another description → one row, running; the same description with another text → also
2. another command starts → the failed row stays; the user's message 10 s later → gone, 5 s later → stays; a notification → stays
3. an agent fails → stays over a message; same role and story starts 5 s after the notice, then the 15 s look → one row, running; another story → stays; the look first, the report later → the first time stays; a report while the agent is still listed as running → no new run
   - two builders of one story, one fails, a third starts → the failure stays; a reload → a closed failure stays away
4. several failures opened → Ask why and Dismiss each, then Dismiss all; five failures → the hidden ones are counted; dismissed ones stay away after a reload
- Rules: `test/unit/section-rows-rules.test.js`: story from each kind of start text, "PR #634" is never story 634, a number that is no story here shows none, a pull request of two stories gives none; median and rounding (20 of 10, 21 of 10, 40 s), five runs, 60 names, unreadable store; order; no text cut in the progress column at 760 and 520 px (15 min of 10, 65 of 45, 50 of 70), "Security reviewer" whole at 520 px and 80 columns, contrast 4.5 on each chip tone; no raw command outside the opened line
- Rules: `test/unit/menu-section.test.js`: `questions` (notes yes, `low` and `red` no, `merge` only with auto merge off), `prs`, null on an unreadable list; `test/unit/status-line.test.js`: title, five rows, "+N more", control signs removed
- First real run: the owner's app after the update: heights, the bar, whether pressing a row is found.
- Test files: `hooks/band/section-progress.test.tsx`, `hooks/band/section-repeat.test.tsx`, `test/unit/section-rows-rules.test.js`, `test/unit/menu-section.test.js`, `test/unit/status-line.test.js`

## Critique
Draft read: ux-reviewer 23-12 at 7ae121ad2f18f6e96905362c8c84bed9017b4b2e
- 5 findings, all taken as words, no new drawing: over the usual time, the clock, the shared failure row, long role names, no blank line in a terminal: values 2, 4, 7, 8
- The first draft was read by a second ux-reviewer on 23-12 (5 large, 6 small findings; improved once), before the owner's corrections; that version was not committed.
Critic: spec-reviewer 23-12 at 803b47ce, 8 findings, all taken
- 1: `background.json` has no end: agents only in the status line, value 8
- 2: 29 % false alarms, wrong runs: value 2
- 3: a failure's time is its notice: value 3
- 4: command text before description, hashed key: values 2, 3; the "same folder" condition declined: a session works in one project
- 5: reload, two builders, one start one failure: value 3; the owner's answer stands that a command goes with their next message, also after a night: it is on screen until they write
- 6: order of story sources, only stories of this project: value 1, `prs` in part A
- 7: what the number counts: value 5
- 8: height with one or two rows, night block as `Svg`, 260 lines, install test: values 4, 6, 9, Touches
Critic: spec-reviewer 23-12 at d7cf0d53 (builder pass), 6 findings, all taken
- 1: an agent's end is `agent.report`: value 3
- 2: references kept, resolved late: value 1, Contract
- 3: test kit, one old test, lanes: Touches
- 4: median and rounding: value 2
- 5: a shared failure chip opened: value 7
- 6: names and titles of the status line: value 8
- Its simpler rule is taken: a start closes the same work that failed before it
Owner: agreed 23-12, values 43bb765a, main 09ea1d061

## Status
- 23-12: spec written, the drawing is final. Not built.
