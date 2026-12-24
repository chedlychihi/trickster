<!-- template: spec v4 -->
# #1272 This repository's own settings

Type: Fix

The second half of `docs/specs/even-test-groups.md` (value 9). Its first half is merged and installed (version 0.1.4-dev.454).

## Use cases

- Waits for a pull request's slowest test group, whose number was set by hand → Spec value 1

## User journeys

First and daily:
- 1. A pull request runs 2. the plan job reads the last runs on main 3. each group gets as many jobs as its time needs. → test: dev-config-format
Failure and recovery: none: the product's own spec covers unread times
Another person or machine: none: only this repository's runs change here
Leaving and off: none: a line with a number brings the old way back

## Spec values

1. **Test groups**: `parts` goes from `merge` (5), `install` (2) and `unit` (4). No group sets it, so the plan job splits them by measured time.
2. **Workflow file**: the text `trickster update --workflow` writes: the plan step of runs on main gets `GH_TOKEN`.
3. **Config format**: 23 becomes 25, as the last updates wrote it in the main checkout.
4. **Ask rules**: the six rules (Claude Code asks first) for `trickster audit --stories` in `.claude/settings.json`, as the last update wrote them.
5. **Time limit**: `install`: `timeoutMinutes` goes from 30 to 45, because as one job it needs up to 33 minutes on Windows.

Nothing else changes in the three files. The pull request changes the config and a workflow file, so only the owner merges it.

## Touches

- trickster.config.json
- .github/workflows/trickster-ci.yml
- .claude/settings.json
- test/docs/dev-config-format.test.js

## Parts

| Part | One concern | Build items |
|---|---|---|
| B | This repository drops its numbers and takes the new workflow file | 1 |

## Alternatives and non-goals

None: the product's own spec weighed them, this only switches it on here.

## Design probe

Uncovered: the nightly Windows run is split by Ubuntu times, since the 8 runs read are push runs without Windows jobs (gaps list, `scripts/lanes/lane-times.js`).
General form: the split by measured time is the product's part, for every project; this is only this repository's use of it.
Wins: nobody updates numbers when a group grows; the main checkout is clean again.
Cost: one small pull request that the owner merges by hand.
Changeability: a group that should keep a fixed number gets `parts` back in one line, and the test names it.
Loop: opened by a group whose slowest part takes over 5 minutes; the plan job closes it by splitting; its yellow notice tells when it did not.

## Rollout

It works from the first run after the merge; the way back is one line per group.

## Contract

- The check a merge waits for keeps its name, `check (ubuntu-latest)`.
- Every test file still runs in exactly one part.

## Test plan

Journey dev-config-format (`test/docs/dev-config-format.test.js`, updated):
1. this repository's config → no group sets `parts` (value 1)

By hand, on the pull request's own run: the jobs per group and the slowest part, compared with the last run on main.

## Critique
Critic: spec-reviewer 24-12 at 1d44a758, 2 findings
- 1 taken: `install` as one job can run over its 30 minutes on Windows at night → Spec value 5.
- 2 taken as a follow-up: Windows times are never read here → Design probe, gaps list.
Owner: recommended answers, unattended 24-12, values c41449e7, main 4354b2d86

## Status

Built. Next: pull request, review, the owner's merge.
