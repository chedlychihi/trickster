<!-- template: spec v3 -->
# Fix spec: the not-required Windows run gives a result (#699)

Goal: the Windows run of `trickster-ci` (not required) is cut by the job time limit before it can finish (it needs
35-60 min on a broad change), so its result is never known. Owner 06-12: "its optional but we need to track its
result". Owner 07-12: smallest version, limits next to the profile's systems.

## Spec values

1. **Limits**: each check profile's `ci` may hold `minutes: { linux, windows }`, each an integer 5-120. A system
   with no value takes `prGate.ciJobMinutes` when the project sets it, else linux 30, windows 60. The built-in
   default of `ciJobMinutes` (`config-ci.js`) is removed so the Windows default can apply. An unknown system or a
   bad number is refused, naming the key.
2. **Workflow**: the generated job's `timeout-minutes` is per system, from the base's default profile
   (`${{ matrix.os == 'windows-latest' && <w> || <l> }}`). `setup` and `update --workflow` write it.
3. **Judging the file**: as `ci-job-minutes.md` value 4, with both numbers. A one-number base file is accepted
   until rewritten when its number is the base's `ciJobMinutes` (30 when unset) or the older 15.
4. This repo's workflow file is regenerated in a follow-up PR, after this one is installed.
5. **Result**: `ship` and `merge <pr>` print, for each not-required `trickster-ci` run of the PR's head:
   `green`, `red`, `cut` (cancelled at the time limit; any other or unreadable cancel: `cut (reason unknown)`) or
   `missing` (no finished run for the head).
6. **Last finished**: with a `missing`, one more line gives that system's last finished result of the workflow (one
   `gh run list`), with its commit and link. Unreadable: `not read (<why>)`.
7. Never blocks and never waits: no gate reads it.

Not in this story: story notes, the lanes that finished, train, dev release, dashboard.

## Touches

`scripts/install/ci-workflow.js`, `ci-file.js`, `scripts/ship/ci-workflow.js`, `scripts/lib/config-ci.js`,
`scripts/ship/pr-checks.js`, a small `scripts/ship/ci-result.js`, `docs/checks.md`, `docs/specs/ci-job-minutes.md`.

## Alternatives and non-goals

- One higher number for both systems: no new key, but a hung Ubuntu job then burns twice as long.
- Fewer lanes on Windows: hides lanes.

## Design probe

Uncovered: a run still going at merge time reads `missing`, with the last finished result beside it.
General form: any not-required run of the generated workflow, whatever the system.
Wins: the Windows result is seen at every ship and merge.
Cost: one or two more `gh` calls; Windows jobs may run up to 60 minutes.
Changeability: both limits are settings.

## Rollout

Optional keys, no migration. A project that never set `ciJobMinutes` gets Windows 60 at its next
`update --workflow`.

## Contract

`green` means the whole check of that system passed on that head; `cut` and `missing` say nothing about the code.

Threat model: a sloppy agent. Bug classes: a cut or missing run printed as green; a result of another head printed
as this head's; the new lines turning into a gate.

## Test plan

With the fake `gh`: config accepts and refuses the limits; the generated file carries both numbers for defaults, a
set `ciJobMinutes` and a profile value; the merge gate accepts the one-number base files and refuses a wrong
number; green, red, cut, cancelled for another reason, missing and unreadable each print their line and the merge
goes on; a missing run also prints the last finished one.

## Status

Owner Q&A and spec review 07-12. Tests first: written (the branch's "Tests first: #699" commit). Built; value 4 is a follow-up PR.
