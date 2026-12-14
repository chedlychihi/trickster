<!-- template: spec v3 -->
# Fix spec: the Windows run stops on its own cache folder (#663)

Goal: since 13-12 every Windows run on main ends red with "check source changed while running" although its tests pass. The only test
file in all six runs read is `test/unit/lost-worktree.test.js`; its helper starts PowerShell in the checkout, where PowerShell with
a private profile can write its module cache (#776, #788).

## Spec values

1. The helper's PowerShell runs in the temp folder, as those of #776 and #788 do.

## Touches

- `test/helpers/lost-worktree.js`, `test/process-start.test.js`, `docs/changes/663-windows-cache-folder.md`.

## Alternatives and non-goals

- Ignoring the folder in git: refused, the check would no longer see a file that really appears.

- The stopped check names what moved: its own change later, tests first (branch fix/a-663-names-what-moved holds a try).

## Design probe

Uncovered: the cause is a hypothesis: the folder did not appear on a fast PC and no log names it. The next Windows run on main shows it.
General form: no child of a test or a check works in the checkout unless it must.
Wins: a true Windows result on main.
Cost: one option.
Changeability: one place each.

## Rollout

Nothing to set; it counts from the next run on.

## Contract

`shortOf` answers as before.

## Test plan

1. The helper's start names the temp folder.

## Critique

Critic: spec-reviewer 14-12 at f4adeea9, 3 findings
- The cause is a hypothesis, not shown by a log → Spec value 1: the probe says so
- "As every other one" is too strong: `why-run.js` runs in its trace folder → Spec value 1 reworded
- HEAD moved and more than 5 files are untested → Spec value 1 stays alone; the message is a later change
Owner: recommended answers, unattended 14-12, values e24c3792, main edebed98f

## Status

Built, tests first (9fb231a3). Open: the next Windows run on main shows whether the cause was right.
