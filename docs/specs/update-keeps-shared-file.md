<!-- template: spec v4 -->
# An update leaves the shared settings file alone (#1253)

Feature: Local state stays local: the format number of `trickster.config.json` moves when a person changes a setting, not when a clone updates.
Targets: none (no screen change).
Threat model: a sloppy agent. Bug classes: an old file read as if it were new; a conversion lost; a file half old, half new; a gate read from a format it does not know.
Goal: after an update there is nothing to commit, and a chat that was open goes on working.
Who: every user, at each update that brings a new format. Notifications: none new. Settings: none.
Reuse: `parseConfig` in `scripts/lib/config.js` already converts a file of format 5 or newer each time it is read; `MIGRATIONS`, `REPAIRS`, `own-writes.js`.
Not included, and what the user loses until then:
- `.claude/settings.json`: an update still adds the guard rules of a new owner-only command there (9 commits since 1 December). Its rules protect worktree sessions too, so another home needs a trial first.
- The story list's own format (`format.json` in the state folder): it is this clone's already. A chat open on the version before may still ask for a reload when the list itself changes form.

**Root cause**: a number that belongs to one clone (which formats its trickster knows) is written into a file all clones share through git.

| Seen since 1 December | Number |
|---|---|
| Commits on main that moved the number | 19 |
| Patches for the effects | 4: the update's own writes never block the next one (#1126, #1184), main's changes set aside at a pull (8 times on 23-12), the sentence "may be one format behind" in CLAUDE.md |
| Chats that stopped with "config format newer than this package knows" | each one open during such an update |

## Use cases
- Updates trickster and looks at `git status` → Spec value 1
- Has a second chat open on the version before → Spec value 1
- Works with a teammate who has not updated yet → Spec value 1
- Updates a project whose file is years old, or holds a value now refused → Spec value 2
- Changes a setting in the file, by setup or by hand → Spec value 3
- Updates unattended → Spec value 4
- Reads what to commit after an update → Spec value 5

## User journeys
First and daily:
- 1. The user updates to a version with a new format 2. `git status` is as before 3. every command reads the settings right. → test: update-keeps-file
Failure and recovery:
- 1. The file holds a value the new version refuses 2. the update repairs that and says what to commit. → test: update-keeps-file
Another person or machine:
- 1. A teammate or an open chat still runs the version before 2. it reads the same file and goes on. → test: update-keeps-file
Leaving and off:
- 1. The user goes back to the version before with `--rollback` 2. the file fits, nothing to undo. → test: update-keeps-file

## Spec values
1. **An update does not write the file only because the format is newer.** The number and every byte stay. The conversions of format 5 and newer run at each read, as today.
2. **It still writes the file when reading is not enough**, all conversions at once with the newest number, and says so:
   - the file is older than format 5;
   - a step marked `file: true`: its reading differs from its conversion (format 17 and the like, where test lists become a pattern read from the disk), and the file holds what that step converts;
   - a `REPAIRS` step changes something: a value the format allowed and the new version refuses;
   - an exact `pin` moves.
3. **Whoever writes the file writes it whole.** Setup and `trickster settings` in the shared file convert the old file first, then set the newest number. A person who types a newer key into an older file: each step keeps a key that already has its new form, so nothing is converted twice.
4. **An unattended update (`--auto`)** no longer stops for a new format of the file. It still stops when a step changes the state folder, or when value 2 would write.
5. **The texts**: after an update no line asks for a commit unless value 2 wrote. `CLAUDE.md` drops "and migrates this repo's `trickster.config.json` in the same PR …"; a step says instead whether reading is enough. `CLAUDE.md` also says that feedback from projects is read when the line is reached (the user's answer of 23-12).
6. **A newer file is still refused** by an older version, with today's sentence: it could hold a gate the old one does not know. That now happens only after a person changed a setting with the newer version.

## Touches
**Files and callers**: `scripts/install/update.js`, `scripts/lib/migrations.js`, `scripts/lib/migrations-16.js`, `scripts/lib/migrations-25.js`, `scripts/lib/config.js` (one function: does this file need writing), `scripts/install/setup.js`.
**Texts**: `CLAUDE.md`, `skills/update/SKILL.md`.
**Gone or changed**: none: no command, flag or key goes; an update prints a line less.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/install/update.test.js` | update | an older file keeps its bytes; a file under format 5 is still written | A |
| `test/unit/update-own-migration.test.js` | keep | an update that did write is still nobody's work | A |
| `test/install/three-things-update.test.js` | update | the list converts, the file stays | A |
| `test/lib/ux-findings-migration.test.js` | keep | the step's conversion is the same | A |

**Lanes**: install, unit, lib. **Build items**: 3. **Route**: risky (the update and the settings every gate reads).
**In flight**: pictures apart (#1252) changes the update's parts file, not these; the board (#965) none.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | An update writes the file only where reading is not enough | 3 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| The number moves with a changed setting | a small pull request after each update: 19 so far, and the open chat still stops | the update opens that pull request itself: a GitHub run each time | no number at all: an old version could read a gate it does not know |

## Design probe
Relies on it: Yes: every command and hook reads this file.
Uncovered: The guard rules in the other shared file are still written by an update.
General form: What one clone knows never goes into a file all clones share.
Wins: 19 commits in 23 days, a clean main after each update, and no stopped chat.
Loop: A new format step opens it, its test closes it: the step says whether reading is enough. A test fails when a step says nothing.
Cost: Older files run some small conversions at each read; measured in the test plan.
Changeability: One function decides whether to write; a step carries one mark.

## Rollout
- With the next update. A file at any format from 5 on stays as it is; this repository's stays at 23.
- The pull request that would have moved this repository's file to 25 is no longer needed.

## Contract
- Changed: when an update writes `trickster.config.json`; when `--auto` stops.
- Unchanged: what every setting means, the refusal of a newer file, the backup before an update, `--rollback`.

## Test plan
Journey update-keeps-file (`test/install/update-keeps-file.test.js`):
  1. A project at format 23 updates to this version → the file has the same bytes, `git status` is clean, no line asks for a commit; a command reads the values the conversions give.
  2. The version before reads the same file → works. (Two saved copies in one project.)
  3. The file holds a refused value, is at format 4, or holds a list that a `file: true` step converts → written whole, newest number, the commit line.
  4. `--auto` with only a newer file format → updates; with a state step → stops as today.
  5. `--rollback` → the old copy runs, the file untouched.
Rules (`test/unit/format-steps.test.js`): each step from 5 on: converted at read equals converted by the update, for a sample that holds its keys, or the step is marked `file: true`; each step run twice changes nothing the second time; a new step without either fails here.
Speed: reading a format 5 file against a newest one, 200 times: under 1 ms more each.
First real run: `trickster update` on a made-up project at format 23, before the merge.

## Critique

## Status
- 24-12: draft, from the user's "this is a recurrent problem" and "Yes, fix the root". Next: the critic.
