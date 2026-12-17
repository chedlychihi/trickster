# Team playbook

The rules every session of trickster's own development follows, the same for every person, clone and agent. One line per
rule; a correction lands here (or in its own rule file) the same turn (rule `playbook-loop`). `CLAUDE.md` holds the
rest. Owner-only workflow: the owner playbook.

## Looks and wording

- A story is written `#<id> (<short title>)`, a pull request `PR #<n>`, never a bare number, also in lists, recaps and questions.
- A status line starts with a bold state and names the story; no commit shas or agent ids.
- The dashboard is desktop only: no narrow or mobile drafts, shots, CSS or tests.
- Screen work: compare with the target pictures first (measured side by side), settle every difference in one Q&A round, then build once.
- A visual-only fix (CSS, layout, colour) is checked by its screenshot against the target, not by CSS unit tests; one agent builds it, one review at the end.

## Specs and features

- A risky card (hook, parser, gate) lists its threat classes and gets spec and failing tests read by the security reviewer first.
- One review round per review (spec and code); its fixes are checked by the next stage. A finding a spec Decision sends to Known limits is no fix round.
- Unattended (Away): leftovers with a recommended fix are settled as decisions the same night; only a pure taste choice waits.

- One feature in flight unless the owner accepts more (each on its own branch, no shared files); never a PR on another open PR.
- A flow a person uses (install, update, the dashboard, a command) gets one real run before it counts as done: from the tag, through Claude Code, in a fresh repo for an install. Tests through a fake terminal never replace it.
- Reviews also check the spec against how comparable tools do it.
- The spec's `## Status` changes in the same PR as the code; `README.md` only for what a user does, history as a fragment `docs/changes/<id>-<slug>.md` beside `CHANGELOG.md` (joined at a release). `docs/specs/trickster.md` is at 800 lines: no net line (details in the change's own spec).

## Stories

- Workflow problems from projects arrive as issues labeled `feedback`: triage them at session start.
- A missing feature of the first project the owner names is first looked up in `docs/parity.md` (its status and owning story told back); not there: a new row and a story in the same turn.
- Blocking findings (rule `review-buckets`) are fixed tests-first before merging; lows, also ones the change introduced, go to the track's one punch-list story, never a GitHub issue.
- A story with commits on its branch or an open PR is finished before anything new starts.
- A workflow problem, bug or redundant step that holds work up states its root cause first, then the fix of today's case (rule `playbook-loop`, owner 11-12).
- A bug found while building is fixed in that story; another open story when it owns the files; its own fix story only when none does.
- A spec with 2 or more rows in `## Parts`: `story spec-ready <id> --agreed` (or `--unattended`) files each row after A as a child story with its spec path, Touches and Targets, and makes the story main; row A is its own PR, `ship --story <parent>` says `parts n/m merged`. The parent is Done when part A and every child are. A Done story that gets parts is opened by the main conversation with `story reopen <id> "<why>"`; never file a part as a flat story (#993).
- Stories sharing files, area or spec: the start check refuses the second (`planner.overlap`) and offers `story set <id> --parent <other>`: related small stories go on one PR in ordered parts, one part in flight, the part the owner sees first.
- With `merge.syncScope: "none"` and `merge.behindOk: "clean"` (#866; this repo sets both in a follow-up commit once the pinned package knows the keys) a merge needs no catch-up: a behind PR merges when its merge with main is clean and shares no file; `trickster switch behindOk off` (owner) turns it off. Otherwise: after each merge the orchestrator runs `trickster story catch-up --merged <sha>`, then re-ships and starts a delta review (the base merge's diff only); with 2 or more ready PRs use the train; merge the most-clashing PR first.
- While a local merge or check gate runs, no builder or test-writer runs tests.
- Decide a change's home (story, branch, worktree) before the first write; a blocked tool means re-plan, never a workaround.
- A new thing found on the way is fixed only if it blocks the session's goal, else parked as one line on its story.

## Agents and cost

- Every agent brief starts "Job card on story #<id>, branch <b>." and asks for the fact line as the very last line; a reviewer records its verdict with `trickster verdict <APPROVED|CHANGES> --sha <head>` (#884).
- Save the card before every builder brief. Create agent worktrees with `git worktree add --no-track`.
- Every report is ticked against its brief; a skipped item goes back with "why" the same turn.
- A CHANGES verdict goes back to the same builder, tests first.
- Check Codex's usage limit (newest `.trickster/codex/*.log`) before giving it work.
- Custom agents only when the user asks.
- Correct the rule where it lives, the same turn.

## Checks

- Every new `test()` call has a literal `{ timeout: 120000 }` (`doctor --audit` no-timeout).
- A new test file joins its lane's `files` list in `trickster.config.json` in the same commit.
- A changed spec carries every section `doctor --audit` asks for (Touches, Rollout, Contract, Design probe); run `trickster doctor --audit` before reporting.
- A problem is fixed at its root in the product; a red is read from its saved cause, never by re-running; never cut a background run's output.
- Each red also fixes the plan-time step that would have caught it (card line, rule, trap, earlier check) and is logged with `trickster story retro log` the same turn.
- An open PR's new head goes out with `trickster ship`, never `git push`. CI green first, then the reviews. A new head needs fresh
  approvals, except a head that only merged the base cleanly with the PR's own files unchanged: the merge gate carries the
  approval then (`approval carried from ...`; switch `approvalCarry`, spec `one-proof-per-tree.md`).
- Several ready PRs: one `trickster merge --train`. A lone one: merge, wait for CI once, merge again.

## Releases

- A pin or channel move: idle the agents, merge the pin PR on main, then branches merge main.
- A spec names the test paths of its day; a later move of tests does not rewrite old specs (decided by the
  orchestrator, owner to confirm).
