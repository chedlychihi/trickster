<!-- template: spec -->
# Next step starts: the table and its test samples

Side file of the spec `next-step-starts.md`. One row: event, next step, who. "Same" means as on the GitHub route.

## Spec values

| Row | Event | GitHub route | Local route | Part |
|---|---|---|---|---|
| spec-committed | Spec committed on its branch, no critique | spec-reviewer | same | C |
| spec-critiqued | A finding has no line in the Critique | main conversation | same | C |
| spec-answered | Critique taken, no yes | the owner; unattended: main conversation, `story spec-ready <id> --unattended` | same | C |
| spec-ready | Spec ready, no failing tests | test-writer; tiny route: the job card | same | C |
| tests-written | Tests written, no job card | main conversation, `story card save` | same | C |
| card-saved | Card saved, its files and a place free | builder, or Codex when `trickster codex kind` says so | same | C |
| built | Built | trickster ships | reviewers | A |
| built-open | Built with concerns, or a `Part` step open | main conversation | same | A |
| ship-stopped | Ship stopped | pr-shipper; lanes to approve: the owner | same | B |
| shipped | Shipped, run open or green | reviewers, when it is this pull request's turn to merge | trickster merges | B |
| round-due | Run and every started reviewer ended: CHANGES, red or not | this session's builder by message, with its agent id; else a fresh builder from the hand-off; one brief: failing lines and findings | CHANGES: builder | B |
| run-red | Run red, no reviewer runs or found anything | ci-fixer | none: the builder's check | B |
| round-cap | Round cap reached | the owner | same | B |
| run-missing | No run comes (Actions off, cancelled, nothing required) | main conversation, with the reason | none | B |
| approved | Approved and green at the head | trickster merges | trickster ships (A) | B |
| merge-refused | Merge refused | conflict: pr-shipper; else main conversation | same | B |
| merged | Merged, no recap line | main conversation, `story recap <id>` | same | B |
| base-red | A required run on the base after a merge is red | ci-fixer, before new work | none | B |
| base-red-optional | An optional run there is red | ci-fixer, at its normal place, once per failing test; holds nothing | none | B |
| place-free | A place is free | builder or Codex of the next stories with a saved card | same | B |

- Screen changes: the picture check comes before the reviewers, as today.
- Light (`builders: 0`): the rows of test-writer, builder, pr-shipper and ci-fixer, and the ship, go to the main conversation.
- "This session's builder": the session on the builder's last entry is the session that gets the call. Another session or none: a fresh builder.

Samples of the lines:

- Call: `"Title" (#12): run red, PR #34. Start trickster:ci-fixer: "Job card on story #12, branch b. PR 34, failing: <test>"`
- Call that cannot start yet: `"Title" (#12): card saved, builder waits for: shares scripts/a.js with "Other" (#9)`
- Overdue: `Title: built 40 min ago, not shipped: the worktree has uncommitted changes`
- Base red: `main is red at 1a2b3c4 after "Title" (#12): lane ship, test "x". Start trickster:ci-fixer: "Job card on story #12, new fix branch …"`

## Test plan

Each row in `test/unit/workflow-map-events.test.js`: the facts that open it, the one that closes it.

| Row | Opens | Closes | Must stay silent |
|---|---|---|---|
| spec-committed | spec file on the branch, no `critiqued` | `critiqued`, or a critic at work | side spec, story below the line |
| spec-critiqued | 8 findings, 7 lines | 8 lines | 0 findings |
| spec-answered | 8 lines, no Owner line | `spec-agreed` | unattended: the owner is not asked |
| spec-ready | `spec-agreed` | `tests-written` | the values changed after the yes: back to spec-answered |
| tests-written | `tests-written`, no card | card saved | tiny route |
| card-saved | card, free files, free place | `agent-started`, `codex-started` | a clash: "waits for" |
| built | `built` at a new head | a ship row that contains it | a linked pull request alone closes nothing |
| shipped | the head is pushed | every reviewer of the route started | not this pull request's turn |
| round-due | red and CHANGES, all ended | the builder's new head | a reviewer still runs; the run is open |
| run-red | red and APPROVED | ci-fixer started at this head | CHANGES: round-due has it |
| run-missing | no run after `quietMinutes` | a run | GitHub not reached |
| approved | approved, green, `autoMerge` on, a feature too | `merged`, or a refusal | a due Look OK, an open question, an owner-only step: the row names it; `autoMerge` off: a call |
| merged | no recap line | the line | a retro story, which is never merged |
| base-red | a red run at the merge commit | a fix branch for this commit, or a newer green run | a superseded run: the newer one is read |
| base-red-optional | a red optional run | a call for this test was answered | the same test red again; new work is not held |
| place-free | 2 places, 3 saved cards | 2 calls at once | the third waits |

Refusals and races, added to the spec's journeys:

- github-route: built by Codex collect, by the re-read, with no saved hand-off → ships; no text → a call; an open pull request keeps its text.
- github-route: a new head with a linked pull request → ships; a finished ship of that head → none.
- github-route: red and APPROVED → ci-fixer, then a delta review; green and CHANGES → the builder.
- github-route: dirty worktree, an agent at work, an open part, concerns → no ship, the reason logged once.
- github-route: two agent ends in the same second → one ship. A killed start without a row → once more, then a call.
- local-route: Light → the call names the main conversation.
- watch: nothing open → exit 2; `quietMinutes: 0` → still ends on a result. `Stop` with a watch running, in a subagent, or with nothing open → silent.
- calls: a second start at that head → refused; at a new head, another lens, or after an end without result → starts.
- calls: two stories → a pr-shipper each; no place → `waits for`; after a compaction → shown again; control characters in a test name → cleaned.
- calls: an agent stops, its test run goes on → no call, no second start; its hand-back → the call.
- merge-start: risky, config or workflow change, Away → nothing merged, the refusal is the call; `autoMerge` off → a call; a due Look OK → no start, the row names it.
- calls: CHANGES, the builder's last entry has this session → a message with its agent id; another session or none → a fresh builder.
- before-build: a night run → `--unattended`; a tiny route → no critic and no test-writer.
- overdue: done, at work, held, waiting for a place, or the owner's → silent. More than 5 → `+N more`.
- overdue: a cancelled run → the line; GitHub not reached → `runs not read`.
- Cleanup: a test stops every ship and watch it started.

## Status
- 23-12: written with the spec; the critic has not read it yet.
