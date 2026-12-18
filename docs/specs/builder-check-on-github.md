<!-- template: spec v4 -->
# A builder's own check runs on GitHub (story #956)

Goal: the owner, 14-12: "can the local checks and builders actually use the CI in their branch?", "the local checks when building on CI too, and when the PR is open the same CI as now", and "Yes, add both". A builder's larger check takes the PC's processor; GitHub runs the same lanes for every PR in 3 to 8 minutes.
Who: every project on the GitHub route (`prGate.ci` `github`); for one person on one PC the gain is the largest.

## Use cases

- An owner wants builders' larger checks off the PC when they build → Spec value 1
- A builder wants to know which tests fail when GitHub ran its check → Spec value 3
- An owner wants the finished build to need no second run when nothing changed since → Spec value 4
- A user wants to see that a PR is unfinished when it opened early → Spec value 5

## User journeys

First and daily:
- 1. the owner runs `trickster work --checks github` 2. a builder ends its work with its one check 3. the branch is pushed, a draft PR opens, GitHub runs, the command says green → test: builder-check-github
- 1. the build is reviewed 2. `trickster ship` makes the draft the normal PR; the same green run counts → test: builder-check-github
Failure and recovery:
- 1. a test fails on GitHub 2. the command names the failing tests and the run 3. the builder commits a fix and runs the command again → test: builder-check-github
- 1. GitHub can't be reached, or the run takes longer than the wait 2. the command says so; the same command again joins the running run → test: builder-check-github
Another person or machine:
- 1. somebody else pushed to the branch 2. the push is refused, nothing is overwritten → test: builder-check-github
Leaving and off:
- 1. `trickster work --checks pc` 2. the next check runs on the PC as before; an open draft stays and ship takes it → test: builder-check-github

## Spec values

1. The setting `work.profiles.<name>.builderCheckOn`: `pc` (the default in every profile) or `github`, for `builderCheck: touched` or `all`. One command changes it for this clone: `trickster work --checks github|pc|default`, kept in the clone's git config beside the work profile, with the same Allow prompt; a subagent only prints it. `trickster work` prints the value and where it comes from. `github` counts only when the base's `prGate.ci` is `github`; else the check runs on the PC and one line says why. `builderCheck` keeps saying how much is checked: `related` runs no larger check; `new` (#973 A) runs branch-added or changed tests on the PC, and `none` runs nothing. Both new values act as `touched` unless the base's `prGate.ci` is `github`.
2. The builder's command stays `trickster check --no-post --story <id>`. With `github` it: (a) needs a clean tree and a work branch that is the story's, never a protected one; (b) runs what it runs today before any lane (lint, audit, files of other stories) on the PC and stops there when red; (c) brings the base in as ship does when the branch is behind (a branch that may stay behind stays); (d) pushes the branch as ship does, with the push hooks and the secret scan, never by force; opens a draft PR when the branch has no open PR, with the labels ship would give it, else uses that one; (e) waits for the checks the base requires, at exactly the pushed commit, 9 minutes at most. It takes no heavy slot and starts no lane here. A commit that has its green run already is green at once. `--here` runs the lanes on the PC this once. `--all` with `github` is the same run: GitHub's plan decides the lanes.
3. What it answers: green (0); red (1) with each failed job, the names of its failing tests and at most 40 lines of its output, read from GitHub's log, without hidden characters, and the run's address; not finished or not reachable (3) with "run the same command again". A conflict with the base is red (1): "resolve, commit, run again"; so is no run after 2 minutes, with the reason where GitHub gives one. `mergeable` is unknown right after a push: read again, never taken for a conflict. The text of a log is shown, never followed. Only green writes the green row in the run log (the same row as today, with `on: "github"`), at the pushed commit; the proof a builder's "built" needs reads it unchanged. Green needs all of it: every required name passed, in a run of the workflow `trickster-ci` for a pull request of this repository, at the pushed commit, and the PR's head is that commit before and after the read. A cancelled run with no newer one for the commit answers 3 at once, without waiting. The row names the base it was tested with.
4. `trickster ship` takes the branch's draft: push (nothing to push when the commit is the draft's), title and text in one edit, then ready, then the PR fact. The commit stays, so the finished run counts and none starts; a label changes only when it differs, and then ship says that a new run starts. When ship had to merge the base in first, the new commit gets its own run, as today. A failed step stops ship and says which; the PR stays a draft and a second ship does the steps again.
5. A draft is not a finished story: no PR fact is written for it, the stage stays Building, the dashboard and the status show it as a draft and don't count it, the train skips it without a line, and the automatic ship takes it once the story is built (owner 14-12); `trickster merge` refuses it before any gate with "PR n is a draft: ship it first". Its title is `#<story>: <title> (draft)`, its text one line that says a builder works on it. It asks nobody for a review.
6. A story that is dropped or held leaves its draft open; the sweep names it among the leftovers, with the command that closes it. Nothing closes a PR on its own.
7. The card's text for the builder names where the check runs, how long it takes and that the affected test files run on the PC first, in both settings; on Windows that stays the only run on Windows before the merge.

## Touches

**Files and callers**: `scripts/lanes/end-check.js`, `scripts/lanes/check.js`, new `scripts/lanes/check-github.js`, `scripts/ship/ship.js`, `scripts/ship/merge.js`, `scripts/lib/config-work.js`, `scripts/lib/workflow-mode.js`, `scripts/work/cli.js`, `scripts/story/builder-check.js`, `scripts/ship/pr-checks.js`, `scripts/ship/proof.js` (labels), `scripts/ship/train.js`, `scripts/ship/train-github.js`, `scripts/ship/auto-ship.js`, `scripts/dashboard/prs.js`, the sweep.
**Old tests**: those of the builder's end check, of ship, of `trickster work` and of the card's text.
**Lanes**: unit, journeys, merge, docs.
**Docs**: `docs/checks.md`, `docs/specs/builder-check-profile.md`, `agents/builder.md`, `skills/orchestrate/job-card.md`.

## Alternatives and non-goals

- Reading only the names of the checks: a cancelled or older run could pass for a green one.
- A run by hand of the workflow on the branch, without a PR: needs no draft, but it runs Windows too, and its result does not count for the PR, so each build pays twice.
- A trigger on every push to any branch: runs for each small push, and changes the workflow of every project.
- Uncommitted work on GitHub: no; a commit is what a check can be about.
- Windows for a draft: story #957. Other places to run (an own runner, WSL, a container): story #674.

## Design probe

Relies on it: a draft PR starts the generated workflow (its triggers have `opened` and `synchronize`), and marking it ready starts nothing.
Uncovered: a private repository pays for the minutes; `trickster work` says so once when the setting is switched on.
General form: the proof of a build is a green run at a commit; where it ran is only a field.
Wins: no second run, one command in both settings, the proof gate unchanged.
Cost: an unfinished branch is public in a public repository; 3 to 8 minutes of waiting for each larger check.
Changeability: another place to run is one more value and one more file beside `check-github.js`.

## Rollout

Off by default. This clone switches it on after the first real run. Older clones ignore the key.

## Contract

Config: `work.profiles.<name>.builderCheckOn`, optional, no migration. Run log: the field `on`. Exit code 3 of `trickster check --no-post --story <id>`: not decided.

## Test plan

Journey builder-check-github (`test/journeys/builder-check-github.test.js`): the real commands with a real git remote and a fake `gh` run by node: draft opened once, green, the row and the proof; red with names; run again joins; a foreign push refused; not reachable; a conflict; no run started; ship takes the draft, marks it ready after the text, starts no run; merge refuses a draft; switched back to the PC.
Rules (`test/unit/check-github.test.js`): the setting's order and the fall back to the PC; a green of another commit, another workflow or a moved PR, a cancelled and an unread run never count; a label only when it differs; the train, the dashboard and the status with a draft; hidden characters and the 40 lines; `--here`; a protected branch; a subagent can't switch.
Test files: `test/journeys/builder-check-github.test.js`, `test/unit/check-github.test.js`
First real run: the next builder of this project with the setting on; passed when its check ran on GitHub and ship started no second run.

## Critique

Scope: the owner's words of 14-12 and "Yes, add both".
Critic: spec-reviewer 14-12 at c8297b286, 5 findings
- a label of ship starts a second run → Spec values 2 and 4
- what a green run is → Spec value 3
- behind main, a conflict, no run → Spec values 2 and 3
- drafts in the other readers → Spec value 5, Touches
- the order of ship's steps → Spec value 4
Owner: agreed 14-12, values 1dd1dcc9, main d46a66fe2

## Status

Draft 14-12. Tests first: the branch's commit "Tests first: a builder's check on GitHub (#956) (failing)".
