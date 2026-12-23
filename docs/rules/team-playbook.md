# Team playbook

Rules every session of trickster's development follows, for every person, clone and agent. One line per rule; a correction lands here (or in its own rule file) the same turn (rule `playbook-loop`). `CLAUDE.md` holds the rest. Owner-only: the owner playbook.

## Looks and wording

- A story is written `#<id> (<short title>)`, a pull request `PR #<n>`, never a bare number, also in lists and questions.
- Every document (spec, card, hand-off, report, note) is structured: the answer first, a table for two or more attributes, else bullets or numbered steps, no paragraph over two sentences, each fact once (owner 21-12).
- A status line starts with a bold state and names the story; no commit shas or agent ids.
- The dashboard is desktop only: no narrow or mobile drafts, shots, CSS or tests.
- Screen work: measure against the section sheets and the layout note side by side (a whole-page target: against it), settle each difference in one Q&A round, then build once.
- A visual-only fix (CSS, layout, colour) is checked by its screenshot against the target, not CSS unit tests; one agent builds, one review.

## Specs and features

- A risky card (hook, parser, gate) lists its threat classes; the security reviewer reads its spec and failing tests first.
- One review round per review (spec and code); fixes are checked by the next stage. A finding a spec Decision sends to Known limits is no fix round.
- Management by exception: unattended (night or Away), the orchestrator does the batch's gaps and leftovers and takes the recommended answer itself, with care: it weighs the options, checks the facts, logs the decision with its reason. No question and no list for the morning; only a hard decision (costly to undo, a safety gate, a big screen change) waits (owner 21-12, 22-12).
- An old story (weeks old, or from a punch list) is refined before it is specced: the drafter reports what is done and left, the owner says keep, shrink or close, then the critic runs (owner 21-12).
- Stories run in parallel when each has its own branch and they share no files; never a PR on another open PR.
- A flow a person uses (install, update, dashboard, a command) gets one real run before it counts as done: from the tag, through Claude Code, in a fresh repo for an install. A fake terminal test never replaces it.
- Reviews also check the spec against how comparable tools do it.
- The spec's `## Status` changes in the same PR as the code; `README.md` only for user-facing changes; history as `docs/changes/<id>-<slug>.md` beside `CHANGELOG.md`. `docs/specs/trickster.md` is at 800 lines: no net line.

## Stories

- Workflow problems from projects arrive as issues labeled `feedback`: file them as ideas at session start.
- A missing feature of the owner's first named project is looked up in `docs/parity.md` (status and owning story told back); not there: a new row and a story, same turn.
- Blocking findings (rule `review-buckets`) are fixed tests-first before merging; every low is answered before the merge (`trickster story low <id>.<n>`: idea or drop), never a GitHub issue.
- A workflow gap met while working is filed the same turn as an idea with `--gap` (or a line of the run's one gaps story, `story put <id> into <story>`); each low is answered the same turn (`trickster story low`). A report line alone is never enough (owner, 21-12).
- Flow (day and night; specs, builds, shipping): after started stories, **enabler first** (what speeds up the next ones), then **shortest job first** (ready and small). A big story never holds up finished work. Checked by the orchestrator at each merge, unasked (owner 23-12).
- Finish the current plan before building the next, which meanwhile gets only spec, critique and Q&A; a story with commits or an open PR is finished first. Stories that share a core workflow file (`modes.md`, `notice.md`, card code, hooks, config format) build one at a time, each merged first (owner 21-12).
- A workflow problem, bug or redundant step that holds work up states its root cause first, then today's fix (rule `playbook-loop`, owner 11-12).
- A problem's cause is found by reading the change and its code (the dirty file's diff, the check that fired), never guessed; the root-cause line cites what was read (owner 21-12).
- A bug found while building is fixed in that story; another open story when it owns the files; its own fix story only when none does.
- Spec `## Parts` rows after A are `Part <letter>:` steps of the same story, one branch, one PR. A done story gets new parts: `story reopen <id> "<why>"`.
- Local optimum: an improvement (workflow, code, screen, cost) starts from the goal, not from today's step, and compares three angles before one is picked: tune the step, reach the goal another way, drop the step. The pick says why the others lost, also when the obvious one wins. No angle drops or weakens a safety gate, review or hook without the owner's yes (owner 23-12).
- A change to how the workflow runs (who does a step, a harness format, a rule's wording) gets a Q&A with the owner first: options and a recommendation, never decided alone (owner 21-12).
- Stories sharing files, area or spec: the start check refuses the second (`planner.overlap`) and names the other story; related small stories go on one PR (`story put <x> into <y>`) in ordered parts, one in flight, the owner's first.
- With `merge.syncScope: "none"` and `merge.behindOk: "clean"` (#866) a behind PR merges when its merge with main is clean and shares no file (`trickster switch behindOk off`, owner, turns it off). Otherwise after each merge: `trickster story catch-up --merged <sha>`, re-ship, delta review (the base merge's diff only); 2+ ready PRs use the train, most-clashing first.
- While a local merge or check gate runs, no builder or test-writer runs tests.
- Decide a change's home (story, branch, worktree) before the first write; a blocked tool means re-plan, never a workaround.
- A new thing found on the way is fixed only if it blocks the session's goal, else parked as one line on its story.

## Agents and cost

- Every agent brief starts "Job card on story #<id>, branch <b>." and asks for the fact line as the very last line; a reviewer records its verdict with `trickster verdict <APPROVED|CHANGES> --sha <head>` (#884).
- A brief asks for the short report of rule `agent-reports` (#830); details go to the hand-off file.
- Save the card before every builder brief. Create agent worktrees with `git worktree add --no-track`.
- Every report is ticked against its brief; a skipped item goes back with "why" the same turn.
- A CHANGES verdict goes back to the same builder, tests first.
- A change to the drawing critic's text (`agents/ux-reviewer.md`, the draft read in `skills/orchestrate/ux-read.md`) is tested first: old and new text each read at least 3 logged drawings (retro subject `ux-round <n> …`), the user's remarks hidden, at most 12 findings each; the text that finds more is kept. Only this repository's drawings, never another project's.
- Check Codex's usage limit (newest `.trickster/codex/*.log`) before giving it work.
- Custom agents only when the user asks.
- trickster ships a built (local route: approved) branch by itself; a stopped ship goes to `trickster:pr-shipper`, a merge to it or the merge train, never to the main conversation running `trickster ship` and `trickster merge`; the main conversation starts reviews and reads reports (owner 21-12).
- **Fix order**: root cause with what was read (rule `playbook-loop`), then three angles (Local optimum), then its home: a product gap is fixed in this session on its own branch; anything else new is one line on its story.

## Checks

- Every new `test()` call has a literal `{ timeout: 120000 }` (`doctor --audit` no-timeout).
- A new test file goes in its lane's folder (`test/<lane>/`, #1135).
- A changed spec carries every section `doctor --audit` asks for (Touches, Rollout, Contract, Design probe); run `trickster doctor --audit` before reporting.
- A problem is fixed at its root in the product; a red is read from its saved cause, never by re-running; never cut a background run's output.
- Each red also fixes the plan-time step that would have caught it, and is logged with `trickster story retro log` the same turn.
- An open PR's new head goes out with `trickster ship`, never `git push`; CI green first, then reviews. An approval stays until its subject changes (`approvalCarry`, `path-by-risk.md`): a changelog commit keeps both, a test, CSS or picture change keeps security's, any other voids both.
- Several ready PRs: one `trickster merge --train`. A lone one: merge, wait for CI once, merge again.

## Releases

- A pin or channel move: idle the agents, merge the pin PR on main, then branches merge main.
- A spec names the test paths of its day; a later move of tests does not rewrite old specs.
