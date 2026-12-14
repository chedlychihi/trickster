The Board now has a Status band above In flight. It starts collapsed, remembers its fold in each browser, and
updates with the plan, tracks, next stories, needs-you rows and grouped reports. Reports open in a right side pane
with escaped Markdown; Esc or Close dismisses it. Reads accept only listed files inside their folder and show at
most 200 KB, with a truncation note.

Agent hand-offs and PR body files now use `.trickster/handoffs`, configurable with
`work.profiles.<name>.handoffDir` (a repository-relative path whose real location stays inside the repository).
Job cards resolve that folder and agent prompts name it as `<handoff-dir>`. Existing reports are not moved.
