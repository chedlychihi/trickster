# Screens get simpler (#1493)

| Before | Now |
|---|---|
| The round-cap question had four answers (More rounds, Accept as it is, Split it, Drop it) | Two: `more` or `accept`. Split with `trickster story idea "<text>" --from <id>` |
| Stopping a story at the round cap needed a `drop` answer, which closed its pull request | `story end <id> dropped` or "Close as not doing" stops it in one step; close the pull request by hand |
| "Close as not doing" did not say that the pull request stays open | The question names it: "Pull request 12 stays open: close it on GitHub." |
| A story dropped at the round cap and brought back had lost its question | Brought back, it asks its question again; a question you answered stays answered |
| With the look step off, a look could still be asked and the story waited for it | Nothing is asked, waiting stories are free, and `trickster next` says to send the pictures after the merge |
| Settings `dashboard.theme`, `dashboard.wip`, `dashboard.stageHints` | Gone: one dark palette, no column limits; run `trickster update` to remove them |
