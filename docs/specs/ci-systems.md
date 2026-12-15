<!-- template: spec v4 -->
# Linux and Windows on or off for each check on GitHub (story #957)

Goal: the owner, 14-12: "for each check it should be easy to on off linux or windows for ci", and "Yes, add both". Today the workflow file fixes it: a PR runs on Linux only, main and the nightly run on both, and changing that is a PR on the workflow.
Who: every project on the GitHub route (`prGate.ci` `github`).

Targets: none (no screen change in this job; the dashboard part of value 7 comes with the Checks page, #942).

## Use cases

- An owner wants Windows on for PRs during a Windows job, and off again after it → Spec value 2
- An owner wants to see which system runs when → Spec value 3
- A project wants its own lasting choice → Spec value 1
- An owner wants to choose what a merge waits for, without a PR → Spec value 4
- A builder's draft runs fewer systems than the finished PR → Spec value 5

## User journeys

First and daily:
- 1. the owner runs `trickster profile --ci pr=linux,windows` 2. the next push of any PR runs both 3. `trickster profile` shows it → test: ci-systems
- 1. `trickster profile --ci default` 2. the next run follows the config again → test: ci-systems
Failure and recovery:
- 1. the owner switches Linux off for PRs and Windows on 2. the next merge waits for Windows, and the command said so → test: ci-systems
- 1. the owner asks for no system at all 2. the command refuses, nothing changed → test: ci-systems
- 1. GitHub refuses the change (no rights, no network) 2. the command says so, nothing changed → test: ci-systems
- 1. the stored value is broken 2. the run follows the config and says so in its plan → test: ci-systems
Another person or machine:
- 1. a teammate's clone shows the same choice, since GitHub holds it → test: ci-systems
Leaving and off:
- 1. `trickster profile --ci default` with nothing changed 2. the command says so and writes nothing → test: ci-systems

## Spec values

1. No setting here needs a PR (the owner, 14-12: "no PR to change a setting"). Four checks: `build` (a draft PR, #956), `pr` (an open PR), `main` (a push to the base branch) and `nightly`. A run by hand counts as `main`. The config says which systems each runs on: `prGate.ciSystems: { build, pr, main, nightly }`, each a list of `linux` and `windows` with at least one; `merge`, a fifth list, says what a merge waits for (value 4). Defaults, the same as today: `build` and `pr` `["linux"]`, `main` and `nightly` both, `merge` the systems `prGate.requiredChecks` names. An unknown name or an empty list is a config error.
2. One command changes it without a PR: `trickster profile --ci <build|pr|main|nightly|merge>=<linux|windows|linux,windows> …` (several at once), `trickster profile --ci default` takes the change away. GitHub holds it for everybody in the repository variable `TRICKSTER_CI_SYSTEMS` (JSON), with only the checks that were changed; the rest comes from the config. It asks with the Allow prompt of the other switches, a subagent only prints it, and Away holds it. It reads the variable right before it writes, reads it back and prints the table of value 3; of two people at the same moment the last one wins, and each sees the result. GitHub refuses or can't be reached: exit 1 with the reason, nothing changed. It counts from the next run; a running one goes on.
3. `trickster profile` prints one line per check: its systems and where they come from (default, config, GitHub), and one line with what a merge waits for. GitHub not read: the config's line with "GitHub's own setting not read". The line of the check profile names the systems of `pr` instead of `ci.runs`; `ci.runs` itself stays as it is (an empty one still means "no GitHub run in this profile").
4. Every system can be switched off, in every check; one always stays on. A merge waits for the systems of `merge` that `pr` runs. `pr` runs none of them: it waits for every system `pr` runs. So a merge always has at least one real green run, and a switch never leaves it waiting for a run that can't come; the command prints what merges wait for from now on. Other names in `prGate.requiredChecks` (a project's own checks) and `strict.ci.required` count as today, a system `pr` doesn't run aside. `trickster merge` reads the variable itself, at the start and once more at the last read. Not readable or broken: merge stops with the reason and merges nothing, since the config may ask for less than the owner chose; a variable that does not exist is readable, and the config counts. A needed system whose job was skipped or never ran at that commit (the setting changed since, or a draft was made ready on GitHub's page) is not green: merge starts one full run as in value 5 and waits for it: a new run at this commit must show within 2 minutes, else it stops with the reason; it waits for the newest run only, one cut by the label's own second event doesn't count. Never read from a PR; only the owner's Allow prompt changes it: the shell guard treats writing this variable straight with `gh` (`gh variable set|delete`, `gh api` on `actions/variables`) like the command, so a subagent can't.
5. A draft runs `build`. When ship makes it a normal PR and `pr` has a system that `build` lacks, ship sets the label `trickster-full-check` after the PR is ready; the workflow's `labeled` trigger starts one full run, and ship says so. The label is there already: ship takes it off and sets it again, and the run that the first step starts is cut by the second. `pr` has nothing more than `build`: no label, no run (#956).
6. The workflow: the plan job gets the variable (`vars.TRICKSTER_CI_SYSTEMS`) and the PR's draft state as environment values, as it gets the serial label today, and `trickster check --plan` prints `systems` beside `lanes`, from the event, these two and the config of the BASE commit: a PR can't choose its own systems. Each system's lanes run only when it is in the list. Its result job runs then, and also whenever the plan did not succeed, and is red in that case: fail closed. The plan's log has one line with the systems and their source. A variable that is missing, empty or broken: the config counts and the line says so.
7. Ship, merge, the status and the dashboard read one source: the result job of a system is `skipping` at that commit. Then they say "off for this check", never red, pending, missing or "runs on main and nightly" by heart. The last finished run of a system stays its last real one, with its commit and age.
8. A project whose workflow file is the text from before this story keeps working: that text stays among the accepted ones, and `trickster profile --ci` says "the workflow on main is older: it runs what it did before; take the new file in with `trickster setup`" and changes nothing.

## Touches

**Files and callers**: `scripts/ship/ci-merge.js`, `scripts/ship/proof.js` and `scripts/ship/merge.js` (the list a merge waits for), `scripts/install/trickster-ci-parallel.template.yml`, `scripts/install/ci-workflow.js` (the old text kept as a template), `.github/workflows/trickster-ci.yml`, new `scripts/lib/ci-systems.js` (the one reader: config, variable, what a merge waits for), `scripts/lib/config.js`, `scripts/lib/config-ci.js` (strict adds only what `pr` runs), `scripts/lib/config-profiles.js` (the line), `scripts/profile/cli.js`, `scripts/lanes/plan-line.js`, `scripts/ship/profile-gate.js`, `scripts/ship/ci-result.js`, `scripts/ship/ship.js`, the shell guard's list of switches.
**Old tests**: those of the workflow text, the profiles' table, the CI result lines.
**Lanes**: unit, lib, install, ship, merge, docs.
**Docs**: `docs/checks.md`, `docs/configuration.md`.

## Alternatives and non-goals

- Only a config key: each change is a PR of its own, so not "easy"; it stays as the lasting choice.
- A setting in the clone: another person's push would run something else; the check belongs to the repository.
- Writing the variable on GitHub's page by hand: possible, the command only writes it correctly.
- A trigger `ready_for_review`: it starts a second full run for each draft, also when nothing is missing.
- A whole check off (`none`): the nightly run is switched off on GitHub's page; a plan without lanes would be red every night.
- Taking `ci.runs` out of the profiles: its empty list has a meaning of its own (`profile-proof.md`), and a migration for a word is not worth it.
- macOS, other versions of Node, own runners (#674): not now; a new system is one more name in one list.

## Design probe

Relies on it, not proven here, so each has its real run: a workflow can read a repository variable on every event, and the label trigger starts a run whose event says that the PR is no draft any more.
Uncovered: a token without the right to write variables (the command names the right it lacks); whether a fork's PR sees the variable (if not, the config counts).
General form: which machine runs which check is data the plan reads, never a fixed line of the workflow.
Wins: one command, the same for everybody, and the workflow file changes one last time for this.
Cost: one variable on GitHub that a person could forget: `trickster profile` and the plan's line always name it.
Changeability: one reader; another system is a name, a job pair in the template and its limit.

## Rollout

Defaults equal today's behaviour. The workflow file of this repository changes in a follow-up PR (`trickster update --workflow`, the owner's yes of 14-12), once the pinned version knows the new text. Back: `--ci default`, or the older file.

## Contract

Config: `prGate.ciSystems`, optional, no migration. GitHub: the variable `TRICKSTER_CI_SYSTEMS`, the label `trickster-full-check`. `trickster check --plan`: one more line, `systems=`.

## Test plan

Threat model: a PR that switches off the check that would stop it; a broken or foreign value in the variable; a check a merge waits for skipped and taken for green; a subagent that loosens the gate.
Journey ci-systems (`test/journeys/ci-systems.test.js`): the real commands with a fake `gh` run by node: switch on, shown, back to default; Linux off and Windows on, then a merge that waits for Windows only; no system at all refused; a merge after the setting changed (one full run, then merged); the label refused, or no new run in 2 minutes; the variable not readable at the merge; no rights, no network; an old workflow file; ship with a draft whose `pr` has more (one label, after ready) and one with the same (no label).
Rules (`test/unit/ci-systems.test.js`): the plan's output for the event of a draft, a ready PR, the label, a push, the nightly, a run by hand; a PR whose own config names other systems; variable, config, default per check; missing, empty and broken values; what a merge waits for (each mix of `merge` and `pr`, never empty); a project's own required names; strict's extra system; the workflow text (each system's condition, result jobs fail closed, the old text accepted); "off for this check" in ship, merge and dashboard; a subagent and Away can't switch, nor write the variable with `gh`.
Test files: `test/journeys/ci-systems.test.js`, `test/unit/ci-systems.test.js`
First real run, on this repository: a draft with `build=linux,windows` (both run); the same PR after ship with `pr=linux,windows` and `build=linux` (one full run through the label); `--ci default`, and the next push to main runs as before.

## Critique

Scope: the owner's words of 14-12; the first version kept a needed system always on, the owner refused that limit.
Critic: spec-reviewer 14-12 at 5e5042c95, 6 findings
- strict's default and the meanings of `ci.runs` → Spec value 3
- a needed system left out by a draft → Spec value 4
- an empty nightly is red → Spec value 1
- how the plan gets its inputs, two people at once → Spec value 6
- which source says "off" → Spec value 7
- only real runs prove GitHub's part → Test plan
Second read 14-12 at 7d4c5e222, 3 findings: an unread variable loosens the merge, a subagent writes it with `gh`, a run that never starts → Spec value 4
Owner: agreed 14-12, values 4c51149a, main b0c441d00

## Status

Draft 14-12.
