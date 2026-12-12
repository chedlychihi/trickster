<!-- template: spec -->
# Fix spec: a builder's "built" needs its green end check (story #904)

## Problem
Builders report "built" and the work is refused later, at ship or in CI (seen 12-12: an import cycle, a file over the size
limit, a stale test in a lane the change did not select). Three causes:
- nothing compares the `built` fact with a check run, so a builder (or its brief) can skip the end check;
- the end check leaves out what only ship and merge check: the lint (file size, spec marker), the audit of the changed files
  and the files another story declares;
- one unapproved lane stops the whole check, so it proves nothing (seen on #429).
A fourth one costs messages: the agent files say the probe line ends the report, the hook wants the `fact:` line last.

## Decision (owner, 12-12)
Trickster does not record work as built until the end check is green at the same commit. The end check gets the missing checks.

## Spec values
1. The builder's check is `trickster check --no-post --story <id>`, also with `--all`. Before any lane it runs, over the changed
   files: `lintFile` with the config's lint, `auditChanged`, and `undeclaredChanges` (a warning under `planner.overlap: "warn"`,
   as at ship). It prints every problem of all three, then exits 1 without running a lane.
2. In that form an unapproved lane is left out, never run; the approved lanes run. It prints
   `not run (unapproved in this clone): <names>; CI runs them`. Unapproved lanes alone do not make the check red. `--light`, a
   posted check and ship refuse an unapproved lane as today.
3. Its `runs.jsonl` row adds `story`, `dirty: true` when tracked or untracked files are uncommitted, and `unapproved: [<names>]`.
4. A builder's `built` is recorded only when the last such row of that story has `status: "green"`, the fact's commit and no
   `dirty`. This holds for a `fact: built` line and for a first line `DONE`. Otherwise no fact, and one finding:
   `built: no green "trickster check --no-post --story <id>" at <sha9>`.
5. The builder hears it at once: its hand-back with a `fact: built` line that value 4 refuses is refused (PreToolUse, exit 2) with
   `Run trickster check --no-post --story <id> at <sha9>, then report again; if it stays red, report DONE_WITH_CONCERNS or
   BLOCKED without the fact line`. A hand-back without that line passes.
6. No requirement when the work profile's `builderCheck` is `related`, for Codex, or for a story without a branch. Anything
   unreadable passes the hand-back and is a finding (the hook never blocks on its own failure).
7. One report order in `agents/*.md` and the rules: the summary, the `probe:` line, `Processes left: none`, then the `fact:` line last.
8. The `lib` lane's `files` gains `.github/workflows/trickster-ci.yml` (its test reads that file).

## Test plan
1. Value 1: a branch with a file over the limit, a new import cycle and a file another in-flight story declares: exit 1, all three
   named, no lane started. A clean branch: the lanes run.
2. Value 2: one approved and one unapproved lane: the approved one runs, exit 0, the line names the other. The same with `--light`
   refuses as today. The unapproved lane's command is never started.
3. Value 3: the row's fields, with a clean and with a dirty tree.
4. Value 4, by the stop hook's stdin: green at the commit records `built`; no row, a red row, another commit, a dirty row and a
   newer red row each record nothing and leave the finding; both the fact line and the plain `DONE`.
5. Value 5: the hand-back is refused with the line; the same report without the fact line passes; an unreadable runs file passes.
6. Value 6: profile `light`, role `codex`.
7. Value 7: no agent file says the probe line ends the report; value 8: the lane selects on a workflow change.

## Reuse
Extends `scripts/lanes/check.js` (`audited`, `runCheck`), `scripts/lanes/unapproved.js`, `scripts/lib/runs.js` (`appendRun`),
`scripts/hooks/agents-status.js` and `scripts/story/overlap.js` (`undeclaredChanges`, as ship calls it).

## Non-goals
Approving a lane for the owner; a check for Codex jobs (collect has its own); the lessons part of #891.

## Status
agreed 12-12. tests first: 9aabe1de8
