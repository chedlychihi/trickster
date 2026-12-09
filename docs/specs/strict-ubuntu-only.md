<!-- template: spec v3 -->
# Strict profile requires only the Ubuntu run (#859)

Goal: strict PRs and release 0.1.4 stop waiting for a Windows run that never finishes. Windows CI hits the 60 minute job
limit on every run since 07-12 (main runs cancelled, PR 374's Windows job cancelled), and the strict profile requires it.
Owner decision 09-12, temporary until parallel CI jobs (#705) give a Windows run under 30 minutes.

## Spec values

1. `prGate.profiles.strict.ci.required` in this repo's `trickster.config.json` is `["linux"]`; `runs` stays
   `["linux", "windows"]`.
2. A finished red Windows run still blocks (docs/checks.md, #673); only the wait for it ends.
3. The code default of the strict profile is unchanged (`linux`, `windows`): this is this repo's own config, not the product.
4. Restore `windows` in `required` when #705 is merged and a Windows run finishes under 30 minutes.

## Touches

`trickster.config.json` (one key), `docs/checks.md` (one note), `docs/specs/strict-ubuntu-only.md`,
`docs/changes/859-strict-ubuntu-only.md`.

## Alternatives and non-goals

Rerun Windows once: refused, it hit the limit on every run for 3 days. Build #705 first: queued next, it needs its own
review rounds. Non-goal: any change of the product default, the config format, or the red-run rule.

## Design probe

Uncovered: a strict PR that breaks only Windows merges on Ubuntu; its finished red Windows run then blocks later PRs.
General form: a required run that cannot finish is a gate that cannot pass; narrow it by config, restore it by config.
Wins: strict PRs (hooks, config, gates) merge after the Ubuntu run, about 18 minutes.
Cost: the Windows wait is no longer a pre-merge proof for strict PRs until #705.
Changeability: one config key, restored in one line.

## Rollout

No migration, no format change. The key already exists and is valid with a stored value (check-profiles tests).

## Contract

Threat model: a sloppy agent. Bug class: a strict PR merging with a Windows lane it never ran. Mitigation: the Windows run
still starts on every PR and a finished red one blocks; the owner chose this (09-12).

## Test plan

- The PR's own Ubuntu run is the proof: the merge gate reads strict `required` as `linux` and merges on it.
- Existing check-profiles tests still pass (they pin the code default, not this config).

## Status

Built: the key and the note. Temporary: restore `windows` after #705.
