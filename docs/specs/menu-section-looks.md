<!-- template: spec -->
# Menu section: three rough looks

**Picked: A, with B as its compact view.** Section drafts, improved once after a fresh reader's ten findings, corrected 23-12 after the spec's critic (night status icon, the user's own Enter, fold button beside every block): `docs/specs/pictures/menu-section-looks-1.png` to `-9.png`, made by `draft.mjs` in `.trickster/handoffs/menu/`. Each picture ends with the line of its `--breaks` run: `breaks: 0` for all nine, measured at normal size, because in the doubled pictures the check reports whole buttons as cut.

| Section (pictures) | What it settles | Shared piece | Pattern from |
|---|---|---|---|
| 1. Button row (1, 2) | Left the night: "Start night", or the text "Night run until 12:00" with a small X that ends it; compact and at 520 px "Night to 12:00" with the same X. After it, only while a night is on, the night status icon. Right: Dashboard, Recap, End session, GitHub icon, fold button | The chips of the menu trial | VS Code's status bar |
| 2. Agent rows (3, 4) | State word, title, role, time. Order: failed, taking long, standing by, working. Red and amber only for trouble; the role's colour stays on its icon and name. Several failures share one line | `ROLE_ICONS`, `STATE_ICONS`, `TONES`, `cut` | Claude Code's agent view |
| 3. Many agents (5) | Four agent rows and one last line, never more: 179 px. Every paging button names the trouble it hides | The pages of today's Details, "+N more" | Claude Code's agent view |
| 4. Question (6, 7) | One block for the three questions and for messages ("The dashboard did not start", "Press Enter to start the night run."). It covers the two calmest lines, or the button row when no agent is listed, so the height stays | New: a sentence with one or two buttons | GitHub's Danger Zone |
| 5. Compact view (8, 9) | The buttons, and with agents a second line for them: 64 px, 34 px without agents, 96 px with a label open. Labels say the state: "Failed: Ship and merge". Several failures share one label, several long ones too | The button row and the agent row; new: the label | tmux's status line; the fold: VS Code's bottom panel |

- **State words**, the same everywhere: working, standing by, taking long, failed, stopped, done. Counts stand before names, so only names are cut.
- **Ended agents:** "failed 02:14, ran 12 min"; in a narrow row "at 02:14", the opened line says how long it ran. Failed stays until Dismiss, stopped until the user's next message, done for 3 minutes.
- **Ask why:** no reason of a failure is stored (the band keeps role, job, model, status and times; the run log only an outcome word). The opened line says "Reason not known." and its button, also in the opened compact row, sends the question to Claude on the press.
- **End session ends the night too** (decided); agents and background tasks finish or are stopped.
- **X, "End night"** (the owner, 23-12): the size and violet of the status icon, right after the night's text, so it reads as the night's own and not as the "Close" of a block. It opens the question "End the night run now?"; nothing ends before the user's Enter. In the wide app its name "End night" shows after both icons when the pointer rests on it; that is also its accessible name, and its word where buttons are words. Terminal: `[ x ]` at 120 columns, `[x]` at 80. At 520 px, full and compact, the small moon before the text is left out, so text, X and status icon fit with 8 px free before Dashboard; no name shows on hover there.
- **Night status icon:** a speech bubble with the night's moon, in the night's violet, 28 px. In the wide app its name "Night status" shows beside it, inside the row, when the pointer rests on it; at 520 px it does not. Terminal: `[ Status ]` at 120 columns, `Night [x] Status` at 80, which fills the line. Without pictures in buttons: "Night status". Not there while a night starts or ends.
- **Your own Enter** (4b, 4g, 4i): starting or ending a night, and End session with a night on, first show "Press Enter to …" with Close, in the terminal "Press Esc, then Enter to …". "Night starting…", "Night ending…" and "Ending…" come only after that Enter; after End session with a night on, the last two stand together.
- **When it does not work** (4k to 4n): "Send or clear your text first.", "Type "night run until 12:00" in the message box.", "The night run did not start.", "The night run did not end."
- **Recap** (needs #1010): shows the recap in the chat at once, without a question. With nothing to recap the recap itself says so in the chat; the section has no block for it.
- **What gives way when the row is too narrow:** first the night's text (at 80 columns it is `Night` and the question names 12:00), then titles, then the reason of a failed dashboard start (gone at 80 columns). The five buttons stay at every width, the fold button also beside a block. At 80 columns the night's question says "Merges risky work unasked."
- **Fold:** starts in full; the choice is kept for the next session (`$.store`). In the terminal the button is "Less" or "More". An open question stays open when the view switches.
- **Compact with agents** has two lines at every width, about 30 px more than one strip, so names and counts are whole and the same everywhere. The opened number line puts the names beside their count; only names are shortened.
- **VS Code and mobile** draw a button as plain words, so a row is one sentence: "Failed: Ship and merge, Check fixer, failed 02:14, ran 12 min", "Taking long: Story window, Card reviewer, 25 min, usually 10".
- **Left as it is:** the Check fixer's yellow. It comes from `agents/ci-fixer.md`, a test ties the two, and Claude Code shows it elsewhere. The amber of "Taking long" always has its clock and words.
- **Gone against today:** the bar for the usual time (now the words "usually 10") and a quiet session without a row.

**New for the build:** note a user message, to clear stopped agents; keep failed background tasks; send "Ask why"; the reason of a failed dashboard start (its start prints one).

**Not covered:** an agent that waits for the user's answer (the band's states do not know it: "waiting" is an agent's own work, a plan's approval or its helper); 45 columns; another plugin's row; the live app and a real terminal.

## The three looks
- Pictures in `.trickster/handoffs/menu/`: `look-a.png`, `look-b.png`, `look-c.png`, all made by `looks.mjs` from the same sample agents. The problem numbers are those of `menu-section-problems.md`.
- Heights are measured in the drawings (app 760 px, terminal 120 columns), not in the live app or a real terminal.

| | A. Grouped list | B. One strip | C. Summary plus hints |
|---|---|---|---|
| Taken from | Claude Code's agent view: rows by state, finished ones folded | tmux's status line, VS Code's two sides | lazygit's bottom line, Claude Code's footer counts |
| Does best | Title, role, state and time of each agent at one glance, the same table in app and terminal | Never grows: the same height with 0 or 12 agents | Reads as sentences: what is wrong first, the calm rest in one line |
| Costs | The tallest when busy | Signs must be learned; only three agents show, and calm ones are a press away | No role colours or icons (against the 17-11 taste line); blue words look less like buttons |
| Held up by its own work | "Standing by" with an hourglass, "goes on by itself" | Hourglass in a dashed label, no word | "Paused:" and the reason |
| Night off again | "End night" button beside "Night run until 12:00" | The switch itself | "Turn night off" |
| Question stands | In its own block above the rows | In place of the whole strip | In place of the action line |
| 12 agents | Five rows, then the next five in the same place | Two at a time, five presses to the end | "Show all": all twelve in two columns |
| Quiet, app and terminal | 42 px, 3 lines | 34 px, 1 line | 25 px, 1 line |
| Busy, app and terminal | 179 px, 8 lines (12 agents, or one more failure: 204 px, 9 lines) | 34 px, 1 line (one label open: 64 px, 2 lines) | 88 px, 4 lines (all twelve open: 172 px, 8 lines) |
| Narrow (520 px, 80 columns) | 179 px, 8 lines | 64 px, 2 lines | 109 px, 5 lines |
| Leaves open | 13; 6 in part: 12 agents plus the question need about 250 px, over the 240 px of the band's tests, so one row less | 13; in part 1 (role is an icon, missing in the terminal), 4, 5 and 9 (no minutes until pressed) | 13; in part 1 (with many agents the names need "Show all") |

Open in all three:
- Problem 2, in part: a missed end notice is a matter of code.
- Problem 7, in part: the end time is always 12:00; another one must be typed.
- Problem 14, in part: another plugin's row and a 45-column terminal are not drawn.

Needed for the build:
- The story's short title: the band knows only its number and the job's words.
- A saved "dismissed" mark for failed agents.
- A yes that sends: Claude Code's type file has it (`$.prompt.submit` with `consent`), not tried yet; the trial only fills the message box.
- C's letter keys work only after Ctrl+X Tab or a click. The type file says a bare digit in an empty message box presses a button at once: to try.

**Recommendation:** A, because it alone answers "who works on what, and who is stuck" without a press, and it fits your earlier picks (a table over chips, grouped by state, role colours); if it is too tall, take C's one line for the calm agents.

## Critique
By a second agent that did not draw the looks. All three keep their product's pattern, differ clearly, and can be drawn by the band.
- **A, strongest:** the only one that shows title, role, state and time of up to five agents without a press, in words, the same in the terminal.
- **A, weakest:** it moves the most: 42 px quiet, 179 px busy, 25 px for each agent that comes or goes, 45 px for a question. Narrow leaves about 13 letters for a title.
- **B, strongest:** the strip itself never changes height, and the night switch shows on and off at once.
- **B, weakest:** three places only. With two failures the late agent is hidden (picture 1d), and hourglass, clock and "3 ›" must be learned.
- **C, strongest:** the clearest words, trouble first, and a question costs no height. **Weakest:** with many agents "who works on what" needs a press, and its letters go into the message box until the section has the focus.
- **Lost in all three against today:** the agent's model, the job's own words and the bar for the usual time; a quiet session is no longer free of a row.
- **Changed in all:** the question before a night starts, a failed background task, app and terminal under each other for a phone.
- **Changed in A:** "Turn off" had no object, now "End night"; "Night" is "Night run"; "after 12 min" for a failure; "goes on by itself". **B:** "Night 12:00" read as a start, now "Night to 12:00". **C:** "8 others on time" claimed what the band cannot know, now "8 others".
- **To settle:** "may merge risky changes" is true only while auto merge is on, so the build must read that switch.
- **Recommendation:** agree with A, but not with C's one line for calm agents: it hides who works on what. If A is too tall, show three rows, then "N more"; take from C the shared line for several failures.

## Spec values

In `docs/specs/menu-section.md`.

## Test plan

As `docs/specs/menu-section.md`.

## Status

As `docs/specs/menu-section.md`.
