# Team playbook

Rules every session of trickster's development follows, for every person, clone and agent. One line per rule; a correction lands here (or in its own rule file) the same turn (rule `playbook-loop`). `CLAUDE.md` holds the rest. Owner-only: the owner playbook.

## Looks and wording

- Write a story `#<id> (<short title>)`, a pull request `PR #<n>`, never a bare number, also in lists and questions.
- Every document (spec, card, hand-off, report, note) is structured: the answer first, a table for two or more attributes, else bullets or numbered steps, no paragraph over two sentences, each fact once (owner 21-12).
- A status line starts with a bold state and names the story; no commit shas or agent ids.
- The dashboard is for desktop only: no phone or touch states in drawings, specs or tests; the narrow desktop width stays (owner 26-12).
- Screen work: measure against the section sheets and the layout note side by side (a whole-page target: against it), settle each difference in one Q&A round, then build once.
- A visual-only fix (CSS, layout, colour) is checked by its screenshot against the target, not CSS unit tests; one agent builds, one review.

## Specs and features

- A risky card (hook, parser, gate) lists its threat classes; the security reviewer reads its spec and failing tests first.
- One review round per review (spec and code); fixes are checked by the next stage. A finding a spec Decision sends to Known limits is no fix round.
- Management by exception: unattended, the orchestrator does gaps and leftovers and takes the recommended answer itself (options weighed, facts checked, decision logged). Only a hard decision (costly to undo, a safety gate, a big screen change) waits (owner 21-12, 22-12).
- An open point unchecked for `pointsDays` days is checked before its story starts (`trickster story points <id>`, skill `orchestrate`, list; #689).
- Stories run in parallel when each has its own branch and they share no files; never a PR on another open PR.
- A flow a person uses (install, update, dashboard, a command) gets one real run before it counts as done: from the tag, through Claude Code, in a fresh repo for an install. A fake terminal test never replaces it.
- Reviews also check the spec against how comparable tools do it.
- The spec's `## Status` changes in the same PR as the code; `README.md` only for user-facing changes; history as `docs/changes/<id>-<slug>.md` beside `CHANGELOG.md`. `docs/specs/trickster.md` is at 800 lines: no net line.

## Stories

- Workflow problems from projects arrive as issues labeled `feedback`: file them as ideas at session start.
- A missing feature of the owner's first named project is looked up in `docs/parity.md` (status and owning story told back); not there: a new row and a story, same turn.
- Blocking findings (rule `review-buckets`) are fixed tests-first before merging; every low is answered before the merge (`trickster story low <id>.<n>`: idea or drop), never a GitHub issue.
- Waste elimination: avoidable work (a review, run, wait or question that changed nothing) is a gap too: look for it at every merged story and night, with its count and fix. Every gap is placed as `skills/orchestrate/list.md` says (owner 21-12, 23-12).
- Benefit tracking: the first real help of a workflow change is one line `Paid off: …`; none after five chances or two weeks: `Has not paid off: …` (owner 23-12).
- Flow (day and night; specs, builds, shipping): after started stories, **enabler first** (what speeds up the next ones), then **shortest job first** (ready and small). A big story never holds up finished work. Checked by the orchestrator at each merge, unasked (owner 23-12).
- Finish the current plan before building the next, which meanwhile gets only round, spec, critique and yes; a story with commits or an open PR is finished first. Stories that share a core workflow file (`modes.md`, `notice.md`, card code, hooks, config format) build one at a time, each merged first (owner 21-12).
- A bug found while building is fixed in that story; another open story when it owns the files; its own fix story only when none does.
- Spec `## Parts` rows after A are `Part <letter>:` steps of the same story, one branch, one PR. A done story gets new parts: `story reopen <id> "<why>"`. Each part is committed there, checked by CI and reviewed as its own small change; main comes in when a file both changed moved; dev or main gets one merge, the whole story.
- Simplest general way (owner 27-12): for every story, spec and gap, before drafting, ask in order: what can be removed, which one general rule covers all cases, only then what to add. A second case in one area: stop, find the shared cause, no patch. An earlier spec gets this cut before its start; a cut changing what the owner agreed is shown first. Nothing here weakens a safety gate, review or hook without the owner's yes.
- A change to how the workflow runs (who does a step, a harness format, a rule's wording) gets the owner's Q&A first (options, a recommendation), never decided alone (owner 21-12).
- Stories sharing files, area or spec: the start check refuses the second (`planner.overlap`) and names the other story; related small stories go on one PR (`story put <x> into <y>`) in ordered parts, one in flight, the owner's first.
- A behind PR merges as it is when its merge with main is clean and shares no file. `trickster merge` takes the base into any other story's branch itself.
- While a local merge or check gate runs, no builder or test-writer runs tests.
- Decide a change's home (story, branch, worktree) before the first write; a blocked tool means re-plan, never a workaround.
- A new thing found on the way is fixed only if it blocks the session's goal, else parked as one line on its story.

## Agents and cost

- Every agent brief starts "Job card on story #<id>, branch <b>." and asks for the fact line as the last line; a reviewer records its verdict with `trickster verdict <APPROVED|CHANGES> --sha <head>`.
- A brief asks for the short report of rule `agent-reports`; details in the hand-off.
- Save the card before every builder brief. Create agent worktrees with `git worktree add --no-track`.
- Every report is ticked against its brief; a skipped item goes back with "why" the same turn.
- Before the hand-back, the builder checks that every spec row is built. (lesson: spec row not built, 2026-12-29)
- Before the hand-back, the builder checks that every new condition has a test. (lesson: new condition built without its test, 2026-12-29)
- Before the hand-back, the builder rereads and corrects every comment the change touches. (lesson: wrong comment, 2026-12-29)
- Before the hand-back, the builder rereads and corrects every text the change touches. (lesson: stale text, 2026-12-29)
- Before the hand-back, the builder corrects every touched line that says what is built or open. (lesson: stale status claim, 2026-12-29)
- A CHANGES verdict goes back to the same builder, tests first.
- A new drawing-critic text (`agents/ux-reviewer.md`, `skills/orchestrate/ux-read.md`) is tested first: old and new each read 3+ logged drawings of this repository (retro subject `ux-round <n> …`), remarks hidden, at most 12 findings; the one that finds more is kept.
- Check Codex's usage limit (newest `.trickster/codex/*.log`) before giving it work.
- Custom agents only when the user asks.
- trickster ships a built (local route: approved) branch by itself. With `builders` above 0, `trickster:pr-shipper` ships a stopped one and `trickster:ci-fixer` fixes a red PR, never the main conversation by hand (owner 21-12, 23-12).
- **Fix order**: a bug or workflow problem states its root cause first, read from the diff or the check that fired, never guessed (rule `playbook-loop`); then the Simplest general way; then its home: a product gap is fixed in this session on its own branch (owner 11-12, 21-12).

## Checks

- Every new `test()` call has a literal `{ timeout: 120000 }` (`doctor --audit` no-timeout).
- A new test file goes in its lane's folder (`test/<lane>/`, #1135).
- A changed spec carries every section `doctor --audit` asks for (Touches, Rollout, Contract, Design probe); run `trickster doctor --audit` before reporting.
- A red is read from its saved cause, never by re-running; never cut a background run's output.
- Each red also fixes the plan-time step that missed it and is logged (`trickster story retro log`) the same turn.
- An open PR's new head goes out with `trickster ship`, never `git push`; CI green first, then reviews. An approval stays until its subject changes (`approvalCarry`, `docs/features/ship-and-merge.md`): a changelog commit keeps both, a test, CSS or picture change keeps security's, any other voids both.
- Several ready PRs: merge one at a time.

## Releases

- A pin or channel move: idle the agents, merge the pin PR on main, then branches merge main.
- Specs name the test paths of their day; moving tests rewrites no old spec.
