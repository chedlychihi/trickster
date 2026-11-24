# Agent hand-offs and processes

- Write the full result to your hand-off file (`<scratchpad>/handoff/<job>-<role>.md`) and return a short report;
  `trickster:builder` also saves its hand-off with `trickster story handoff write` (the hooks read only that file).
- The hand-off holds the findings, numbers, file paths and the next role's input; read back only the log lines that
  matter, never paste logs.
- Never start an interactive REPL or shell (python or node with no script).
- Stop every process and background task you started (servers, watchers, test runs) before reporting.
- State "Processes left: none" in the hand-off, or list each kept PID and why.
