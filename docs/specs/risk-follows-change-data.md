<!-- template: spec -->
# Risk follows the change: build items, forms and shared state

Data file of the spec `risk-follows-change.md`.

## Build items

| # | Part | What | How it fits today's code |
|---|---|---|---|
| 1 | A | `atHead` gives its reason and keeps the caller's time limit; `next` and the reviewer's start use it | `atGate` also returns `refused: { role: { file, why } }`; `settle` still reads a result with no kept role as none. The caller's `read` budget goes to every git call; time over means not readable, so the look may start. `next` asks only for a story with an older approval of the card or security reviewer; other reviewers keep today's line. The start asks only when `ctx.asking === true`, before the picture hold; an approval at the head itself refuses too |
| 2 | A | The merge's refusal names `Look again:` | the lines of `review-refusal.js` |
| 3 | B | What is ordinary, one file, asked by `carryOf` | `pathsOf` already drops a version-only change and gives mode and blob. A new or deleted plain file has no mode on one side: that side does not count |
| 4 | B | The card reviewer at the new head, and the class that calls the look | in `review-refusal.js`: a normal-route story with no card verdict is not asked for one today. The class stands in the verdict fact's `data.classes`, a lens's too; later means later in the facts file. `has`, `open` in `review-settle.js` and `atGate` read it through one function; `agent-gates.js` does not count it as a repeat |
| 5 | C | The harmless names and one risky function | `riskyPaths` is the project's own unless the whole list equals the core's. Names are judged as typed, before the lower-casing. `routeOf` calls `riskyHit`; for a card only the core's own entry for the settings file is lifted |
| 6 | C | The reading list | `trickster next`, and the reviewer's text; the command behind `+n` is `trickster next <id> --json`, which holds them all |
| 7 | D | The settings change, asked by every caller with two commits | each caller asks from fork to head; an ordinary change lifts only the core's own entry for `trickster.config.json`, the name stays in the list, so `runtime.protected` and a project's `riskyPaths` still hit it. The stay asks from the approved commit to the head with main's own change since then taken out first; when the two cannot be told apart: risky. A `testGlob` that is one text counts as a list of one. A caller with names only: risky. `FORBIDDEN` stays as it is: the exception sits in `mayMerge` alone; the train still leaves such a pull request out; `behindOk` still wants the merge-in |
| 8 | D | `riskyMerge`: the switch, its chat words, `mayMerge` | not `awayOk`; both stops of the night (ship-blocker, main conversation) hold by day |

## Spec values

| What | How it stays apart |
|---|---|
| `switches.json` | written only by the switch command or the user's chat words, under its lock |
| `facts.jsonl` | read only; the call is a field of the verdict fact |
| `refs/trickster-merge/*`, `refs/remotes/origin/*` | `next` and the start ask with `local: true`: no fetch, no ref written; only the merge fetches |
| A checkout's files | both sides of a settings change come from `git show <commit>:<file>`, a mode from `ls-tree`, never from the folder |
| An older pinned copy beside this one | an unknown switch reads as off |

Tests: one temporary repository each, in a folder with spaces and non-ASCII letters; no real home, no global git setting, no real `gh` or `codex`; no port.

## Test plan

The forms a sloppy agent meets; the number is the spec value the case belongs to.

| Value | Case | Result |
|---|---|---|
| 1 | a gate file renamed to an ordinary name, or typed in another letter case | asks again |
| 1 | a gate file changed and changed back in full / in part | stays / asks again |
| 1 | a new file with mode 100755, a link, a submodule | asks again |
| 1 | an approval of specs and tests only, then the build | asks again |
| 1 | normal route, only a security verdict, then a normal script | the merge names the card reviewer |
| 1 | the security approval stays, the card's is older | no `approved` fact is written by the hook, the check or the merge |
| 1 | a pull request that edits one of the two new files after its approval | asks again |
| 3 | no approval yet, `Spec pass:`, resumed, recovered, Codex, unreadable commit, switch off, open CHANGES of the security or isolation reviewer, after a call | starts |
| 3 | `Look again:` with nothing after it | refused |
| 3 | this computer's main is behind: the start is refused, the merge asks | the merge's text names `Look again:`, that start passes |
| 6 | called at the approved head itself, with an APPROVED | the merge and `settle` wait |
| 6 | security approves the older commit after the call / the call's commit | still waits / counts |
| 6 | called twice on one story | both recorded without `--design-fix` |
| 7 | a test file added that its lane runs; `version` up | ordinary |
| 7 | a source file or `**` added; a test file no command or `testGlob` of that lane runs; an entry moved; a lane added, removed, renamed, moved or doubled; `command`, `parts`, `timeoutMinutes`, `fallbackLane`; a lane under `extensions`; `version` down; unreadable on either side | risky |
| 7 | a key written twice | judged as the config reader does; a change hidden there is risky |
| 7 | main's own settings change merged in cleanly | judged by the pull request's own part |
| 7 | `runtime.protected` or a project's `riskyPaths` names the file | risky whatever changed |
| 7 | the head moves between the two `mayMerge` calls | read again at the new head |
| 8 | `riskyMerge` on, `autoMerge` off; asked by an agent, single and train; a ship-blocker's fix; Away on; turned off during the wait for GitHub; a workflow or permission file | nothing merges |
| 8 | an agent sets the switch, by command or by chat words inside a longer message | refused |

## Status
- 23-12: written from the builder's read and the security look. Read again as its builder at f8830bc0, 5 wordings, all in the table above. Next: failing tests.
