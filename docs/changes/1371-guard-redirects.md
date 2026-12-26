The shell guards read a command to its end, also past a redirect (#1371).

| Line | Result |
|---|---|
| A flag that skips the commit checks, after `2>&1` or another redirect | refused with today's message |
| A redirect before the verb (`</dev/null git commit -n`) | refused like the line without it |
| A write through `>&file`, `&>file`, `&>>file` or `>\|file` | judged as a write to that file |
| Ordinary redirects, and redirects inside quotes, comments or heredoc bodies | pass as before |
| A line with a redirect too long to read in time | refused: run each command as its own call |
