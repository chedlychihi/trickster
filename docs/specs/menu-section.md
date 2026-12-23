<!-- template: spec v4 -->
# One section above the message box: menu and agents, app and terminal (#1197)

Goal: one **control strip**: who works on what, and the things a user does most, in one place, in the app and in the terminal.
Who: every trickster user, in any project.
Targets: `docs/specs/pictures/menu-section-looks-1.png@890db79`, `-2.png@200672f`, `-3.png@c746bbe`, `-4.png@89537ef`, `-5.png@50f4722`, `-6.png@95bf714`, `-7.png@7c40451`, `-8.png@e4c17f6`, `-9.png@6c00804` (owner confirmed 23-12)
Way: look A as full view, look B as compact view; reasons in `menu-section-looks.md`, problems in `menu-section-problems.md`.
States: quiet, night on, with agents, many agents, several failures, question, waiting, not sent, not started, no repository, compact.
Components: button row, agent row, last line, question block, label.
Not included: an agent that waits for the user's answer; terminals under 80 columns; a frame around other plugins' rows; stopping one agent; choosing the night's end.
Reuse: `hooks/band/` (icons, tones, `cut`, pages), `openUrl`, `githubRepo`, `shortOf`, `nightOn`, `dashboard --ensure` and `--link`. New: question block, label, `scripts/hooks/menu-section.js`.

## Use cases
- Sees who works on what, and what is in trouble → Spec value 1
- Reads and writes in the chat without the section jumping → Spec value 2
- Comes back after a night and finds what failed → Spec value 3
- Wants the section small, and small again tomorrow → Spec value 4
- Opens the dashboard or GitHub → Spec value 5
- Presses a button that matters by accident, and nothing happens → Spec value 6
- Starts or ends a night → Spec value 7
- Ends the session, and the night with it → Spec value 8
- Asks for a recap, or why an agent failed → Spec value 9
- Works in VS Code, on a phone or with an older Claude Code → Spec value 10

## User journeys
First and daily:
- 1. two agents start 2. two rows stand under the buttons 3. one is pressed and shows its job → test: section-rows
- 1. Less is pressed 2. a new session starts compact → test: section-fold
- 1. End session is pressed 2. the question names agents, tasks and the night 3. No changes nothing 4. Yes sends once → test: section-ask
Failure and recovery:
- 1. a background task fails 2. its row stays past 3 minutes 3. Dismiss takes it away → test: section-rows
- 1. the dashboard does not start 2. the reason shows 3. Try again → test: section-buttons
- 1. a yes is not sent 2. the block says so, with the words to type → test: section-ask
Another person or machine:
- 1. a teammate's project has no GitHub repository 2. the other buttons close up → test: section-buttons
- 1. an engine refuses a picture in a button 2. the same buttons as words → test: section-old-engine
Leaving and off:
- 1. `agentsBand` is false 2. no section, no program started → test: section-buttons

## What exists and stays

All read in the code or in Claude Code's type file (2.1.354). Nothing here was tried live.

| Today | Where |
|---|---|
| The band shows agents only: one picture plus Details, Less, +N more; plain text in the terminal | `hooks/band/register.tsx`, `term.mjs` |
| A failed task goes at once, a failed agent after 3 minutes | `hooks/band/rows.mjs` |
| The open state lasts one session; its keys are declared in the module's own type file | `hooks/band/types.d.ts` |
| A picture in a button: desktop only; VS Code and mobile draw the label; a picture alone needs `label`. The terminal has no `Svg` | type file, `ButtonProps`, `SvgProps` |
| `consent` on `$.prompt.submit` makes the turn the person's, once per press | type file |
| `$.ui.ask` backs consent in the terminal only, so the question is our own block | type file |
| The switch hook compares the whole message and does not read who sent it | `scripts/hooks/switch-chat.js` |
| `dashboard --ensure` prints the address or a reason and may take 90 s; `--link` opens the browser signed in | `scripts/dashboard/` |

- Stays: `agentsBand`, role colours (the Check fixer's yellow too), the status line without double agents, other plugins' rows, no section while a survey shows.

## Layout note

| Piece | Stands | Reuses |
|---|---|---|
| Frame | around our rows only; round, 7 px inside; compact has none | `Box` |
| Button row | night at the left; Dashboard, Recap, End session, GitHub, fold at the right | the trial's chips |
| Agent row | sign ›, state, title, role, time; Dismiss at the right edge | `ROLE_ICONS`, `STATE_ICONS`, `TONES`, `cut` |
| Last line | background tasks left, paging button right | today's "+N more" |
| Question block | over the two calmest lines; without agents over the button row | new, one for all messages |
| Label (compact) | second line, two at most, then the count | the agent row's icon and words |

- Space: 4 px between buttons, 7 px between button row, line and rows, columns under each other. Terminal: one space between buttons, no empty line.

| Width | Night | Agent row | Gives way, first to last |
|---|---|---|---|
| App 760 px | text and "End night" | title with number, "failed 02:14, ran 12 min" | title |
| App 520 px | one chip "Night to 12:00" | no number, "at 02:14" | night's text, number, title, a message's reason |
| Terminal 120 | text and `[ End night ]` | number in its own column | title |
| Terminal 80 | `[ Night on ]` | no number, "at 02:14" | night's text, number, title, a message's reason |

- Never gives way: a button of the row, a state word, a count, a time. A question at 520 px and 80 columns has no fold button.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Agent rows | 4 |
| B | Buttons that act at once, and the compact view | 3 |
| C | Buttons that ask or send | 4 |

- A: 1 states, order, how long each stays · 2 app rows, open row, pages, frame · 3 terminal rows · 4 sentences for VS Code and mobile, older engine
- B: 1 `menu-section.js` and its poll · 2 button row with Dashboard and GitHub · 3 compact view, remembered
- C: 1 question block and sending · 2 night · 3 End session · 4 Recap, Ask why
- Order: A, B, C. Each ships alone: a button is drawn only once it works. After A a quiet session still has no row. C starts after the first real run, C4 after #1010.

## Spec values

1. **Rows.** Order: failed, taking long, standing by, working (longest first in each); four rows and one last line, never more. Title: the story's short title, without a story the job's words. `general-purpose` is shown as "Helper".
   - Taking long: twice the usual time or more, known after two ended agents of that role.
   - Several failures share one row ("3 failed"). A pressed row shows job, model and story in the line below it.
   - A paging button names what it hides ("8 more: 7 working, 1 done"); "Back" names the trouble.
2. **Height.** 42 px quiet, 179 px at most; 3 and 8 terminal lines. Opening, paging or asking never changes it. When the place holds less, rows go to the next page; the section never scrolls.
3. **How long.** Failed, background tasks too: until Dismiss. Stopped: until the user's next own message. Done: 3 minutes. Dismissed ones stay away after a reload (`$.store`, one key per session, the newest 20 sessions).
4. **Full or compact.** Full at first. The fold button switches; the choice is the user's, for all projects. Compact: 34 px, with agents 64 px, with a label open 96 px. An open question stays open.
5. **Dashboard and GitHub** act at once, in the default browser, on Windows, macOS and Linux.
   - Dashboard: "Dashboard starting…" cannot be pressed; `--ensure` with a limit of 120 s, then `--link`. On failure: its reason, Try again, Close.
   - GitHub: this project's `origin` on github.com; else no button.
   - `menu-section.js` runs through `hooks/pinned.js`, so only the verified copy answers. Read every 60 s and after a press. Unreadable: the last answer stays; with none yet, no night button.
   - Its answer never holds the dashboard key. Programs get argument lists; no text of an agent or a story becomes an argument.
6. **Asking.** End session and night ask in place; No, or a second press on the same button, closes. Yes works once. The counts follow the agents while the question stands.
   - Not sent: "End session was not sent. Try again, or type "end the session" in the message box."
   - An agent, a timer or a hook never sends: the sending code is reached only from a button's press.
7. **Night.** "Start a night run until 12:00?" says "Claude may merge risky changes without asking."; with auto merge off "Merges still need your yes." Yes stands for `night run until 12:00`, ending for `night run off`.
   - The button shows what the switch says, never what was pressed. No change after 60 s: not sent.
   - Ended meanwhile: "The night run has already ended."; nothing is sent.
   - Until open question 1 is settled, Yes puts the words in the message box and the user's Enter sends them. The block says "Press Enter to start the night run." A box with text in it is never overwritten: "Send or clear your text first."
8. **End session.** Yes sends `end the session`. With a night on it is `end the session and the night run`: one new phrase of the switch hook, which only turns off. It changes the switch, so it goes the night's way (value 7).
9. **Recap and Ask why** send at once. Recap runs skill `recap`; before any work: "Nothing to recap yet." Ask why sends role, job (cleaned, 200 characters) and story as a question; the row says "Reason not known."
10. **Other surfaces.** VS Code and mobile: one sentence a row, buttons as words. Mobile has no Dashboard button: the address works on the computer only.
    - An engine that refuses a picture in a button (before 2.1.354 by the job card, not checked): the same row with word buttons, chosen when the first drawing fails. No version is asked for.
    - An error in the section draws nothing and stops no prompt, tool or agent.

## Open questions
1. **May a press on "Yes, start" switch the night by itself?** Read: Claude Code proves a press only to a plugin's module (`next.origin.isByPerson`). The settings hook that sets the switch gets no such proof in its documented input.
   - Recommended: no, until the first real run shows a mark in that hook's own input that a sent text cannot fake. Then Yes sends by itself, as on sheet 7. The guard is not loosened to get there.
2. **Existing gap:** that hook does not ask who sent a message, so any plugin's `night run until 12:00` may count as the owner's (read, not tried). Recommended: refuse plugin messages without a proven press, as its own risky fix before part C.

## Touches
**Files and callers**:
- A: `hooks/band/register.tsx`, `rows.mjs`, `draw.mjs`, `term.mjs`, `icons.mjs`, `types.d.ts`, `rows.d.mts`, `draw.d.mts`; new `pages.mjs`, `sentences.mjs`, each with its `.d.mts`
- B: new `scripts/hooks/menu-section.js` (calls `scripts/dashboard/key-cli.js`, `scripts/dashboard/prs.js`, `scripts/story/short.js`, `scripts/lib/switches.js`), new `hooks/band/buttons.tsx`, `compact.mjs`, `chips.mjs`
- C: new `hooks/band/ask.tsx`; `scripts/hooks/switch-chat.js` (one phrase), `skills/session-end/SKILL.md`, `skills/orchestrate/modes.md`
- Docs: `docs/specs/agents-band.md` (values 2 to 4 point here), new `docs/changes/1197-menu-section.md`

**Old tests**:
- `hooks/band/band.test.tsx`: the Details, Less, "+N more", page and scroll tests are rewritten; "the terminal gets a plain bar: … no button" is reversed
- `test/unit/agents-band-rules.test.js`: the order, 3 minutes and Details tests change; `test/helpers/band-view.js` follows
- `test/unit/agents-band.test.js`: "the band's sources start no program, …" allows exactly the calls of values 3 to 9; "seven at once…", "under 480 wide…", "five rows at most…" change

**Lanes**: unit, docs, install
**Build items**: 11
**Route**: risky (process start, owner switch, hook): security-reviewer, test-writer first.
**In flight**: #1191 also changes `skills/session-end/SKILL.md`. #1193 and #965 share no file with this story (branches read 23-12). #1010 also changes `skills/orchestrate/modes.md` and merges first.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| `$.ui.ask` for the question | consent in the terminal only; not in place |
| `Link` for the Dashboard | takes `https:` only |
| The module sets the switch itself | goes round the owner's guard |
| One picture for all rows | no part of a picture can be pressed |

## Design probe
Uncovered: 12 agents and a question in a low window → Spec value 2 (rows go to the next page).
General form: a row of actions, a list by urgency, one block that asks.
Wins: failures are not missed; daily actions need no typed words.
Cost: a quiet session loses 42 px (34 compact); one small program a minute.
Changeability: a new button is one entry: name, icon, press, and a question or none.

## Rollout
- No config or state format change; `agentsBand: false` turns all of it off, as today.
- Without a saved choice: full view.

## Contract
- `menu-section.js`: in `{"do":"state"}` or `{"do":"github"}`; out one JSON line `{ dir, night, autoMerge, repo, titles }` or `{ ok, reason }`. Any other `do` is refused.
- `$.store`: `fold` = `full` or `compact`; `dismissed/<session>` = list of ids.

## Test plan
Journey section-rows (`hooks/band/section-rows.test.tsx`):
1. two agents and a task run; the task fails; 4 minutes pass → its row is still there
2. Dismiss → gone, also after a reload
Journey section-fold (`hooks/band/section-fold.test.tsx`):
1. Less, then a new session → compact; More → full
Journey section-buttons (`hooks/band/section-buttons.test.tsx`):
1. Dashboard → waiting text, then the reason of a failed start, then Try again
2. no repository → no GitHub; `agentsBand` false → no row, no program
Journey section-ask (`hooks/band/section-ask.test.tsx`):
1. End session, No → nothing sent; Yes pressed twice → sent once, with `consent`
2. a refused send → the not-sent sentence; a draft in the box → left as it is
Journey section-old-engine (`hooks/band/section-old-engine.test.tsx`):
1. a button with a picture throws → word buttons, all names there

- Rules (`test/unit/menu-section.test.js`): state words, order, four widths, heights; a bad `do` refused; no key in the answer; the new phrase never turns a night on.
- First real run, before part C, app and terminal, throwaway project: a press that calls `$.prompt.submit({ text: "night run until 12:00", consent })`, and the same text sent without a press. Compare what the switch hook gets.
  - No difference there: value 7's Enter way stays. `consent` refused: Recap, Ask why and End session take the Enter way too.
  - The message box cannot be filled either (`no_composer`): the block shows the words to type.
- Can still fail: real heights in the app, letter width in a terminal, picture buttons on an older engine.
- Test files: `hooks/band/section-rows.test.tsx`, `hooks/band/section-fold.test.tsx`, `hooks/band/section-buttons.test.tsx`, `hooks/band/section-ask.test.tsx`, `hooks/band/section-old-engine.test.tsx`, `test/unit/menu-section.test.js`

## Critique

## Status
- 23-12: spec written; a critic reads it next. Nothing built, nothing tried live.
