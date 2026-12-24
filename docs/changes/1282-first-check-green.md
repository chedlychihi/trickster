# A pull request opens green (#1282)

The ship keeps a GitHub pull request as a draft until its pushed commit is green; it returns without waiting and links the draft to its story.

| Change | Result |
|---|---|
| Whole-project tests marked `early:` in their first five lines | Run before push, once per commit, through an approved runner under `maxMemory` and a one-minute limit |
| A new early failure | Stops the end check or ship and names the test and its fix; an identical base failure only adds a note |
| Watch, next or merge reads green | Opens a shipped draft once; another commit's green or a local check never counts |
| A draft that still waits | Named by `next`, the watch and the train; one a person put back to draft stays one until a new ship |
| More CI systems on open PRs | Ship requests the full check while still a draft |
| Recap and weekly retro | Show first-check yield after five branches; below 60 %, gather the three most frequent failing tests |

Local-route ships, first installs, hotfixes and the merge train's own draft keep their existing paths.
