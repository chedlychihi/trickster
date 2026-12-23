<!-- template: spec v4 -->
# One section above the message box: menu and agents, app and terminal (#1197)

Goal: one **control strip**: who works on what, and what a user does most, in one place.
Who: every trickster user.
Targets: `docs/specs/pictures/menu-section-looks-1.png@409a69e`, `-2.png@1d4fc3b`, `-3.png@b49a206`, `-4.png@c685690`, `-5.png@e2f15ed`, `-6.png@17f3d98`, `-7.png@c10762b`, `-8.png@0ac8281`, `-9.png@93725c9` (owner confirmed)
Way: look A as full view, look B as compact view; see `menu-section-looks.md`, `menu-section-problems.md`.
States: full -3.png; empty -1.png; narrow -8.png
Other states: night on, many agents, several failures, question, press Enter, waiting, not sent, not started, no repository.
Components: button row, agent row, last line, block, label.
Not included: an agent that waits for the user's answer; terminals under 80 columns; a frame around other plugins' rows; stopping one agent; choosing the night's end; a night status inside the section.
Reuse: `hooks/band/` (icons, tones, `cut`, pages), `openUrl`, `githubRepo`, `shortOf`, `nightOn`, `dashboard --ensure` and `--link`, `story status --since`.

## Use cases
- Sees who works and what is in trouble → Spec value 1
- Reads and writes without the section jumping → Spec value 2
- Comes back after a night and finds what failed → Spec value 3
- Wants the section small, and small again tomorrow → Spec value 4
- Opens the dashboard or GitHub → Spec value 5
- Presses a button by accident, and nothing happens → Spec value 6
- Starts or ends a night, or asks how it goes → Spec value 7
- Ends the session, and the night with it → Spec value 8
- Asks for a recap, or why an agent failed → Spec value 9
- Works in VS Code, on a phone or an older engine → Spec value 10

## User journeys
First and daily:
- 1. two agents start 2. two rows stand under the buttons 3. one is pressed and shows its job → test: section-rows
- 1. Less is pressed 2. a new session starts compact → test: section-fold
- 1. Start night, Yes 2. the words stand in the message box 3. the user's Enter starts the night → test: section-ask
- 1. a night is on 2. the status icon is pressed 3. the answer comes in the chat, a draft in the box stays → test: section-ask
Failure and recovery:
- 1. a background task fails 2. its row stays past 3 minutes 3. Dismiss takes it away → test: section-rows
- 1. the dashboard does not start 2. the reason shows 3. Try again → test: section-buttons
- 1. the box refuses the words 2. the block shows what to type → test: section-ask
Another person or machine:
- 1. a teammate's project has no GitHub repository 2. the other buttons close up → test: section-buttons
- 1. an engine below 2.1.354 2. the same buttons as words → test: section-old-engine
Leaving and off:
- 1. End session, Yes 2. the session ends, a night with it → test: section-ask
- 1. `agentsBand` is false 2. no section, no program started → test: section-buttons

## What exists and stays

From the code or Claude Code's type file (2.1.354), not tried live.

| Today | Where |
|---|---|
| The band shows agents only: one picture plus Details, Less, +N more; plain text in the terminal | `hooks/band/register.tsx`, `term.mjs` |
| A failed task goes at once, a failed agent after 3 minutes | `hooks/band/rows.mjs` |
| A picture in a button: desktop only; VS Code and mobile draw the label. The terminal has no `Svg` | type file |
| `consent` on `$.prompt.submit` makes the turn the person's, once per press; `$.ui.ask` backs it in the terminal only | type file |
| The switch hook compares the whole message; its input documents `source`, which it does not read | `scripts/hooks/switch-chat.js` |
| `dashboard --ensure` prints the address or a reason and may take 90 s; `--link` opens the browser signed in | `scripts/dashboard/` |

- Stays: `agentsBand`, role colours, the status line without double agents, no section while a survey shows.

## Layout note

| Piece | Stands | Reuses |
|---|---|---|
| Frame | around our rows only; round, 7 px inside; compact has none | `Box` |
| Button row | night and its status icon left; Dashboard, Recap, End session, GitHub, fold right | the trial's chips |
| Agent row | sign ›, state, title, role, time; Dismiss at the right edge | `ROLE_ICONS`, `STATE_ICONS`, `TONES`, `cut` |
| Last line | background tasks left, paging button right | today's "+N more" |
| Block | over the two calmest lines; without agents over the button row | new, one for questions and messages |
| Label (compact) | second line, two at most, then the count | the agent row's icon and words |

- Space: 4 px between buttons, 7 px between button row, line and rows, columns under each other. Terminal: one space between buttons, no empty line.

| Width | Night on, then status | Agent row | Gives way, first to last |
|---|---|---|---|
| App 760 px | text, X ("End night"), speech bubble; 28 px, violet, name on hover | title with number, "failed 02:14, ran 12 min" | title |
| App 520 px | "Night to 12:00" without its moon, X, bubble | no number, "at 02:14" | night's text, number, title, a message's reason |
| Terminal 120 | text, `[ x ]`, `[ Status ]` | number in its own column | title |
| Terminal 80 | `Night [x] Status` | no number, "at 02:14" | night's text, number, title, a message's reason |

- Never gives way: a button, the fold button beside a block, a state word, a count, a time, words to type (there "Try again" goes first).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Agent rows | 3 |
| B | Buttons that act at once, and the compact view | 4 |
| C | Buttons that ask or send | 2 |

- A: 1 states, order, how long each stays · 2 app rows, open row, pages, frame · 3 terminal rows, texts of the other surfaces. Titles are the job's words until B
- B: 1 `menu-section.js` and its poll, short titles · 2 the block · 3 button row with Dashboard and GitHub · 4 compact view, remembered
- C: 1 night with its status icon, End session · 2 Recap, Ask why
- Each ships alone, in this order: a button is drawn only once it works. After A a quiet session still has no row. C starts after #851 and the first real run, C2 after #1010.

## Spec values

1. **Rows.** Order: failed, taking long, standing by, working (longest first in each); four rows and one last line, never more. Title: the story's short title, without a story the job's words. `general-purpose` is shown as "Helper".
   - Taking long: twice the usual time or more, known after two ended agents of that role.
   - Several failures share one row ("3 failed"); opened, each has Dismiss, and the last line "Dismiss all". A pressed row shows job, model and story in the line below it.
   - A paging button names what it hides ("8 more: 7 working, 1 done"); "Back" names the trouble.
2. **Height.** 42 px quiet, 179 px at most; 3 and 8 terminal lines. Opening, paging or asking never changes it. When the place holds less, rows go to the next page; the section never scrolls.
3. **How long.** Failed, background tasks too: until Dismiss. Stopped: until the user's next own message (value 7's hook). Done: 3 minutes. Dismissed ones stay away after a reload (`$.store`, one key per session, the newest 20 sessions).
4. **Full or compact.** Full at first. The fold button switches; the choice is the user's, for all projects. Compact: 34 px, with agents 64 px, with a label open 96 px. Several failures share one label, with "Dismiss all" when open; several long ones too ("2 taking long"). An open block stays open.
5. **Dashboard and GitHub** act at once, in the default browser, on Windows, macOS and Linux.
   - Dashboard: "Dashboard starting…" cannot be pressed; `--ensure` with a limit of 120 s, then `--link`. On failure: its reason, Try again, Close.
   - GitHub: this project's `origin` on github.com; else no button.
   - `menu-section.js` runs through `hooks/pinned.js`, so only the verified copy answers. Read every 60 s and after a press. Unreadable: the last answer stays; with none yet, no night button.
   - Its answer never holds the dashboard key. Programs get argument lists; no text of an agent or a story becomes an argument.
6. **Asking.** End session and night ask in place; No, or a second press on the same button, closes. Yes works once. The counts stay current. Only a press sends, never an agent, timer or hook.
7. **Night.** "Start a night run until 12:00?" says "Claude may merge risky changes without asking."; at 80 columns "Merges risky work unasked."; with auto merge off "Merges still need your yes."
   - **The Enter is the owner's own step** (owner, 23-12). Yes reads the box. Text in it: "Send or clear your text first." Empty: `night run until 12:00` (ending: `night run off`) goes in with mode `append`, done only when the returned text equals these words.
   - Then "Press Enter to start the night run." (ending: "to end") and Close; terminal: "Press Esc, then Enter …". The user changes or empties the box: the block closes. Any refusal: "Type "night run until 12:00" in the message box."
   - Only when the module's `prompt.submit` hook sees these words with `origin.kind` `composer`: "Night starting…", and the state is read at once. No change 60 s after that Enter: "The night run did not start." (ending: "did not end").
   - Ended meanwhile: "The night run has already ended."; nothing goes in the box.
   - **Status icon**, only while a night is on, not while starting or ending. A press sends at once with `$.prompt.submit` (`asUser`, `consent`); the message box is not touched. The answer comes in the chat, after Claude's current one: `Night status, change nothing: run "trickster story status --no-file --since <start>". Answer in at most 6 short lines: on until <end>, on since, merged, being built, failed, waits for me.`
8. **End session.** Yes sends `end the session` at once. Not sent: "End session was not sent. Try again, or type "end the session" in the message box."
   - With a night on it goes value 7's way with `end the session and the night run`: "Press Enter to end the session and the night run.", "Night ending…" and "Ending…" only after that Enter; a failure names these words.
   - One new whole-message pattern of the switch hook; it gives only `nightRun` `off`. The night belongs to the clone, so it ends for its other open sessions too.
9. **Recap and Ask why** send at once. Recap: `$.command.run({ command: "trickster:recap" })`, always; with nothing merged the recap's own sentence says so in the chat. Ask why sends role, job (cleaned, 200 characters) and story as a question; the row says "Reason not known."
10. **Other surfaces.** VS Code and mobile: one sentence a row, buttons as words ("End night", "Night status"). Mobile has no Dashboard button: the address works on the computer only.
    - `$.session.version()` is read once: pictures in buttons from 2.1.354; below it or unreadable, words.
    - An error in the section draws nothing and stops no prompt, tool or agent.

## Touches
**Files and callers**:
- A: `hooks/band/register.tsx`, `rows.mjs`, `draw.mjs`, `term.mjs`, `icons.mjs`, `types.d.ts`, `rows.d.mts`, `draw.d.mts`; new `pages.mjs`, `sentences.mjs`, each with its `.d.mts`
- B: new `scripts/hooks/menu-section.js` (calls `scripts/dashboard/key-cli.js`, `scripts/dashboard/prs.js`, `scripts/story/short.js`, `scripts/lib/switches.js`), new `hooks/band/block.tsx`, `buttons.tsx`, `compact.mjs`, `chips.mjs`
- C: new `hooks/band/ask.tsx`; `scripts/hooks/switch-chat.js` (one pattern), `skills/session-end/SKILL.md`, `skills/orchestrate/modes.md`
- Docs: `docs/specs/agents-band.md` (values 2 to 4 point here), new `docs/changes/1197-menu-section.md`

**Old tests**:
- `hooks/band/band.test.tsx`: Details, Less, "+N more", page and scroll tests rewritten; "the terminal gets a plain bar: … no button" reversed
- `test/unit/agents-band-rules.test.js`: order, 3 minutes, Details; `test/helpers/band-view.js` follows
- `test/unit/agents-band.test.js`: "the band's sources start no program, …" allows exactly the calls of values 3 to 10; three layout tests change

**Lanes**: unit, docs, install
**Build items**: 9
**Route**: risky (process start, owner switch, hook): security-reviewer, test-writer first.
**In flight**: #851 merges before part C: it makes the chat hooks check who sent a message. #1010 also changes `skills/orchestrate/modes.md` and merges first. #1191 also changes `skills/session-end/SKILL.md`.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| `$.ui.ask` for the question | consent in the terminal only; not in place |
| The module sets the switch | goes round the owner's guard |
| A night status command | `story status --since` has the facts |

## Design probe
Uncovered: 12 agents and a question in a low window → Spec value 2.
General form: actions, a list by urgency, one block that asks.
Wins: no missed failure, few typed words.
Cost: 42 px in a quiet session (34 compact); one small program a minute.
Changeability: a new button is one entry.

## Rollout
- No format change; `agentsBand: false` turns all of it off.

## Contract
- `menu-section.js`: in `{"do":"state"}` or `{"do":"github"}`; out one JSON line `{ dir, night, nightSince, autoMerge, repo, titles }` or `{ ok, reason }`. Any other `do` is refused.
- `$.store`: `fold` = `full` or `compact`; `dismissed/<session>` = list of ids.

## Test plan
Journey section-rows (`hooks/band/section-rows.test.tsx`):
1. a task fails; 4 minutes pass → its row is still there
2. Dismiss → gone, also after a reload
Journey section-fold (`hooks/band/section-fold.test.tsx`):
1. Less, then a new session → compact; More → full
Journey section-buttons (`hooks/band/section-buttons.test.tsx`):
1. Dashboard → waiting text, then the reason of a failed start, then Try again
2. no repository → no GitHub; `agentsBand` false → no row, no program
Journey section-ask (`hooks/band/section-ask.test.tsx`):
1. End session, No → nothing sent; Yes pressed twice → sent once, with `consent`
2. Start night, Yes → words in the box, "Night starting…" only after a `composer` submit
3. a draft in the box, each refusal, other text returned → draft kept, words to type
4. status icon → sent once, draft kept; no night → no icon
Journey section-old-engine (`hooks/band/section-old-engine.test.tsx`):
1. version 2.1.353 or unreadable → word buttons, all names there

- Rules (`test/unit/menu-section.test.js`): state words, order, four widths, heights; a bad `do` refused; no key in the answer; the new pattern gives only `nightRun` `off`, and extra words, a time or a cap match nothing.
- First real run, before part C, app and terminal, throwaway project:
  - Yes fills the box; which `origin.kind` the Enter has; whether the module sees an emptied box; whether Enter alone works in the terminal (then "Press Enter" there too).
  - The status message is sent by a press while the box holds text. `consent` refused: Ask why and End session take the Enter way, the status goes without it.
- Can still fail: real heights, letter width in a terminal, length of the status answer.
- Test files: `hooks/band/section-rows.test.tsx`, `hooks/band/section-fold.test.tsx`, `hooks/band/section-buttons.test.tsx`, `hooks/band/section-ask.test.tsx`, `hooks/band/section-old-engine.test.tsx`, `test/unit/menu-section.test.js`

## Critique
Critic: spec-reviewer 23-12 at 4f1b7d54, 8 findings, all taken
- 1: the box is read first, filled with `append`, checked by the returned text; each refusal shows the words to type (value 7)
- 2: "Night starting…" and the 60 s begin at the user's Enter, seen by the module's own hook; a changed box closes the block (values 3, 7)
- 3: the sender check of the chat hooks belongs to #851, which merges before part C; the claim about the hook's input is corrected (What exists, Touches)
- 4: Recap always runs the recap; the "Nothing to recap yet" block is gone (value 9)
- 5: the engine's version decides between pictures and words (value 10)
- 6: parts are 3, 4 and 2 build items, each ships alone (Parts)
- 7: the phrase is one whole-message pattern, off only, with its own texts and tests; it ends the night for the whole clone (value 8)
- 8: "Dismiss all" and "2 taking long" are named; the fold button stays beside a block at every width (values 1, 4, Layout note)
Draft read: ux-reviewer 23-12 at 1786b5625f8f06a190ac3b07f8cb8258aaa08901, approved, a quick look at the X only; the sheets before it were read at their own commits
Owner: agreed 23-12, values 18630df8, main 498a5c4dc

## Status
- 23-12: critic's findings, the owner's yes to the Enter step and the wish for a night status icon are in. The sheets were corrected to match the same day; the owner confirmed the ones of 6c0f4f70, asked for an X in place of "End night" and confirmed these at 264c20ad. Nothing built, nothing tried live.
