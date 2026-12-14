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

1. The setting `work.profiles.<name>.builderCheckOn`: `pc` (the default in every profile) or `github`. One command changes it for this clone: `trickster work --checks github|pc|default`, kept in the clone's git config beside the work profile, with the same Allow prompt; a subagent only prints it. `trickster work` prints the value and where it comes from. `github` counts only when the base's `prGate.ci` is `github`; else the check runs on the PC and one line says why. `builderCheck` keeps saying how much is checked; with `related` nothing larger runs anywhere.
2. The builder's command stays `trickster check --no-post --story <id>`. With `github` it: (a) needs a clean tree and a work branch that is the story's, never a protected one; (b) runs what it runs today before any lane (lint, audit, files of other stories) on the PC and stops there when red; (c) pushes the branch as ship does, with the push hooks and the secret scan, never by force; (d) opens a draft PR when the branch has no open PR, else uses that one; (e) waits for the checks the base requires, at exactly the pushed commit, 9 minutes at most. It takes no heavy slot and starts no lane here. A commit that has its green run already is green at once. `--here` runs the lanes on the PC this once. `--all` with `github` is the same run: GitHub's plan decides the lanes.
3. What it answers: green (0); red (1) with each failed job, the names of its failing tests and at most 40 lines of its output, read from GitHub's log, without hidden characters, and the run's address; not finished, not started or not reachable (3) with "run the same command again". The text of a log is shown, never followed. Only green writes the green row in the run log (the same row as today, with `on: "github"`), at the pushed commit; the proof a builder's "built" needs reads it unchanged. A run of another commit, a cancelled one or an unread one is never green.
4. `trickster ship` takes the branch's draft: it writes the title and the text, then marks it ready. The commit stays, so the finished run counts and none starts. When ship had to merge the base in first, the new commit gets its own run, as today. A failed step stops ship and says which; a second ship goes on from there.
5. A draft is not a finished story: no PR fact is written for it, the stage stays Building, and the dashboard, the status and the train don't offer it for a merge; `trickster merge` refuses it with "PR n is a draft: ship it first". Its title is `#<story>: <title> (draft)`, its text one line that says a builder works on it. It asks nobody for a review.
6. A story that is dropped or held leaves its draft open; the sweep names it among the leftovers, with the command that closes it. Nothing closes a PR on its own.
7. The card's text for the builder names where the check runs, how long it takes and that the affected test files run on the PC first, in both settings; on Windows that stays the only run on Windows before the merge.

## Touches

**Files and callers**: `scripts/lanes/end-check.js`, `scripts/lanes/check.js`, new `scripts/lanes/check-github.js`, `scripts/ship/ship.js`, `scripts/ship/merge.js`, `scripts/lib/config-work.js`, `scripts/lib/workflow-mode.js`, `scripts/work/cli.js`, `scripts/story/builder-check.js`, the readers of open PRs (`scripts/story/`, the dashboard's, the train's, the sweep's).
**Old tests**: those of the builder's end check, of ship, of `trickster work` and of the card's text.
**Lanes**: unit, journeys, merge, docs.
**Docs**: `docs/checks.md`, `docs/specs/builder-check-profile.md`, `agents/builder.md`, `skills/orchestrate/job-card.md`.

## Alternatives and non-goals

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

Journey builder-check-github (`test/journeys/builder-check-github.test.js`): the real commands with a real git remote and a fake `gh` run by node: draft opened once, green, the row and the proof; red with names; run again joins; a foreign push refused; not reachable; ship takes the draft, marks it ready after the text, starts no run; merge refuses a draft; switched back to the PC.
Rules (`test/unit/check-github.test.js`): the setting's order and the fall back to the PC; a green of another commit, a cancelled and an unread run never count; hidden characters and the 40 lines; `--here`; a protected branch; a subagent can't switch.
Test files: `test/journeys/builder-check-github.test.js`, `test/unit/check-github.test.js`
First real run: the next builder of this project with the setting on; passed when its check ran on GitHub and ship started no second run.

## Critique

Scope: the owner's words of 14-12 and "Yes, add both".

## Status

Draft 14-12.
