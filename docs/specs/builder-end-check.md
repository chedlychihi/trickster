<!-- template: spec v4 -->
# Fix spec: a builder's "built" needs its green end check (story #904)

Use case: a builder reports work as done and the owner expects it to pass ship and CI; today it is refused there instead.

## Problem
Builders report "built" and the work is refused later, at ship or in CI (seen 12-12: an import cycle, a file over the size
limit, a stale test in a lane the change did not select). Three causes:
- nothing compares the `built` fact with a check run, so a builder (or its brief) can skip the end check;
- the end check leaves out what only ship and merge check: the lint (file size, spec marker), the audit of the changed files
  and the files another story declares;
- one unapproved lane stops the whole check, so it proves nothing (seen on #429).
A fourth one costs messages: the agent files say the probe line ends the report, the hook wants the `fact:` line last.

Threat model: a sloppy agent, not a hostile one. It skips the check, checks before its last commit, or leans on the row of another
story or branch. Classes to test: a stale commit, another story's or branch's row, a dirty tree, a newer red row, a cut-off run log.

## Decision (owner, 12-12)
Trickster does not record work as built until the end check is green at the same commit. The end check gets the missing checks.

## Use cases

- A builder wants the same checks as ship when it finishes → Spec value 1
- A builder wants to finish when the owner has not approved a lane and CI runs it → Spec value 2
- The owner wants "built" to mean checked when an agent reports it → Spec value 5
- A builder wants to hear at once what is missing when it reports too early → Spec value 6
- The owner wants light work to stay light when the profile asks no lane check → Spec value 7

## User journeys

First and daily:
- 1. last commit 2. end check green 3. report with the fact line 4. built recorded → test: check-then-built
Failure and recovery:
- 1. report without the check 2. refused with the command 3. check, report again → test: hand-back-refused
- 1. the check stays red 2. report DONE_WITH_CONCERNS without the fact line 3. it passes, nothing recorded → test: hand-back-refused
Another person or machine:
- 1. a clone where no lane is approved 2. the check names the lanes CI runs 3. built names them too → test: unapproved-lanes
Leaving and off:
- 1. profile light or a Codex job 2. no check is asked → test: no-requirement

## Spec values

1. The builder's check is `trickster check --no-post --story <id>`, with `--all` when `builderCheck` is `all`. Before any lane it runs,
   over the changed files: `lintFile` with the config's lint, `auditChanged`, and `undeclaredChanges` (a warning under
   `planner.overlap: "warn"`, as at ship). It prints every problem of all three, then exits 1 without running a lane. Every card
   text names `--story <id>`, the `all` form too (`scripts/story/builder-check.js`, `agents/builder.md`).
2. With `touched` or `all` in that form, when `prGate.ci` is `github`, an unapproved lane is left out, never run; the approved lanes run. It prints
   `not run (unapproved in this clone): <names>; CI runs them`. Unapproved lanes alone never make it red, also when no lane is
   left to run. Without GitHub CI, and for `--light`, a posted check and ship, an unapproved lane stops the check as today.
3. Its `runs.jsonl` row adds `story`, `dirty: true` when tracked or untracked files are uncommitted, and `unapproved: [<names>]`.
4. The check is the builder's last step: a commit after it, a fix round too, needs it again. A merge of the base that the main
   conversation makes after the report needs nothing.
5. A builder's `built` is recorded only when the last such row of that story and branch is green, not `dirty`, and at the right commit:
   the fact line's, or for a first line `DONE` the head of the story's branch. Otherwise no fact, and one finding:
   `built: no green "trickster check --no-post --story <id>" at <sha9>`. A recorded fact carries the row's `unapproved` names.
6. The builder hears it at once: its hand-back (PreToolUse on `SubagentHandback`, a new matcher in `hooks/hooks.json`) that value 5
   would refuse, by fact line or by a first line `DONE`, exits 2 with `Run trickster check --no-post --story <id> at <sha9>, then report
   again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line`. Any other hand-back passes.
7. With `new` (#973 A), only branch-added or changed test files run through an approved lane runner; unapproved is not run, never green. Its green must be at the current branch head. With `none`, built needs only that head commit (screen pictures still apply). Both act as `touched` unless the base's `prGate.ci` is `github`. No check requirement for `related`, for Codex, or for a story without a
   branch. Anything unreadable passes the hand-back and leaves the finding (the hook never blocks on its own failure).
8. One report order in `agents/*.md` and `rules/agent-reports.md`: the summary, the `probe:` line, `Processes left: none`, then the
   `fact:` line last.
9. The `lib` lane's `files` gains `.github/workflows/trickster-ci.yml` (its test reads that file).

## Touches

**Files and callers**: new `scripts/lanes/end-check.js` (values 1-3) with one call in `scripts/lanes/check.js` (at its 260-line limit);
  new `scripts/hooks/built-gate.js` (values 5-7) with one call each in the stop and in the new PreToolUse branch of
  `scripts/hooks/agents-status.js` (255 lines); `hooks/hooks.json`; `scripts/lib/runs.js:appendRun`;
  `scripts/story/builder-check.js`; `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md`,
  `rules/agent-reports.md`; `docs/checks.md`; `trickster.config.json` (value 9).
**Old tests**: `test/helpers/review-gate.js`, `test/phase4-tests-first.test.js`, `test/phase4-review-fixes.test.js` (a green row first).
**Lanes**: unit, story, docs, install (hooks.json).

## Alternatives and non-goals

The check writes a fact itself instead of the hook reading the run log: the same proof with one more fact kind, and a check run in
the middle of the work would already say built. Comparing file trees instead of commits: only an amended message would gain.
Not here: approving a lane for the owner; a check for Codex jobs (collect has its own); the lessons part of #891.

## Design probe

Uncovered: a builder resumed with an old card still runs the old command; the hook enforces all the same (value 5).
General form: one gate function for the stop and the hand-back; a new proof joins it there.
Wins: ship and CI refusals move to the builder's own last minutes.
Cost: one lane run per build; the static checks add seconds.
Changeability: a new static check is one entry in end-check.js.

## Rollout

No config format change. An older pinned copy lacks the new matcher: the early refusal is missing, the stop's finding holds.

## Contract

New: the row fields of value 3, the lines of values 2, 5 and 6, `unapproved` on the built fact. Kept: the plain check, `--light`, ship.

## Test plan

Journey check-then-built
  A branch with a file over the limit, a new import cycle and a file another in-flight story declares: exit 1, all three named, no
  lane started, also with `--all`. Clean: the lanes run, the row holds the fields, `built` is recorded by the fact line and by `DONE`.
Journey hand-back-refused
  No row, a red row, another commit, another story's row, another branch's row, a dirty row, a newer red row: the hand-back exits 2 with
  the line, for both report forms; the stop records nothing and leaves the finding. DONE_WITH_CONCERNS without the line passes.
Journey unapproved-lanes
  GitHub CI: one approved and one unapproved lane, and no approved lane at all: exit 0, the line names them, their command never starts,
  the built fact names them. Local CI and `--light`: refused as today.
Journey no-requirement
  Profile `light`, a profile switched to light after the card, role `codex`, an unreadable run log: no refusal.
Rules: the card text names `--story <id>` for `touched` and `all`; no agent file says the probe line ends the report; the `lib` lane selects on a
  workflow change; `hooks.json` has the matcher.

## Critique

Critic: spec-reviewer 12-12 at 9a54c0a3, 8 findings
- `--all` rows have no story, so no builder of profile `all` could report built → Spec value 1
- zero approved lanes ends red "no lane ran" → Spec value 2
- two files are at their size limit → Spec value 5 (new modules, Touches)
- no hook runs before a hand-back; a plain `DONE` slips through → Spec value 6
- a commit after the check forces a new run; where does a `DONE` get its commit → Spec value 4
- let the check write the fact itself → declined: a check in the middle of the work would already say built
- missing tests: fix round, profile switch, other story's row → Spec value 5
- no threat model; the report order clashes → Spec value 8
Owner: agreed 12-12

## Status
agreed 12-12; critic's findings folded in. Tests first: 9aabe1de, to be extended for values 1, 2, 5 and 6.
