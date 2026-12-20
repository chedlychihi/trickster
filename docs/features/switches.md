# Switches and heavy-job slots

A clone's owner switches, and how long jobs share this machine.

## Per-clone switches

`trickster switch` lists the owner's switches for this clone (`localGate: on (default on)`, a `*` when not default, and
`heavySlots` as a read-only config key); `trickster switch <name> <value>` sets one, `--clear` returns it to the default.
They live in `<trustDir>/switches.json`, never in the repo; the proof, the ask and deny rules and the guards are those of
the check profile command (an agent may only print). `localGate off` (default `on`) is still printed; the profile's effective
proof chooses the merge reader. A config, workflow or risky edit still forces strict.
An unreadable diff, the workflow check, the secret scan, the review gate and the dev version commit stay. Every reader prints
`local gate: on|off`; `trickster doctor` warns after 24 h off the default. Spec: `docs/specs/local-gate-switch.md`.

## Heavy-job slots

Heavy jobs share `heavySlots` across every clone and project on this machine. A work profile's numeric `heavy` knob
limits its own session (the clone and all its worktrees): Light runs one heavy job, and can start beside another
session's job when the machine has room. Under load the total remains one. Checking the session and taking the slot
happen under one shared lock. Checks, ships, merge gates and Codex collection join one queue by request time;
ship rank rearranges only that clone's places. A waiter whose session is already at its limit is passed by, and dead
or unreadable wait rows are skipped, as is a row without a heartbeat for 60 s. A waiting check prints the same line as the other jobs:
`waiting for a heavy-job slot: 2nd of 3, held by check #1092 for 12 min`.
A Codex run holds no heavy slot, and its nested checks take none. At most one Codex run per project runs at a time;
`codex collect` still takes a heavy slot because it runs the job's tests here. Spec: `docs/specs/heavy-slot-sharing.md`.
