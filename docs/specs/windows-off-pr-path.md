<!-- template: spec v3 -->
# Windows CI runs on main and nightly, off the PR path (#865)

Goal: a pull request no longer starts a Windows run (36-60 min, cut at the 60 min limit, holds a runner, not required).
Owner 09-12 (flow assessment, fix 3): Windows stays optional and its result stays shown. Parallel lane jobs (#705)
bring Windows under the limit later.

## Spec values

1. The generated workflow runs Windows on push to main, the nightly schedule and by hand; Ubuntu runs on every event.
2. A push to main runs the nightly path (`check --all`): a diff check on a main push would test nothing.
3. The concurrency group is the ref on a pull request (the new push cancels the old run) and the run id otherwise.
4. A missing Windows run on a PR reads "not run on pull requests (runs on main and nightly)", never red or pending.

## Touches

- `scripts/install/ci-workflow.js`, `.github/workflows/trickster-ci.yml`, `scripts/ship/ci-result.js`.
- `test/tools/ci.test.js`, `test/ci-route-setup.test.js`, `test/merge/ci-result.test.js`.
- `CLAUDE.md`, `docs/checks.md`, `docs/specs/one-ci-loop.md`, `docs/specs/strict-ubuntu-only.md`.

## Alternatives and non-goals

- Dropping Windows entirely: rejected, the result is wanted (owner 09-12).
- Non-goal: the strict profile's default `ci.required` (follow-up), parallel lane jobs (#705).

## Design probe

Uncovered: a Windows-only break reaches main before it shows; the main run shows it within the hour.
General form: a slow, non-required platform check runs where it blocks nobody, on the base branch and nightly.
Wins: no 60 min runner held per PR; PR CI is Ubuntu only.
Cost: one matrix expression and one concurrency expression in the generator.
Changeability: the event list and the matrix are in one generator function.

## Rollout

No config change; `trickster update` regenerates the workflow for other projects.

## Contract

The check names stay `check (ubuntu-latest)` and `check (windows-latest)`.

## Test plan

1. Workflow shape: push main, Ubuntu-only matrix on a pull request. 2. Concurrency by event. 3. The missing-Windows line.

## Status

Built on chore/a-865-windows-off-pr-path (tests first 9de7639e); reviews pending.
