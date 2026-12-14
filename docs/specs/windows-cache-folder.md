<!-- template: spec v3 -->
# Fix spec: the Windows run stops on its own cache folder (#663)

Goal: since 13-12 every Windows run on main ends red with "check source changed while running" although its tests pass. The only test
file in all six runs read is `test/unit/lost-worktree.test.js`; its helper starts PowerShell in the checkout, where PowerShell with
a private profile can write its module cache (#776, #788).

## Spec values

1. The helper's PowerShell runs in the temp folder, as those of #776 and #788 do.
2. A check that stops because the source moved names what moved: HEAD and at most 5 files.

## Touches

- `test/helpers/lost-worktree.js`, `test/process-start.test.js`, `test/unit/affected-check.test.js`.
- `scripts/lanes/check.js` (one line), `scripts/lanes/changed-text.js`, `docs/changes/663-windows-cache-folder.md`.

## Alternatives and non-goals

- Ignoring the folder in git: refused, the check would no longer see a file that really appears.

## Design probe

Uncovered: the cause is a hypothesis: the folder did not appear on a fast PC and no log names it; value 2 names the file if it is another.
General form: no child of a test or a check works in the checkout unless it must.
Wins: a true Windows result on main.
Cost: one option and one small function.
Changeability: one place each.

## Rollout

Nothing to set; it counts from the next run on.

## Contract

The message keeps its start, `check source changed while running`.

## Test plan

1. The helper's start names the temp folder. 2. A source edited while lanes run: the message names it; HEAD moved, and more than 5 files, read right.

## Critique

Critic: spec-reviewer 14-12 at f4adeea9, 3 findings
- The cause is a hypothesis, not shown by a log → Spec value 2: the next run names the file; the probe says so
- "As every other one" is too strong: `why-run.js` runs in its trace folder → Spec value 1 reworded
- HEAD moved and more than 5 files are untested → Spec value 2: two cases in the test plan
Owner: recommended answers, unattended 14-12, values e24c3792, main edebed98f

## Status

Built, tests first (9fb231a3). Open: the next Windows run on main shows whether the cause was right.
