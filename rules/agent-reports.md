# Agent hand-offs and processes

- Read rule `story-writing` before writing to the list (`trickster rule rule:story-writing`).
- Write the full result to your hand-off file (`<scratchpad>/handoff/<job>-<role>.md`) and return a short report;
  `trickster:builder` also saves its hand-off with `trickster story handoff write` (the hooks read only that file).
- The hand-off holds the findings, numbers, file paths and the next role's input; read back only the log lines that
  matter, never paste logs.
- A report's first line is its status; at most 8 lines; details go to the hand-off file.
- Save the short report with `trickster story log <id> --kind report "<text>"`, never as a step; decisions and notes
  use their log kinds. New findings start in the Inbox (`story idea`); only accepted to-dos within "Done when" are steps.
- In Away, proposals and questions are `later` log entries, on the Inbox item when no story is in play; a choice
  covered by the spec is a `decision` log entry. The user confirms declines, drops and `wont-do` resolutions.
- Never start an interactive REPL or shell (python or node with no script).
- Stop every process and background task you started (servers, watchers, test runs) before reporting.
- State "Processes left: none" in the hand-off, or list each kept PID and why.
