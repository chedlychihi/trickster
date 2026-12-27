<!-- template: spec v4 -->
# Reload reminder only when it matters (#337)

Goal: "type /reload-plugins" shows only when the new version changed what a running session loads.

## Problem
Every update says "type /reload-plugins" (update, `--latest`, rollback, the session-start line, the first prompt's
hint), though hooks already run the pinned copy. Most dev updates change only scripts, so the owner reloads for nothing.

## Behaviour
1. One helper `reloadNeeded(stateDir, from, to)` → `{ needed, area }` compares the pinned copies `pkg/v<from>` and
   `pkg/v<to>`. Watched, in this order (the first that differs is the area): `skills/` (skills), `agents/` (agents),
   `hooks/` (hooks), `.claude-plugin/plugin.json` and `.mcp.json` (plugin). Folders recurse; files compare by bytes;
   an added or removed file counts. `plugin.json` compares as parsed JSON with `version` removed (it changes every
   release). A missing or unreadable copy (one pruned by `trimVersions` too) counts as needed, area `unknown`.
2. The loaded version reaches the callers by one env value: `hooks/pinned.js` adds `TRICKSTER_LOADED=<PLUGIN.version>`
   beside `TRICKSTER_RELOAD` (a read, no compare in the stub). `guided-collab.js` and `stale.pluginLine` compare
   `TRICKSTER_LOADED` to the pin (`TRICKSTER_RELOAD`); the compare runs fresh each time (a few dozen small files).
   `guided-collab.js` keeps its marker as today, keyed by the loaded and pin pair.
3. Update time compares the old pin to the new one: `latest.js` (after a merge, `--latest`) and
   `update-parts.js` rollback (current to `previous`, the same compare). Needed: `Updated to <v>: type /reload-plugins
   (<area> changed)`. Not needed: `Updated to <v>: no reload needed for this update`. The update from
   the chat (`--from-chat`, `plugin-update.js`) ends with the same line; it compares the plugin the session loaded (its
   `plugins/cache` folder on PATH; not found: reload, area `unknown`) to the version that landed (#1466). A session still holding an older
   loaded version is caught by value 2 at its next prompt (a chain of updates).
4. Session start and the first prompt: needed prints the line with the area as today; not needed prints nothing.

## Use cases
- A dev update that changed only scripts: no reload line → Spec value 1
- An update that changed a skill: the reload line naming skills → Spec value 2
- The old copy was pruned: the reload line, area unknown → Spec value 3
- Two updates, the first changed a skill, the owner did not reload: the next prompt still says reload → Spec value 4

## User journeys
First and daily:
- update to a scripts-only version: "no reload needed for this update"; the next prompt adds nothing. → test: reload-when-needed
Failure and recovery:
- an old copy missing: the reload line, area unknown. → test: reload-when-needed
Another person or machine:
- each clone compares its own pinned copies; nothing shared. → test: reload-when-needed
Leaving and off:
- no switch; a rollback compares current to previous the same way. → test: reload-when-needed

## Spec values
1. Scripts-only updates print no reload line anywhere. 2. A change in a watched place prints it with the area, first
in the fixed order. 3. Unknown means reload. 4. The session hooks compare the loaded version, not the last update.

## Touches
**Files and callers:** new `scripts/lib/reload-needed.js`; `hooks/pinned.js` (TRICKSTER_LOADED);
`scripts/install/latest.js`, `scripts/install/update-parts.js`, `scripts/hooks/guided-collab.js`, `scripts/lib/stale.js`,
`scripts/story/orchestrate.js` (caller of `pluginLine`); `skills/update/SKILL.md`, `skills/sync/SKILL.md` (pass on the
line only when printed); `docs/specs/dev-pin.md` (old text).
**Old tests:** test/what-changed.test.js, test/dev-pin-merge.test.js, the latest and update tests, guided-collab tests
(texts change). **Lanes:** install and hooks; `hooks/pinned.js` is the stub: risky route. **Reuse:** `stateDir`
(main-checkout.js), the pinned copies `pkg/v<version>` kept by update.

## Alternatives and non-goals
Hash lists written at update time: rejected, the copies are already on disk. Hooks excluded: rejected by the owner
(19-12), a changed hooks.json needs a reload. A `reload-owed` marker for chains: rejected, the session compare covers it.
Non-goals: the dashboard restart line.

## Design probe
Uncovered: a pruned old copy nags with a reload (safe).
General form: one compare of two pinned copies, every reload line asks it.
Wins: no reload after scripts-only updates.
Cost: one small module and one env value.
Changeability: the watched places are one ordered list.

## Rollout
Next trickster version; no state change.

## Contract
The reload line keeps its start `type /reload-plugins`; new texts `(<area> changed)` and
`no reload needed for this update`; env value `TRICKSTER_LOADED`.

## Test plan
Journey reload-when-needed (`test/journeys/reload-when-needed.test.js`), temp state folders with fake pinned copies
(spaces, non-ASCII letters): a scripts-only diff and a version-only plugin.json diff print "no reload needed for this
update" and nothing at start; a changed skill, agent, hook, plugin.json field and `.mcp.json` each print the area; two
areas name the first in order; a missing old copy prints area unknown; a chain (skill update, then scripts-only)
keeps the next-prompt reload line; rollback compares current to previous; the first-prompt hint shows once per pair.

## Status
19-12: owner Q&A: skills, agents, hooks and plugin.json count. Critic (7 findings, all small) applied: plugin.json
without version, `.mcp.json`, TRICKSTER_LOADED, chain wording, marker kept, Touches and texts, pruned copies.
