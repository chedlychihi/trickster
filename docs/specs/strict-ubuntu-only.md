<!-- template: spec v3 -->
# Strict profile requires only the Ubuntu run (#859)

Goal: strict PRs and release 0.1.4 stop waiting for a Windows run that never finishes. Windows CI hits the 60 minute job
limit on every run since 07-12 (main runs cancelled, PR 374's Windows job cancelled), and the strict profile requires it.
Owner decision 09-12, temporary until parallel CI jobs (#705) give a Windows run under 30 minutes.

## Spec values

1. `prGate.profiles.strict.ci.required` in this repo's `trickster.config.json` is `["linux"]`; `runs` stays
   `["linux", "windows"]`.
2. A Windows run that is not required never waits and never blocks, red or cancelled: the gate prints it as
   "(not required)" (docs/checks.md; spec required-ci-run A4). Until #705 a red Windows run blocks nothing. The owner
   accepted this on 09-12 after the security review corrected the first wording.
3. The code default of the strict profile is unchanged (`linux`, `windows`): this is this repo's own config, not the product.
4. Restore `windows` in `required` when #705 is merged and a Windows run finishes under 30 minutes.

## Touches

`trickster.config.json` (one key), `docs/specs/strict-ubuntu-only.md`,
`docs/changes/859-strict-ubuntu-only.md`.

## Alternatives and non-goals

Rerun Windows once: refused, it hit the limit on every run for 3 days. Build #705 first: queued next, it needs its own
review rounds. Non-goal: any change of the product default, the config format, or the rule for a non-required run.

## Design probe

Uncovered: a strict PR that breaks only Windows merges on Ubuntu; its red run is only printed.
General form: a required run that cannot finish is a gate that cannot pass; narrow it by config, restore it by config.
Wins: strict PRs (hooks, config, gates) merge after the Ubuntu run, about 18 minutes.
Cost: the Windows wait is no longer a pre-merge proof for strict PRs until #705.
Changeability: one config key, restored in one line.

## Rollout

No migration, no format change. The key already exists and is valid with a stored value (check-profiles tests).

## Contract

Threat model: a sloppy agent. Bug class: a strict PR merging with a Windows lane it never ran. Mitigation: the Windows run
no longer starts on a PR (#865: it runs on main and nightly) and its result is printed there; a red one blocks nothing; the owner accepted this (09-12).
Restoring `windows` in `required` would make every merge wait for a run that never appears on a PR (#865).

## Test plan

- The PR edits the config, so its own merge uses the base's gate. The proof is the next strict PR (PR 374) merging on
  its Ubuntu run alone.
- Existing check-profiles tests still pass (they pin the code default, not this config).

## Status

Built: the key and the note. Temporary: restore `windows` after #705.
