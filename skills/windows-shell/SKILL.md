---
name: windows-shell
description: "Use before running shell commands on Windows, or when a command fails with a mangled path (\"/\" arguments, git show origin/<base>:path, CRLF, \"$var:\", backslashes in node -e) or a missing match."
---

# Windows shell

- Git Bash turns an argument starting with "/" into a Windows path: never start a PR title with "/" (or put
  `MSYS_NO_PATHCONV=1` before the command; hook pr-format refuses it otherwise).
- `git show origin/<base>:path` fails in Git Bash (converted): `MSYS_NO_PATHCONV=1 git show …`, or PowerShell.
- Files may be CRLF: a `\n\n` match fails. Normalise first, or use the Edit tool.
- PowerShell: `"$var:"` in a string is a drive reference; write `"${var}:"`.
- `node -e` in Bash: backslashes inside single quotes reach JS. Use forward slashes in paths.
- PowerShell may block npm scripts: `npm.cmd` / `npx.cmd`.
- Python: run a module (`-m pytest`) or a script file. A REPL, stdin, heredoc or `-c` form is refused (hook
  no-python): a REPL stays and can't be stopped. A one-liner: `node -e`.
- No foreground `sleep`, multi-line `node -e` or heredoc script (hook shell-traps refuses them): write a .js file.
- Compare paths by `fs.realpathSync.native`, never as strings: a temp folder can be an 8.3 short name (`RUNNER~1`).
- Never `rm -rf` (or any recursive delete) a folder junction: it empties the real folder. Unlink it (skill `worktree`).
