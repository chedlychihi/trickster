<!-- template: spec -->
# Menu section: the problems before any drawing

- Rendered on 23-12 from `hooks/band/` with sample agents: closed and Details at 640 and 320 px, terminal at 160, 80 and 45 columns. Not opened in the live app or in a real terminal.
- "Suspected" marks what was not proven. Everything else was seen in a render or read in the code.
- Pictures are in `.trickster/handoffs/menu/`: `problems-states.png` (all states, made by `problems-render.mjs`), `user-2.png` (the user's app), `look.png` and `agents.png` (trials).

| # | Problem | Where seen | How bad for the user | Part |
|---|---|---|---|---|
| 1 | A label does not say what the agent does. It shows the role and a bare number (`Builder #1151`, `Builder #1193`), and the job's words are dropped as soon as there is a story number. | working, many; `user-2.png`; `draw.mjs:49` | High: the main question, "who works on what", needs Details or a memory for numbers. The trial in `agents.png` keeps this problem. | agents label |
| 2 | Failures are easy to miss. A failed background task disappears at once, and a failed agent goes after 3 minutes. The failed agent keeps its role's ground (a blue Builder), while a healthy Security reviewer is the red label. Suspected: a task whose end notice is missed stays "working", because only that notice ends it. | failed, background tasks; `problems-states.png` "mix" and "real"; `rows.mjs:4`, `rows.mjs:72`; `register.tsx:40`, `:91` | High: after a break or a night nothing says that something failed, and red points at the wrong agent. | agents label |
| 3 | The Details button floats. The picture is always as wide as its place (640 px), even for one label of 144 px, so "Details" stands about 500 px away from it, at the bottom edge and without a button's look. | one agent, narrow; `agents.png` "Before"; `draw.mjs:162`, `register.tsx:129-134` | High: it looks broken and belongs to nothing. In `user-2.png` it lies on top of the old menu. | agents label |
| 4 | `+N more` is a dead end when closed: it is plain text, and only the one in Details is a button. It also counts wrongly: two background tasks behind it are "+1 more", then Details says "+2 more". At 320 px, 12 agents show 2 labels and "+10 more". | many, narrow; `problems-states.png` "real", "many"; `draw.mjs:60-88` | High with many agents: most of the work is hidden, and the number is wrong. | agents label |
| 5 | The terminal shows less and offers nothing. It has five rows at most, then `+7 more` with no way to see them. There is no head, no Details and no menu. At 160 columns the rows still use only 76 to 84. The trial skips the terminal completely. | many, 80 and 160 columns; `term.mjs:5`, `:23`; `trial-hooks/register.tsx:50` | High: the user asked for the same section there. | terminal |
| 6 | A menu row and a frame break the height of Details. Its room counts 40 px for all other rows. A 26 px menu row, its gap and the frame need about 50 px, before another plugin's row. | Details open, many; `draw.mjs:101`, `:123` | High: a section taller than its place scrolls inside, the jitter the user reported in #955. Calculated, not seen. | frame, Details |
| 7 | The night control works one way. While a night runs it is a picture without a press, so it cannot be turned off. Starting always writes 12:00, and nothing says what a night changes. A clone that never used a night has the switch `off`, the same as "not running". | night on, never used; `look.png`; `trial-hooks/register.tsx:63-65`; `scripts/lib/switches.js:39-42` | High: the user asked for on and off. A night also merges risky PRs without asking, so a wrong press matters. | menu |
| 8 | An agent that waits looks exactly like one that works. It still stands before the working ones, so the order looks random. Suspected in `user-2.png`: the 5 min Builder before the 6 min one. The user removed the word "waits" from labels on 14-12, so the word must not come back by itself. | waiting; `problems-states.png` "waitonly"; `draw.mjs:54`, `rows.mjs:54` | Medium: nobody can tell who is stuck, and "longest first" seems wrong. | agents label |
| 9 | Too long looks normal. At 25 min of a usual 10 the bar is full and still grey, and the label shows nothing. The "usually" text is missing in one-line Details and in a narrow terminal. | working, Details; `problems-states.png` "usual"; `draw.mjs:109`, `term.mjs:28-34` | Medium: the user must do the sum to notice a stuck agent. | agents label, Details |
| 10 | The menu has no answer for missing things. The trial has one fixed GitHub address, one fixed folder, and opens pages on Windows only. With the dashboard off, a press starts it first and shows nothing until it opens or fails. | no GitHub repository, dashboard off; `trial-hooks/register.tsx:6-7`, `:20-26`, `:52-58` | Medium: a dead or wrong icon in other projects, and a press that seems to do nothing. | menu |
| 11 | Narrow has no plan. The four menu buttons need about 377 px, more than a 320 px place. The "After" trial needs three lines of agents at 520 px, has no upper limit, and shows no failed, stopped or waiting agent. | narrow; `agents.png` "After, narrow window"; widths from `chip.mjs` | Medium: words are cut or the section grows over the chat. | menu, frame |
| 12 | Details counts wrongly and changes its form. "5 agents at work" includes a failed, a stopped and a done one. With more agents the two-line row becomes one line: the model goes, the role moves, "waits for its own work" becomes "waits". The row ground is almost the same as the app's, so rows have no edge. | Details, mixed states; `problems-states.png` "mix"; `rows.mjs:87`, `draw.mjs:18`, `:109-120` | Medium: a wrong head line, and two layouts to learn. | Details |
| 13 | The section is always there. Today the band takes no space when nothing runs. With a menu row and a frame, every quiet session loses about 50 px above the message box. | none; `look.png` second box; `agents-band.md` Spec value 2 | Medium: an earlier promise is dropped, so the user should see it before saying yes. | frame |
| 14 | Edges do not match. The agents stop at 640 px while a frame takes the full width. Another plugin's row stands above ours in the app, although the spec says below, so the frame must keep it outside. In a 45-column terminal, "waits for its own work" passes the edge by 1 to 10 columns. | wide, other plugins, narrow terminal; `user-2.png`; `register.tsx:109`; `term.mjs:13`, `:32-35` | Low: untidy, and a wrapped line in small terminals. | frame, terminal |

## Limits the drawing must respect

Source: `hooks/band/register.tsx`, `hooks/band/types.d.ts` (only the three saved values: Details open, page, tick) and Claude Code's own type file for 2.1.354.

- **Svg**: a still picture. No press, hover or tooltip on a part of it, so one picture with all labels can never have clickable labels. It needs `alt`. Text widths are estimated, so leave a few pixels free.
- **Svg by surface**: app, VS Code and mobile draw it; the terminal has none.
- **Button**: the only thing that can be pressed. In the app it can hold one picture and look like a chip. VS Code and mobile then draw its label only, so every button must also work as plain words, GitHub too.
- **Button in a terminal**: `[ Dashboard ]`, or the bare word when plain. Click, or Ctrl+X Tab and then Enter or one key. No icon, so the GitHub mark is a word there.
- **Link**: only `https:` in the apps. GitHub can be a link; the dashboard (`http://127.0.0.1`) must be a button.
- **Box**: row or column, gap, wrap, border and ground colour. The frame, the wrapping and the right edge belong to it, not to the picture.
- **Place**: `maxRows` counts all plugins' rows together, 20 px each as measured in #955. `bodyColumns` times 8 is only an estimate of the width.
- **Other plugins**: each has its own row. The frame goes around our rows only, and the band stays away while a survey is shown.
- **Night and End session**: these stay the user's own act. A press asks first, in the section; only a yes sends the words (`$.prompt.submit` with `consent`, not tried yet), a no sends nothing.
- **Keep**: role colour and icon, time, failed and stopped as word plus icon, at most two lines of labels, Details inside its place, nothing moving, no word "waits" on a label.

## Spec values

In `docs/specs/menu-section.md`.

## Test plan

As `docs/specs/menu-section.md`.

## Status

As `docs/specs/menu-section.md`.
