<!-- template: spec v4 -->
# Shipping and merging get simpler (#1483, #1232)

Feature: Shipping and merging get simpler
Goal: One way to merge, with no train and no unused choices to set or understand.
Concepts: problem feature removal; design one general rule; implementation safety gate, config repair; code `behindOk`, `dropOld`, `REPAIRS`
Area: `docs/features/ship-and-merge.md`
Decided: the user, 28-12 (story log #927). Predecessors: PR 761 (that page); #1438 (`fix/a-1438-dead-zones`: `dropOld`, `REPAIR_GONE`); #1484 (changes `mergePr` in `merge.js`, `tagMerge` in `dev-release.js`).

## Use cases
- A PR is approved and green, main moved on → Spec value 2
- A teammate's PR is behind → Spec value 2
- A project still holds a removed key → Spec value 4
- An old merged branch is deleted on GitHub → Spec value 3

## User journeys
First and daily: 1. a PR turns green 2. `trickster merge` takes it as it is, or merges main in and waits → test: behind-ok-merge
Failure and recovery: 1. a conflict or a base that moved 2. refused with the files or "run merge again" 3. the same command again → test: behind-ok-merge
Another person or machine: another clone's PR is never pushed to (#1232) → test: behind-ok-merge
Leaving and off: old settings load without the removed keys → test: ship-simpler-config

## Spec values

1. The merge train goes on both routes, with its settings, files, tests and texts.
2. Behind main, one rule: a PR merges as it is when the merge is clean and shares no file with what came in; else trickster takes main in by itself, waits for the checks, merges. `behindOk`, `merge.sync*` and `story catch-up` go; #1232 belongs here.
3. Story branches go with setting and guard (a big story keeps one ordinary branch with one draft PR). A branch on GitHub is deleted only when main holds all its commits, else refused.
4. The per-mode proof choice goes; `prGate.ci` stays the one setting; the local route stays.
5. `work.awayMerge` goes.

### Behaviour after

| Case | What happens |
|---|---|
| PR behind, merge clean, no shared file | merges as it is (ship and the end check keep the head too) |
| GitHub says `BEHIND` (`mergeStateStatus`: it demands an up-to-date branch) | counts as "behind otherwise", shared file or not |
| PR behind otherwise, its branch is a story's of this clone | trickster merges the base in, pushes, waits for the checks, merges |
| PR behind otherwise, any other branch (#1232) | refused, nothing pushed: "the branch's owner merges the base in" |
| Conflict | refused, nothing pushed, files named (as today) |
| Base moved during the wait and now overlaps | refused: "run merge again" |
| `prGate.ci: "local"` | unchanged: the gate already runs on a temp merge with the base (`merge-gate.js`); nothing pushed |

- "A story's branch": the story's `link.pr` or `link.branch` is the PR's. A title alone never counts.
- Dev channel (`dev-release.js` `devHead`): the story test guards only a merge-in `acceptBehind` did not accept (main's `Version` bump alone never refuses a behind teammate PR). The fork and protected-branch checks stay; a behind fork PR is refused as today.
- "No shared file" stays `behindOk()` as it is: a risky file, `.github/**` or the config changed on the base, and 3 behind merges with no green base run, also count as overlap.
- Branch delete on GitHub: part of this story (about 8 lines in `scripts/git-guard.js`). Any branch, `story/` or not: the guard force-fetches the base and live branches with a time limit. A failed fetch, an unknown tip or a tip neither holds is refused. Protected branches stay refused.

## Touches

### What goes (files under scripts, paths from there)

| Part | Files | Tests | Keys | Texts |
|---|---|---|---|---|
| Merge train | delete `ship/train*.js` (5); drop train branches in `ship/merge.js`, `merge-gate.js` (`reuseFrom`), `merge-lock.js` (`relabel`), `opens-green.js` (`forTrain`), `auto-merge.js`, `away-merge.js` (`kind`), `dashboard/run-rows.js`, `story-view.js`, `check-days.js`, `lib/asks.js` | delete `merge/github-merge-train*`, `merge/merge-train*` (not the lock cases), `merge/red-evidence-train`, `merge/train-skips-green-lanes`, `merge/ship-merge-test-only-train`, `unit/review-approval-head-trains`, `helpers/github-train.js` (after the move below), `fake-gh-train.js` and its hooks in `fake-gh.js` | `merge.trainMax`, `trainWaitMinutes`, `trainRebuilds`; value `train` of `prGate.profiles.<name>.proof` and `work.awayMerge` | `lib/usage.js`, `hooks/git-flags.js` message, `story/workflow-map-*.js`, `workflow-lines.js`, `skills/orchestrate/batch.md`, `team-playbook.md`, `README.md` |
| Away choice | `away-merge.js` mode lines, `lib/config-work.js`, `lib/settings.js` | cases in `merge/away-merge` | `work.awayMerge` | `skills/orchestrate/modes.md`, `batch.md`, workflow map |
| Behind choice | `ship/behind-ok.js` (`enabled`), its callers `ship.js`, `ci-merge.js`, `bring-in.js`, `lanes/check-github.js`; row in `lib/switches.js` | off/switch cases in `unit/behind-ok`, `ship/behind-ok-merge` | `merge.behindOk`, switch `behindOk` | `team-playbook.md`, `notice.md` |
| Catch-up | delete `ship/base-sync.js`, `lib/config-merge.js`; `lib/config.js`, `story/cli.js`, `cli-more.js`; `rechecked` in `story/stale-specs.js` (its only caller was `base-sync.js`) | delete `story/catch-up*`, `unit/parallel-builds-config` sync cases | `merge.syncMax`, `syncScope`, `syncTimeoutSeconds` (block `merge` is then gone) | `skills/orchestrate/SKILL.md`, `notice.md`, `team-playbook.md` |
| Proof choice | parts of `ship/proof.js` (`MODES`, `refuseByHand`, `reader`, `byProfile`, `mark`, `recorded`); `lib/profile.js`, `profile/cli.js`, `config-profiles.js`, `story/watcher.js` | `unit/profile-proof*`, `unit/one-proof-ci`, `merge/one-proof*`, `merge/profile-proof*`, `install/profile-proof-workflow`: drop proof cases, keep parallel and gate cases | `prGate.profiles.<name>.proof`; flag `profile --proof` | `lib/usage.js`, `docs/features/switches.md`, workflow map |
| Story branches | delete `ship/story-branch.js`, `story/branch-setting.js`; `story/extras.js`, `stories.js`, `typed-set.js`, `store.js`, `sync.js`, `watcher.js`, `cli.js`, `cli-cards.js`; `ship.js` refusal; `git-guard.js`; `hooks/story-refs.js` (`storyPush`); `lib/branches.js` (`isStoryBranch`); `lib/settings-deny.js` (the two rules that refuse a push to a story branch, Bash and PowerShell) | delete `story/story-branches*`, `ship/story-branch-gates` | flag `--story-branch` | `git-flags.js` message |

Test files (named: a whole folder claims other stories' tests):

- `test/dashboard/board-cards.test.js` `test/dashboard/board-columns.test.js` `test/dashboard/board-one-record.test.js` `test/dashboard/dashboard-needs*`
- `test/helpers/fake-gh*` `test/helpers/fixture-budget.js` `test/helpers/github-*` `test/helpers/merge-train.js` `test/helpers/own-cleanup.js` `test/helpers/one-check*` `test/helpers/parallel-builds*`
- `test/install/profile-proof-workflow*` `test/install/setup-install*`
- `test/lib/attended-away-rules*` `test/lib/git-guard-delete*` `test/lib/load-safe*` `test/lib/red-evidence-security*` `test/lib/session-settings*`
- `test/merge/auto-look-switch*` `test/merge/away-merge*` `test/merge/ci-route-*` `test/merge/dev-ordinary*` `test/merge/first-review*` `test/merge/gaps-run-22-12-unattended*` `test/merge/gates-read-profile*` `test/merge/github-merge-train*` `test/merge/low-gate*` `test/merge/merge-caller*` `test/merge/merge-lock*` `test/merge/merge-pipeline*` `test/merge/merge-train*` `test/merge/merge-waits*` `test/merge/night-run*` `test/merge/no-lanes*` `test/merge/one-proof*` `test/merge/profile-proof*` `test/merge/red-evidence-train*` `test/merge/required-ci-run-merge*` `test/merge/review-release-merge*` `test/merge/settings-*` `test/merge/ship-merge-test-only-train*` `test/merge/train-skips-green-lanes*` `test/merge/version-only-checks-2*` `test/merge/risk-follows*`
- `test/ship/approval-carry-merge*` `test/ship/behind-ok-merge*` `test/ship/own-cleanup-github*` `test/ship/retro-intake-signals*` `test/ship/review-once*` `test/ship/risky-approval*` `test/ship/short-path*` `test/ship/story-branch-gates*` `test/ship/base-sync*` `test/ship/cause-records-writers*` `test/ship/one-check*`
- `test/story/catch-up*` `test/story/story-branches*` `test/story/took-line*` `test/story/workflow-map*` `test/story/checked-waits-2*` `test/story/gaps-run-22-12-loops*` `test/story/overlap-draft*`
- `test/unit/ask-gate*` `test/unit/behind-ok*` `test/unit/check-github*` `test/unit/isolation-verdict-gate*` `test/unit/lane-guard*` `test/unit/local-gate-switch-registry*` `test/unit/one-proof-ci*` `test/unit/parallel-builds-config*` `test/unit/profile-proof*` `test/unit/retro-intake-sizes*` `test/unit/review-approval-head-trains*` `test/unit/ship-simpler-config*` `test/unit/switch*` `test/unit/work-profiles*` `test/unit/workflow-map*` `test/unit/card-readers*` `test/unit/check-profiles*` `test/unit/profile-command*`

Before the train delete: the plain GitHub fixture in `helpers/github-train.js` (`gtrain`, `GITHUB`) moves to `helpers/github-project.js`. It is used by `helpers/own-cleanup.js` (required at load; `ghTrain` case in `ship/own-cleanup-github`), `merge/dev-ordinary`, `merge/auto-look-switch`, `merge/night-run`, `merge/gates-read-profile-ci`, `merge/away-merge`, `ship/review-once`.

Each step also takes its lines off the page's "Agreed to go" list, updates the page's tables, and adds a `docs/changes/1483-ship-simpler.md` fragment.

### Build order

One branch and one merge for the story. Each step leaves the suite green and can ship as its own PR; 4 comes after 3, 2 and 5 after 1.

| Step | Content | Cut further? |
|---|---|---|
| 1 | Merge train, with the `dropOld`/`REPAIRS` function (first keys) | the dead exports below |
| 2 | `work.awayMerge` | nothing |
| 3 | One behind rule, #1232, switch and `behindOk` | `enabled()` goes, `behindOk()` unchanged |
| 4 | Catch-up, `merge` block | nothing |
| 5 | Proof choice | `proof.js` keeps its name and what stays |
| 6 | Story branches, delete rule, then delete the 23 merged `story/` branches on GitHub | the guard is one rule for all branches |

## Alternatives and non-goals

Possible further cuts, not in this story unless chosen:

- The `behindOk` streak and `behind-marks.js`: a safety gate, needs the user's yes.
- `merge.js` refusal of `trickster-train/*` and `opens-green.js` `train()`: cut some releases later.
- Exports of `merge.js` and `dev-release.js` only the train read: dead after step 1, remove in step 1 where no test reads them.

## Design probe
Uncovered: a project that wants a train or its own proof choice → Not included (the user removed both on 28-12)
General form: one way to merge for every project, away or not; settings only for what a project really differs in.
Wins: about 20 files and four settings less to keep and understand.
Cost: a merge-in for a behind PR waits for one more GitHub run.
Changeability: the behind rule lives in `behind-ok.js`, the delete rule in `git-guard.js`.
Loop: a behind PR opens a merge-in; its green check and the merge close it, a refusal names what to do.

## Rollout

### Projects that still hold a removed key

| Where | Read time | `trickster update` |
|---|---|---|
| Config: keys above | `dropOld` (`lib/config-work.js`) also drops them; an emptied `merge` goes | one `REPAIRS` step (same function), notice per key, second run changes nothing |
| `.claude/settings.json`: the `story/` deny rules | they still block such a push | the same `REPAIRS` step removes them |
| Clone `settings.json`: `merge.*` | skipped, not a bad key | same step, `state` |
| `switches.json` `behindOk`, `profile.json` knob `proof` | ignored silently | left as it is |

- Notices say what changes: away merging follows `autoMerge` alone (also for `none` and `train`); a behind PR with no shared file now merges (also for `off`, the default).
- Exception to the CLAUDE.md "`REPAIRS` step" rule: no repair for `prGate.ci: "github"` with no `check (…)` name and every profile proof `local` or `train`. Only a project that set all proofs by hand has it; update refuses, names the key and stays on the old version.
- No `FORMAT` bump (as #1438). This repo's own `trickster.config.json` loses `merge` and `proof`: the user merges that PR.
- A leftover `train-github.json`, `trickster-train/*` branch or `proof-prs.json` is harmless and left.

### What can go wrong

| Risk | Guard |
|---|---|
| A behind merge breaks the base (now on for every project) | path overlap, forced files, streak, red main stop |
| A teammate's branch gets a commit | story-link test before any merge-in; the dev `Version` commit at merge time stays as today |
| A test fixture is lost with the train | `helpers/merge-train.js` stays (many non-train tests use it); move lock cases before deleting |
| Old config refused after the update | read-time drop, tested with every removed key at once |
| Clean-up cannot delete a merged branch (base not fetched) | the guard fetches (a failed fetch refuses); a refusal is kept and named, never forced |
| Squash-merged or closed-unmerged branch | delete refused here; the user deletes it on GitHub |

## Contract

Stays, and must not break:

| Safety gate | Lives in | After |
|---|---|---|
| `ci` route with empty `requiredChecks` is refused | `proof.js` `checks` | stays there |
| Local route: status and named checks, same head and base after the wait | `proof.js` `localChecks`, `finalLocal` | stays there |
| Local gate for config and workflow PRs | `proof.js` `prepare` | stays: `route.fallback` alone |
| `ci.parallel` label (not a gate) | `proof.js` `label`, `serialLabel` | stays there |
| Agents never write refs or merges through `gh api` | `hooks/story-refs.js` | stays, message without "story" |
| Agents' content writes through `gh api` | same, a `story/` special case | special case goes, so all are refused (stricter) |
| A `trickster-train/*` PR is never merged by hand | `merge.js` | stays: a leftover train PR was never reviewed as one PR |
| One merge at a time, queue | `merge-lock.js`, `merge-queue.js` | unchanged |
| Low or checklist line during the wait; red main | `mergePr`, `main-red.js` | unchanged (the train only repeated them) |

Also stays: `--part` with one draft PR, approval carry, the fact kind `story-branch` (old facts are read), old stories' `storyBranch` fields (ignored).

## Test plan

| Failing first | File |
|---|---|
| No `merge` key: a behind, disjoint PR merges as it is | `test/ship/behind-ok-merge*` |
| `mergeStateStatus` `BEHIND`, no shared file: the base is merged in | `test/ship/behind-ok-merge*` |
| Behind with a shared file: story branch merged in and merged; other branch refused, nothing pushed | `test/ship/behind-ok-merge*` |
| Config with every removed key loads; update drops them once | `test/unit/ship-simpler-config*` (new, in the `unit` lane) |
| Deleting a merged branch passes, an unmerged one and a failed fetch are refused, `story/x` alike | `test/lib/git-guard-delete*` (new, in the `lib` lane) |

## Status

Done: spec, with the critic's 8 findings. Next: tests first. Not tried: nothing run; the local route's behind case was read, not run.
