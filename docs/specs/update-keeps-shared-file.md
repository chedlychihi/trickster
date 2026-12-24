<!-- template: spec v4 -->
# An update leaves the shared settings file alone (#1253)

Feature: Local state stays local: an update no longer writes `trickster.config.json` only to raise its format number.
Targets: none (no screen change).
Threat model: a sloppy agent. Bug classes: an old key left in the file that a hook reads raw; a file half old, half new; a line that asks for a commit of the wrong file.
Goal: after an update there is nothing to commit, and a chat that was open goes on working, except when the new version really replaces a setting this project uses.
Who: every user, at each update that brings a new format. Notifications: none new. Settings: none.
Reuse: `parseConfig` in `scripts/lib/config.js` already converts a file of format 5 or newer at each read; the state marker (`format.json`) already says which format this clone has.
Not included, and what the user loses until then:
- `.claude/settings.json`: an update still adds the guard rules of a new owner-only command there, and that needs a commit. Those rules protect worktree sessions too, so another home needs a trial first.
- The story list's own format: it is this clone's already. A chat open on the version before may still ask for a reload when the list itself changes form.
- Going back over a format with `--rollback`: refused or restored by the marker, as today.

**Root cause**: a number that belongs to one clone (which formats its trickster knows) is written into a file all clones share through git.

| Measured 24-12, this repository, since 1 December | Number |
|---|---|
| Commits on main that raised the number | 18 |
| of these: the update changed nothing but the number | 13 |
| of these: a step replaced a key the file really held (formats 8, 9, 15, 16) | 5 |
| Patches for the effects | the update's writes never block the next one (#1126, #1184); main's changes set aside at a pull; "may be one format behind" in CLAUDE.md |

## Use cases
- Updates trickster and looks at `git status` → Spec value 1
- Has a second chat open on the version before → Spec value 1
- Works with a teammate who has not updated yet → Spec value 1
- Updates a project whose file holds a key the new version replaces → Spec value 2
- Updates again and again with the number left behind → Spec value 3
- Adds an own agent to a file with an older number → Spec value 4
- Reads what to commit after an update → Spec value 5

## User journeys
First and daily:
- 1. The user updates to a version with a new format 2. `git status` is as before 3. every command and hook reads the settings right. → test: update-keeps-file
Failure and recovery:
- 1. The file holds a replaced key 2. the update writes the file once and names it for the commit. → test: update-keeps-file
Another person or machine:
- 1. A teammate who has not updated, or a chat still open in this clone, runs the version before 2. it reads the same file and goes on; its plain update is refused and moves nothing back. → test: update-keeps-file
Leaving and off:
- 1. The user goes back to the version before with `--rollback`, the only way back 2. the file is untouched; the marker decides, as today. → test: update-keeps-file

## Spec values
1. **The update converts the file as today, then compares: does anything but `version` differ?** No: the file is not written, every byte stays, the number too.
2. **Yes: it writes the file whole with the newest number, once**, and names it for the commit. That covers a replaced key, a repaired value, a moved `pin` and the old exact version (`trickster`). So no old key ever stays in the file, and a hook or program that reads it raw stays right.
3. **What came from the file's number now comes from the clone's marker** (missing: the file's number; for `--auto` the oldest format, since every state step would run), since the file's may stay behind for good:
   - a step's notice is printed once per clone, not at every update; the same for the "Workflow transition" line and its deferral;
   - `--auto` stops when the marker is older than the newest format, no longer because the file is;
   - a plain update from an older plugin is refused by the clone's marker (its version); going back takes `--rollback`, then update.
4. **`trickster extend place`** writes an entry only format 24 knows: it raises an older number to 24. Then an older version answers "config format newer than this package knows", not "unknown entry". `place`, and a setup that rewrites the file, run the steps below the new number first. Setup with unchanged answers writes nothing, whatever the number.
5. **The texts**: the line after an update names exactly the files whose bytes changed, also in a dev project, and is missing when none did. `skills/update/SKILL.md` follows. `CLAUDE.md` keeps "a change to the config or state format adds a step with its test" and drops the rest of that line; it also says that feedback from projects is read when the line is reached (the user's answer of 23-12).

## Touches
**Files and callers**: `scripts/install/update.js`, `scripts/extend/cli.js`.
**Texts**: `CLAUDE.md`, `skills/update/SKILL.md`.
**Gone or changed**: none: no command, flag or key goes.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/dev-config-format.test.js` | update | the two cases that force this repository's number to the newest go; the lint case stays | A |
| `test/unit/update-own-migration.test.js` | update | its file holds a replaced key, so the update still writes | A |
| `test/install/list-update.test.js` | update | the list converts, the file's number stays | A |
| `test/install/three-things-update.test.js` | update | the same | A |
| `test/install/update.test.js` | update | an older file keeps its bytes; a replaced key is written | A |
| `test/install/update-no-pr-update.test.js` | keep | the old exact version still stops `--auto` | A |

**Lanes**: install, unit, docs. **Build items**: 3. **Route**: risky (the update, and the settings every gate reads).
**In flight**: `CLAUDE.md` also changes in "PC stays usable" (#1260), another line; it merges first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | An update writes the file only when a setting is replaced | 3 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| Write only when a key is replaced: 13 of 18 writes gone, one comparison | a small pull request after each update: 18 so far, and the open chat still stops | never write, convert at each read only: all 18 gone, but five programs and hooks read the file raw and would meet old keys | no number at all: an old version could read a gate it does not know |

## Design probe
Relies on it: Yes: every command and hook reads this file.
Uncovered: The guard rules in the other shared file are still written by an update.
General form: What one clone knows never goes into a file all clones share.
Wins: No commit after 13 of 18 updates with a new format, and no stopped chat after them.
Loop: A new format step opens it, the update's comparison closes it; the line that names the changed file is what the user sees when it did write.
Cost: The small conversions run at each read for good: 0.2 ms at the oldest format, 0.1 ms today.
Changeability: One comparison in the update; a new step needs nothing extra.

## Rollout
- With the next update. This repository's file stays at 23; the pull request that would have moved it to 25 is no longer needed.

## Contract
- Changed: when an update writes `trickster.config.json`; which files its last line names; when `--auto` stops.
- Unchanged: what every setting means, the refusal of a newer file, the backup before an update, `--rollback`.

## Test plan
Journey update-keeps-file (`test/install/update-keeps-file.test.js`):
  1. A project at format 23 with current guard rules updates → same bytes, `git status` clean, no commit line; a second update prints no notice again.
  2. The version before reads that file and a hook runs → works.
  3. One case each: a file with `graph` (step 17), with a list lane (step 8), a stable file with the old exact version → written whole with the newest number, the line names only the files that changed; then a hook runs → not refused.
  4. `--auto` with the marker at the newest format and the file behind → updates; with the marker behind, missing or unreadable → stops.
  5. `--rollback` → the file untouched. A plain update by the older version → refused, nothing moved; after `--rollback` it restores the older state (`test/install/list-update.test.js`).
Rules (`test/story/extend-place.test.js`): an entry placed into a file at 23 → 24; into one at 25 → 25; into one at 14 or 16 → converted, then 24. Setup (`test/install/setup.test.js`): unchanged answers keep the bytes; a rewrite converts an older file.
First real run: `trickster update` on a made-up project at format 23, before the merge.

## Critique
Critic 24-12 at 74b828d4, 8 findings; the draft let old keys stay in the file, and most findings were its price. Measured again: 13 of 18 moves replaced nothing. So the simpler rule of values 1 and 2 took its place.
- 1: taken: the old exact version is a replaced key, so it is written; no raw reader meets an old key (value 2)
- 4: taken: setup and `references` never meet an old key any more; `extend place` raises the number (value 4)
- 5: taken further: no mark per step, one comparison (value 1)
- 2: taken as (b): rollback works as today, the text no longer promises more
- 3: taken: three old tests more
- 6: taken (value 3)
- 7: taken (value 5)
- 8: taken in the smallest form: `--auto` follows the marker alone (value 3)
Owner: agreed 24-12, values cda700d0, main 8d61025c0

## Status
- 24-12: rewritten after the critic, from the user's "this is a recurrent problem" and "Yes, fix the root". Next: the user's yes to the values.
- 24-12: tests first, failing: `test/install/update-keeps-file.test.js`, `extend-place` and the old tests of the table. Next: build.
- 24-12: security round, three findings and setup's rewrite; decided by the main conversation as the recommended fix (value 3, value 4).
