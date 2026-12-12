<!-- template: spec v4 -->
# Fix spec: the dashboard starts with every session (story #259)

Use case: the owner opens or resumes a session and expects the dashboard to be there; after a computer restart it stays down.
Not included: bringing back a dashboard that dies in the middle of a session.

## Problem
Windows Update restarted the computer on 12-12 at 08:38. The dashboard stayed down until a hand-typed `dashboard --ensure` at 15:03, with a
session open and working. Only one line of the `orchestrate` skill starts it, so a resumed, compacted or plain session never does
(audit 10-12, finding 9: "no hook does").

## Decision (owner, 12-12)
The dashboard starts with the orchestrator, in a resumed session too.

## Use cases

- The owner wants the dashboard up when a session opens or resumes after a restart → Spec value 1
- The owner wants the session to open as fast as today when the dashboard is slow to start → Spec value 2
- The owner wants to hear why when the dashboard cannot start → Spec value 3
- A teammate wants no dashboard when their project does not use it → Spec value 5
- The owner wants a dashboard back when it dies in the middle of a session → Not included

## User journeys

First and daily:
- 1. the computer restarts 2. a session resumes 3. the dashboard starts by itself 4. the page opens → test: session-starts-dashboard
Failure and recovery:
- 1. the port is taken 2. the start fails 3. the next message shows one line with the reason → test: session-start-fails
Another person or machine:
- 1. two sessions open at once 2. one dashboard runs → test: session-starts-one
Leaving and off:
- 1. the knob is off 2. a session opens 3. nothing starts → test: session-start-off

## Spec values

1. The SessionStart hook (`scripts/hooks/welcome.js`) starts `trickster dashboard --ensure` from the pinned copy, for every source (`startup`,
   `resume`, `clear`, `compact`), in every mode. `--ensure` keeps its own rules: one per clone, a current one is kept, Away never replaces one.
2. The hook never waits for it: a detached process without a window, below no one's priority as `--ensure` starts the dashboard today. The hook's
   worst case does not grow.
3. A failure writes the line of `--ensure` (`Dashboard not started: <reason>`) for the next prompt, shown once to the user as the setup check shows
   its lines. A start that works says nothing.
4. Only in a project with a trickster config and a verified pinned copy. Nothing starts in CI (`CI` set), or in a session an agent or a script started
   without a person (`claude -p`).
5. `dashboard.atSessionStart`: `true` | `false`, default `true`.
6. The skill step stays: it prints the address.

## Touches

**Files and callers**: `scripts/hooks/welcome.js`; `scripts/hooks/setup-check.js` (its way to show a line at the next prompt is shared);
  `scripts/hooks/guided-collab.js`; `scripts/lib/config.js` (at its line limit); `docs/specs/switch-part-c.md`; `skills/orchestrate/SKILL.md`.
**Old tests**: the welcome tests, which would start a real dashboard: their config turns it off or their launcher is a fake.
**Lanes**: the lanes of the welcome and switch-part-c tests.
**Build items**: 3.
**In flight**: #904 touches `hooks.json`, not the welcome hook.

## Alternatives and non-goals

A Windows start-up task: it works with no session open, but it writes outside the project and needs its own removal. A check at every message: it would
also bring back a dashboard that died mid-session, for one more probe per message; not seen yet. The wording of the skill: it is what failed.

## Design probe

Uncovered: after a restart the dashboard is down until a session opens
General form: the same hook starts other per-clone services later; today there is one, so no list
Wins: no more dead dashboard after a restart, an update or a closed terminal.
Cost: one short node process per session start.
Changeability: one call in the welcome hook, one knob.

## Rollout

An optional knob, no migration. Undo: `dashboard.atSessionStart: false`.

## Contract

New: the knob; the welcome hook starts a process. Kept: `--ensure`, its lock, its line, the skill step.

## Test plan

Journey session-starts-dashboard
  For each source, with no dashboard running: the hook ends within its time and one `--ensure` was started from the pinned copy with its arguments.
Journey session-start-fails
  `--ensure` fails: the next prompt shows its one line, once, in the same checkout only.
Journey session-starts-one
  Two hooks at once: one dashboard, through the lock of `--ensure`.
Journey session-start-off
  The knob off, no config, a pinned copy with a problem, `CI` set: nothing starts.

## Status
12-12: draft, waiting for its critic.
