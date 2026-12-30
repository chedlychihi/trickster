# Agent hand-offs and processes

- `<handoff-dir>` is the current profile's `work.profiles.<name>.handoffDir`, resolved inside the repository;
  its default is `.trickster/handoffs`. Use the job card's resolved path, create the folder when needed, and keep
  these reports across sessions. A path or junction outside the repository is a config error naming the key.
- Write hand-offs and reports by the writing rule: rule `doc-templates`, `## Writing` (`trickster rule rule:doc-templates`).
- Read rule `story-writing` before writing to the list (`trickster rule rule:story-writing`).
- Write the full result to your hand-off file (`<handoff-dir>/<job>-<role>.md`) and return a short report;
  `trickster:builder` also saves its hand-off with `trickster story handoff write` (the hooks read only that file).
- The hand-off holds the findings, numbers, file paths and the next role's input; read back only the log lines that
  matter, never paste logs.
- A report's first line is its status (below); its length is capped (below); details go to the hand-off file.
- Save the short report with `trickster story log <id> --kind report --role <agent> --verdict <DONE|APPROVED|CHANGES|BLOCKED|PARTIAL|NEEDS_CONTEXT>
  "<text>"` (no verdict: `--kind note`), never as a step; notes and findings (`--kind finding --sha <sha>`) use their
  log types; a `decision` (`--source "<the owner's message>"`) is the main conversation's. New findings start in the
  Inbox (`story idea`); only accepted to-dos within "Done when" are steps.
- In Away, proposals are `proposal` log entries (`--kind proposal --exit <exit>`), on the Inbox item when no story is
  in play; a choice covered by the spec is a `decision` log entry. The user confirms declines, drops and `wont-do` resolutions.
- Never start an interactive REPL or shell (python or node with no script).
- Only a builder's and a test-writer's report says what it did not run, before `Processes left`: `Not run: <test files or lanes>: <why>`
  or `Not run: none`; the hand-back asks for a missing line once.
- A builder's `open: <what>` (`open: none`: nothing) decides the automatic ship: an open one waits for the main conversation; a remark without it ships.
- A report's order: the summary, the `Not run:` line (builder, test-writer), `Processes left: none`, the `for-you:` line, then the `fact:` line last (builder, test-writer); the hook reads only
  that last block. A reviewer's verdict is the command `trickster verdict` (a `verdict:` text line records nothing).
- A reviewer's or critic's hand-back is saved by the hook as `<story>-r<n>-<role>.md` (newest 3); the next review of that
  role is told its path at its start. Nothing to run. A card or security reviewer writes no hand-off itself: its report holds the details, past the line cap too.
- Beside the `fact:` lines, `for-you: <one sentence>` says in the user's words what they have now or what is wrong: at most
  140 characters, no commit, path, `#n`, backticks or status word (else it is not kept). The story's History shows it.
- A workflow gap you meet: `gap: <one sentence> [file, file]` before "Processes left", up to 3 lines; the hook
  files it on the gaps list. One that changes something the user agreed to: `gap?: <question> [file]`.
- Stop every process and background task you started (servers, watchers, test runs) before reporting.
- State "Processes left: none" in the hand-off, or list each kept PID and why.

## Status words

A report's first line starts with one word, optionally `: <one clause>`.

- Builders, fixers, test writers and the spec writer: `DONE`, `DONE_WITH_CONCERNS`, `PARTIAL` (done, part skipped: name the files or lanes),
  `NEEDS_CONTEXT` (a question for the owner, after the colon), `BLOCKED` (an obstacle no answer solves).
- Reviewers: `APPROVED`, `CHANGES`, `BLOCKED`.
- qa-runner: `GREEN`, `RED <n>`, `PARTIAL`.

## Length and exceptions

- A report is at most 15 lines in total, the `Processes left:` and `fact:` lines included; no hook enforces it.
- First line no status word: spec-reviewer, ux-reviewer (a count), pr-shipper and
  docs-checker (the PR link), retro, researcher.
- No cap: prompt-reader (the JSON array only), explore-cheap (its own list of 30 lines).

## Verdicts

- Only the command records a verdict: `trickster verdict <APPROVED|CHANGES> --as <role> --sha <full 40-character head sha>` of the
  reviewed commit, run from the reviewer's Bash tool before it reports. A short sha or a `verdict:` text line records
  nothing. It records the verdict and, on a green check, `approved`.
- The report's first line equals the command's word. `BLOCKED` is text only, no verdict.
- A `CHANGES` report lists each blocking finding on its own line, starting `<file>:<line>`, then the problem and the fix:
  the stop hook reads the findings from those lines, not from the hand-off. Lows are not listed.
- Each finding names its class: why the mistake was made, in a few general words that would fit another story
  ("text not searched for the old name", not "stale doc"; "new condition built without its test", not "untested branch"). Pass
  `--classes "<a>;<b>"`, reusing a listed cause when one fits, in its spelling. A lesson line broken again: record its
  cause. A class seen in an earlier round needs `--design-fix <file or function>` at round 2 (a `Design fix:` line in
  the report counts for nothing; the command refuses without it).
- A low goes after `--sha` as `--low "<file>: <text>"`, a risk as `--risk`; which finds are lows: rule `review-buckets`.
