<!-- template: spec -->
## Build items
- A (4): the computed start; every way to `built`, also with concerns; the watch and `Stop`; the texts.
- B (3): rows, calls and overdue lines; places and starts; background work.
- C (2): the rows before the build; one run through the whole chain.
- D (3): the merge start; after the merge (recap, freed stories, next story); main red, required and optional.

# Next step starts: the table, samples, old tests and build order

Data file of the spec `next-step-starts.md`. One row: event, next step, who. "Same" means as on the GitHub route.

## Spec values

| Row | Event | GitHub route | Local route | Part |
|---|---|---|---|---|
| spec-committed | Spec committed on its branch, no critique | spec-reviewer | same | C |
| spec-critiqued | A finding has no line in the Critique | main conversation | same | C |
| spec-unread | Critique taken; risky route or over 3 build items; not read as its builder | spec-reviewer with `Pass: builder` | same | C |
| spec-answered | Critique taken, read where needed, no yes | the owner; unattended: main conversation, `story spec-ready <id> --unattended` | same | C |
| spec-ready | Spec ready, no failing tests | risky route or started full chain: test-writer; else main conversation, `story card save` | same | C |
| tests-written | Tests written, no job card | main conversation, `story card save` | same | C |
| card-saved | Card saved, among the first n of `startsOf` | builder; Codex when `trickster codex kind` says so and the tests are written | same | C |
| built | Built | trickster ships | reviewers | A |
| built-open | Built with concerns, or a `Part` step open | main conversation | same | A |
| ship-stopped | Ship stopped | pr-shipper; lanes to approve: the owner | same | B |
| shipped | Shipped, run open or green | reviewers, when it is this pull request's turn to merge | trickster merges | B |
| round-due | Run and every started reviewer ended: CHANGES, red or not | this session's builder by message, with its agent id; else a fresh builder from the hand-off; one brief: failing lines and findings | CHANGES: builder | B |
| run-red | Run red, no reviewer runs or found anything | ci-fixer | none: the builder's check | B |
| round-cap | Round cap reached | the owner | same | B |
| run-missing | No run comes (Actions off, cancelled, nothing required) | main conversation, with the reason | none | B |
| approved | Approved and green at the head | trickster merges | trickster ships (A) | D |
| merge-refused | Merge refused | conflict: pr-shipper; else main conversation | same | D |
| merged | Merged, no recap line | main conversation, `story recap <id>` | same | D |
| base-red | A required run at the newest merge commit ended red | the main conversation calls the repair (spec red-main), once per red commit, before new work | none | D |
| base-red-optional | An optional run there ended red | ci-fixer, at its normal place, once per failing test; holds nothing | none | D |

- Screen changes: the picture check comes before the reviewers, as today.
- A run "never comes" when GitHub shows none for the pushed head after `quietMinutes`, or it was cancelled. GitHub not reached: `runs not read`, nothing guessed.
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
| spec-unread | risky, or 4 build items, no `critiqued` with pass=builder | that fact | 3 build items on the normal route |
| spec-answered | 8 lines, no Owner line | `spec-agreed` | unattended: the owner is not asked |
| spec-ready | `spec-agreed` | risky: `tests-written`; normal: card saved | the values changed after the yes: back to spec-answered |
| tests-written | `tests-written`, no card | card saved | tiny route |
| card-saved | 3 cards, 2 places: 2 calls at once; one story and no line: one call | `agent-started`, `codex-started` | the third, a clash: "waits for" |
| built | `built` at a new head | a ship row that contains it | a linked pull request alone closes nothing |
| shipped | the head is pushed | every reviewer of the route started | not this pull request's turn |
| round-due | red and CHANGES, all ended | the builder's new head | a reviewer still runs; the run is open |
| run-red | red and APPROVED | ci-fixer started at this head | CHANGES: round-due has it |
| run-missing | no run after `quietMinutes` (a head that moved: from when it was first read) | a run | GitHub not reached |
| approved | approved, green, `autoMerge` on, a feature too | `merged`, or a refusal | a due Look OK, an open question, an owner-only step: the row names it; `autoMerge` off: a call |
| merged | no recap line | the line | a retro story, which is never merged |
| base-red | a red run at the merge commit | a fix branch for this commit, or a newer green run | a superseded run: the newer one is read |
| base-red-optional | a red optional run | a call for this test was answered | the same test red again; new work is not held |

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
- calls: an agent stops without its hand-back, a command of its own is listed → no call, no second start; its next event ends the row, its hand-back brings the call; no event for `quietMinutes` → `stopped without a report, its command may still run`.
- calls: the saved GitHub answer is old → `runs not read`, and `trickster next` starts no `gh`.
- github-route: old state, first run (done stories with a `built` and no ship row, merged stories without a recap line) → no ship, no call.
- merge-start: risky, config or workflow change, Away → nothing merged, the refusal is the call; `autoMerge` off → a call; a due Look OK → no start, the row names it.
- calls: CHANGES, the builder's last entry has this session → a message with its agent id; another session or none → a fresh builder.
- before-build: a night run → `--unattended`; a tiny route → no critic and no test-writer.
- overdue: done, at work, held, waiting for a place, or the owner's → silent. More than 5 → `+N more`.
- overdue: a cancelled run → the line; GitHub not reached → `runs not read`.
- Cleanup: a test stops every ship and watch it started.

## Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/ship-gates.test.js` | update | linked is not done; missing file is looked up | A |
| `test/ship/risky-approval.test.js`, `test/helpers/{review-hook,guardrails}.js` | update | the approval ships on the local route only | A |
| `test/story/story-facts-by-check.test.js`, `test/story/fact-refact-author.test.js`, `test/codex/codex-collect-lanes.test.js` | update | `built` asks for the ship; Light: a call | A |
| `test/docs/{switch-part-f,gaps-23-12-texts}.test.js`, `test/unit/workflow-self-fixes.test.js` | update | pr-shipper is for a stopped ship | A |
| `test/story/agents-per-profile.test.js` | update | pr-shipper and ci-fixer per story | B |

## Build order
- **Step 1, one builder**: the table, `openSteps` with the closed-story filter, the ship row with its story (`scripts/lib/runs.js`).
- **Step 2, two builders side by side**, each with its own rows file:
  - First (`steps-ship.js`), the rest of A: `scripts/ship/{auto-ship,ship}.js`, `scripts/codex/collect.js`, `scripts/story/{refact,agents-cli,agent-pulse}.js`, `scripts/checks/tool-facts.js`, `scripts/lanes/check.js`, `scripts/hooks/{agent-gates,agents-status,agents-status-recover,watch-ask}.js`, `hooks/hooks.json`, the texts.
  - Second (`steps-plan.js`), C, calls and places of B, the next-story item of D: `scripts/story/{next,next-start,orchestrate,spec-ready}.js`, `scripts/hooks/{welcome,checkpoint,agent-slots}.js`, `scripts/checks/doctor.js`.
- **Step 3, the first builder** (D): merge start (`scripts/ship/merge.js`), main red, background work.

## Touches
Changed files that the spec's `## Touches` does not name (the spec is at its size limit):
- Code: `scripts/hooks/agents-entry.js`, `scripts/hooks/agents-tool.js`, `scripts/checks/short-path.js`, `scripts/ship/auto-merge.js`, `scripts/ship/start-cli.js`, `scripts/story/one-list.js`, `scripts/story/steps-review.js`.
- Docs: `rules/playbook-loop.md`, `skills/orchestrate/idea.md`, `docs/checks.md`, `docs/specs/next-step-starts.md`, `docs/specs/next-step-starts-data.md`.
- Test helpers: `test/helpers/next-step.js`, `test/helpers/review-hook.js`.
- Tests: `test/install/fast-hooks-count.test.js`, `test/lib/own-temp-background.test.js`, `test/merge/auto-merge-switch.test.js`, `test/merge/merge-pipeline.test.js`, `test/merge/next-step-merge.test.js`, `test/ship/next-step-github.test.js`, `test/ship/next-step-local.test.js`, `test/ship/ship-gates.test.js`, `test/story/agents-per-profile.test.js`, `test/story/before-build.test.js`, `test/story/looks-finished.test.js`, `test/story/next-start.test.js`, `test/story/next-step-round.test.js`, `test/story/open-steps.test.js`, `test/story/overdue.test.js`, `test/story/watch-result.test.js`, `test/unit/chat-titles.test.js`, `test/unit/short-path.test.js`, `test/unit/start-cli.test.js`, `test/unit/steps-review.test.js`, `test/unit/workflow-map-events.test.js`.

## Status
- 23-12: written with the spec; read as its builder at a5a5d42a.
