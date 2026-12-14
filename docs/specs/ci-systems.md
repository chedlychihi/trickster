<!-- template: spec v4 -->
# Linux and Windows on or off for each check on GitHub (story #957)

Goal: the owner, 14-12: "for each check it should be easy to on off linux or windows for ci", and "Yes, add both". Today the workflow file fixes it: a PR runs on Linux only, main and the nightly run on both, and changing that is a PR on the workflow.
Who: every project on the GitHub route (`prGate.ci` `github`).

## Use cases

- An owner wants Windows on for PRs during a Windows job, and off again after it → Spec value 2
- An owner wants to see which system runs when → Spec value 3
- A project wants its own lasting choice → Spec value 1
- An owner wants a PR never to merge because a needed system was switched off → Spec value 4
- A builder's draft runs fewer systems than the finished PR → Spec value 5

## User journeys

First and daily:
- 1. the owner runs `trickster profile --ci pr=linux,windows` 2. the next push of any PR runs both 3. `trickster profile` shows it → test: ci-systems
- 1. `trickster profile --ci default` 2. the next run follows the config again → test: ci-systems
Failure and recovery:
- 1. the owner switches off a system a merge needs 2. the command says that PRs keep it, and why → test: ci-systems
- 1. GitHub refuses the change (no rights, no network) 2. the command says so, nothing changed → test: ci-systems
- 1. the stored value is broken 2. the run follows the config and says so in its plan → test: ci-systems
Another person or machine:
- 1. a teammate's clone shows the same choice, since GitHub holds it → test: ci-systems
Leaving and off:
- 1. `nightly=none` 2. the nightly run plans nothing and ends → test: ci-systems

## Spec values

1. Four checks: `build` (a draft PR, #956), `pr` (an open PR), `main` (a push to the base branch) and `nightly`. A run by hand counts as `main`. The config says which systems each runs on: `prGate.ciSystems: { build, pr, main, nightly }`, each a list of `linux` and `windows`. Defaults, the same as today: `build` and `pr` `["linux"]`, `main` and `nightly` both. Only `nightly` may be empty; an unknown name or an empty other list is a config error.
2. One command changes it without a PR: `trickster profile --ci <check>=<linux|windows|linux,windows|none> …` (several at once), `trickster profile --ci default` takes the change away. GitHub holds it for everybody in the repository variable `TRICKSTER_CI_SYSTEMS`, with only the checks that were changed; the rest comes from the config. It asks with the Allow prompt of the other switches, a subagent only prints it, and Away holds it. It reads the variable back and prints the table of value 3. GitHub refuses or can't be reached: exit 1 with the reason, nothing changed. It counts from the next run; a running one goes on.
3. `trickster profile` prints one line per check: its systems and where they come from (default, config, GitHub), and the words "needed by a merge" at a system value 4 keeps. GitHub not read: the config's line with "GitHub's own setting not read". Ship, merge and the dashboard name a system that didn't run "off for this check", never red, pending or missing.
4. A PR always runs every system a merge can wait for: those named in the base's `prGate.requiredChecks` and in any profile's `ci.required`. Switching one off for `pr` is refused by the command, and a stored value that does it anyway is corrected by the run's plan. So no check a merge needs is ever skipped. `build` may leave one out.
5. A draft runs `build`. When ship makes it a normal PR and `pr` has a system that the draft's finished run at that commit lacks, ship starts exactly one full run after the PR is ready: it sets the label `trickster-full-check` (taken off first when it is there), which the workflow's triggers already know, and says so. Else no run starts, as #956 says. A run never holds only a part of the `pr` list for a PR that is not a draft.
6. The workflow: the plan job works out the systems (`trickster check --plan` prints `systems` beside `lanes`) from the event, the PR's draft state, the variable and the config of the BASE commit, so a PR can't choose its own systems. Each system's lanes run only when it is in the list; its result job runs then, and also whenever the plan did not succeed, and is red in that case: fail closed. The plan's log has one line with the systems and their source. A broken variable, or one a fork's PR can't read: the config counts and the line says so.
7. `ci.runs` in the check profiles goes: it said "linux, windows" for a PR that ran Linux only. A migration takes it out of a stored config, nothing else changes. A profile line shows the systems of `pr`. The rule "proof ci needs a system" reads `ciSystems.pr`.
8. A green run of main is one where every system it ran is green; the count of merges without a green main run (#866) reads that.
9. A project whose workflow file is the text from before this story keeps working: that text stays among the accepted ones, and `trickster profile --ci` says "the workflow on main is older: it runs what it did before; take the new file in with `trickster setup`" and changes nothing.

## Touches

**Files and callers**: `scripts/install/trickster-ci-parallel.template.yml`, `scripts/install/ci-workflow.js` (the old text kept as a template), `.github/workflows/trickster-ci.yml`, new `scripts/lib/ci-systems.js` (the one reader: config, variable, needed systems), `scripts/lib/config.js`, `scripts/lib/config-profiles.js`, `scripts/lib/config-ci.js`, `scripts/lib/migrations.js`, `scripts/profile/cli.js`, the plan of `scripts/lanes/check.js`, `scripts/ship/profile-gate.js`, `scripts/ship/ci-result.js`, `scripts/ship/ship.js`, `scripts/dashboard/prs.js`, the shell guard's list of switches, `trickster.config.json`.
**Old tests**: those of the workflow text, the profiles' table, the CI result lines.
**Lanes**: unit, lib, install, ship, merge, docs.
**Docs**: `docs/checks.md`, `docs/configuration.md`.

## Alternatives and non-goals

- Only a config key: each change is a PR of its own, so not "easy"; it stays as the lasting choice.
- A setting in the clone: another person's push would run something else; the check belongs to the repository.
- Writing the variable on GitHub's page by hand: possible, the command only writes it correctly.
- A trigger `ready_for_review`: it starts a second full run for each draft, also when nothing is missing.
- macOS, other versions of Node, own runners (#674): not now; a new system is one more name in one list.

## Design probe

Relies on it: a workflow can read a repository variable, and the label trigger starts a run whose event says whether the PR is a draft.
Uncovered: a token without the right to write variables; the command names the right it lacks.
General form: which machine runs which check is data the plan reads, never a fixed line of the workflow.
Wins: one command, the same for everybody, and the workflow file changes one last time for this.
Cost: one variable on GitHub that a person could forget: `trickster profile` and the plan's line always name it.
Changeability: one reader; another system is a name, a job pair in the template and its limit.

## Rollout

Defaults equal today's behaviour. The workflow file of this repository changes in the same PR (the owner's yes of 14-12). Back: `--ci default`, or the older file.

## Contract

Config: `prGate.ciSystems` optional; `prGate.profiles.<name>.ci.runs` removed by a migration with its test. GitHub: the variable `TRICKSTER_CI_SYSTEMS`, the label `trickster-full-check`. `trickster check --plan`: one more line, `systems=`.

## Test plan

Threat model: a PR that switches off the check that would stop it; a broken or foreign value in the variable; a needed check skipped and taken for green.
Journey ci-systems (`test/journeys/ci-systems.test.js`): the real commands with a fake `gh` run by node: switch on, shown, back to default; a needed system refused; no rights, no network; an old workflow file; the plan's output for a draft, a PR, main, the nightly, a run by hand; `none` at night; a PR whose own config names other systems; ship with a draft that lacks a system (one label after ready) and one that lacks none (no label).
Rules (`test/unit/ci-systems.test.js`): the order variable, config, default per check; broken values; the needed systems from `requiredChecks` and every profile; the workflow text (each system's condition, result jobs fail closed, the old text accepted); the migration; "off for this check" in ship, merge and dashboard; a green main run with one system; a subagent and Away can't switch.
Test files: `test/journeys/ci-systems.test.js`, `test/unit/ci-systems.test.js`
First real run: this repository, `build=linux,windows` on one draft; passed when both ran and main's own run stayed as it was.

## Critique

Scope: the owner's words of 14-12.
Critic: open

## Status

Draft 14-12.
