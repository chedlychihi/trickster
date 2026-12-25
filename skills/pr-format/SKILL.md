---
name: pr-format
description: Use whenever creating or editing a pull request (gh pr create / gh pr edit), writing a PR description, or when the pr-format hook refused one.
user-invocable: false
---

# PR format

A PR description follows the project's template (`prGate.prTemplate`, default
`.github/pull_request_template.md`). Hook pr-format refuses `gh pr create`, and a `gh pr edit` that sets the body,
when a `## ` heading of the template is missing or a line of the template's own text is left as is. A project
without a template: only the Git Bash check below.

## Writing it

- Each template heading kept, its placeholder lines replaced by your own text; a section with nothing to say:
  "None." (never empty).
- What changed for the reader first, in plain sentences; files, functions and tests in their own section.
- "How it was tested": the commands and their counts (the Test plan's journeys for a feature).
- Updating an existing PR: add lines for the new commits, keep the earlier ones.
- The last line: the attribution line you were given.
- Title: ship puts the story's ref in front (`a-12: x`); a `type: x` or `type(scope): x` title gets ` (a-12)` at its end.

## Passing the body

`--body-file <file>` (relative to the working folder) or a heredoc (`--body-file - <<'EOF'`) the hook reads in the
command. In Git Bash a `--title` or `--body` starting with `/` becomes a Windows path (`C:/Program Files/Git/…`): put
`MSYS_NO_PATHCONV=1` before `gh`, or use PowerShell; the hook refuses it otherwise.

Never bypass the hook. If it refuses, fix the description and run the command again.
