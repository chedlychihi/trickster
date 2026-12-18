<!-- template: spec v4 -->
# Reload reminder only when it matters (#337)

Goal: "type /reload-plugins" shows only when the new version changed what a running session loads.

## Problem
Every update says "type /reload-plugins" (update, `--latest`, rollback, the session-start line, the first prompt's
hint), though hooks already run the pinned copy. Most dev updates change only scripts, so the owner reloads for nothing.

## Behaviour
1. One helper `reloadNeeded(stateDir, from, to)` compares the pinned copies `pkg/v<from>` and `pkg/v<to>`: a file
   added, removed or changed under `skills/`, `agents/`, `hooks/` or `.claude-plugin/plugin.json` means a reload is
   needed. A missing or unreadable copy counts as needed (never a silent skip).
2. Every place that says it asks the helper with the loaded plugin's version and the new one: `latest.js` (both
   lines), `update-parts.js` (rollback), `guided-collab.js` (first-prompt hint), `stale.js` `pluginLine` (session start).
3. Needed: the line as today, plus the first changed area, e.g. `type /reload-plugins (skills changed)`. Not needed:
   `Updated to <v>: no reload needed (scripts only)`; the start and first-prompt lines say nothing.
4. The compare runs in the hook's child, never in the `hooks/pinned.js` stub, and once per session per version (the
   existing `reload-seen.json` marker holds the answer).

## Use cases
- A dev update that changed only scripts: no reload line → Spec value 1
- An update that changed a skill: the reload line naming skills → Spec value 2
- The old copy was cleaned up: the reload line, as today → Spec value 3

## User journeys
First and daily:
- update to a scripts-only version: "no reload needed"; the next prompt adds nothing. → test: reload-when-needed
Failure and recovery:
- an old copy missing: the reload line as today. → test: reload-when-needed
Another person or machine:
- each clone compares its own pinned copies; nothing shared. → test: reload-when-needed
Leaving and off:
- no switch; a rollback compares the same way. → test: reload-when-needed

## Spec values
1. Scripts-only updates print no reload line anywhere. 2. A change under skills/, agents/, hooks/ or plugin.json prints
it with the area. 3. Unknown means reload.

## Touches
**Files and callers:** new `scripts/lib/reload-needed.js`; `scripts/install/latest.js`, `scripts/install/update-parts.js`,
`scripts/hooks/guided-collab.js`, `scripts/lib/stale.js`, `scripts/story/orchestrate.js` (caller of `pluginLine`).
**Old tests:** test/what-changed.test.js, the update and latest tests, guided-collab tests (texts change).
**Lanes:** install and hooks: normal route (no gate changes). **Reuse:** `stateDir` (main-checkout.js), the pinned
copies `pkg/v<version>` kept by update.

## Alternatives and non-goals
Hash lists written at update time: rejected, the copies are already on disk. Hooks excluded: rejected by the owner
(19-12), a changed hooks.json needs a reload. Non-goals: the dashboard restart line.

## Design probe
Uncovered: none found.
General form: one compare of two pinned copies, every reload line asks it.
Wins: no reload after scripts-only updates.
Cost: one small module.
Changeability: the watched folders are one list.

## Rollout
Next trickster version; no state change.

## Contract
The reload line keeps its start `type /reload-plugins`.

## Test plan
Journey reload-when-needed (`test/journeys/reload-when-needed.test.js`), temp state folders with two fake pinned copies
(spaces, non-ASCII letters): scripts-only diff prints "no reload needed" from update and nothing at start; a changed
skill, agent, hook and plugin.json each print the line with the area; a missing old copy prints the line; the
first-prompt hint follows the same answer and shows once per session.

## Status
19-12: owner Q&A: skills, agents, hooks and plugin.json count; spec written. Next: critic, tests first.
