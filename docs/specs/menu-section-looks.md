<!-- template: spec -->
# Menu section: three rough looks (story #1197)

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
- Problem 2, in part: a missed end notice is a matter of code, and a stopped agent is not drawn.
- Problem 7, in part: the end time is always 12:00; another one must be typed.
- Problem 10: no GitHub repository, and a dashboard that is still starting, are not drawn.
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
