<!-- template: spec -->
# Fix spec: an update's own writes never block the next update, and need no PR (story #1126)

## Problem
`trickster update` writes tracked files in the main checkout and leaves them uncommitted (`update.js` header: "the pin moves here: commit
it in a PR"): `trickster.config.json` (the format number, here `"version": 19` to `20`, the format-20 step of #1116 part A),
`.claude/settings.json` (trickster's permission rules, `prepareSettings` in `plugin-settings.js`) and, on the github route, the workflow
file: the `committed` list of `update.js:102`. The next dev auto-update after a merge (`busyReason`, `scripts/install/latest.js:54-58`,
the dirty test at :57) reads any tracked change as the owner's work and skips: `pin update skipped: uncommitted files in the main
checkout: trickster.config.json`. Seen on this repo and on a second project, same file. The owner does not want updates that need a PR:
the migrated files may stay uncommitted without ever blocking anything.

## Root cause
| What | Where |
|---|---|
| The update writes the migrated files and stops there | `update.js:101-104, 131-151, 171` |
| Two gates read that write as the owner's work | `latest.js:57` `busyReason`; `pull-first.js:70-77` `pullFirst` (the child `update` of `updateFromChat` runs it) |
| This repo's PR for format 20 did not commit the migrated config | `CLAUDE.md` "Releases"; `trickster.config.json:2` is 19, `FORMAT` is 20 |

## Decision (owner 21-12: no PR for updates; never block; the full no-tracked-writes redesign is a later story)
1. When `update` writes a file of its `committed` list, it records the sha256 of the bytes it wrote, one record per file, in the state folder (`update.js:151`).
2. One shared helper says "this dirty file is the update's own write": the file's sha256 equals its record. `busyReason` and `pullFirst`'s dirty check both use it, so neither blocks on it. A hand edit changes the sha256, so it blocks and is named as today (#880).
3. Before the pull, an ignored file whose bytes equal `origin/<base>`'s version is restored with the existing diff backup of `pull-first.js`, so `git pull --ff-only` does not abort (a migrated config someone committed in a PR that merged). If upstream's bytes differ, the pull is refused with its own line and the working file stays.
4. The update's "commit it in a PR" line (`update.js:171`) is dropped on the dev channel; a merge that ignores such a change prints one line each time, until the file equals HEAD: `migrated by the last update, left uncommitted: nothing to do`. The merge and the tag stand, exit 0.
5. Release-channel projects keep their exact pin and the PR line, unchanged (a team's choice).
6. This repo: its committed config moves to version 20 in the PR that fixes this, and a test pins `trickster.config.json`'s `version` equals `FORMAT` (a guard for the "Releases" rule, not new).
7. Out of scope, a later story: updates that change nothing tracked (rules to a local settings file, read-time config upgrade). The second critic found it needs the rules in every worktree, pure read-time steps, and a new rules check.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the update's own writes never block (records, both gates, restore before the pull, the `FORMAT` guard) | 2 |

## Spec values
1. Records: the sha256 of each file `update` wrote, in the state folder; the record goes when the file equals HEAD.
2. The message line: text of Decision 4, no cause record.
3. Other skip reasons (other branch, running check, divergence) are unchanged.

## Test plan
`test/unit/update-own-migration.test.js` (new, in its lane `files` and `command`; a fake project with a git main checkout, spaces and non-ASCII letters in its folder; the real `update` and `pullFirst` through `updateFromChat`):
1. Config migrated by the real update, uncommitted, nothing else dirty: `afterMerge` updates, prints the line, exit 0; the session-start `--latest` path too.
2. Config edited by hand after the migration (sha256 differs): skips and names the file.
3. Migrated config plus another dirty file: skips and names only the other file.
4. `.claude/settings.json` written by the update and dirty: not a blocker; a failed update restores both files from the backup.
5. Upstream committed the same bytes: the pull succeeds and the checkout is clean.
6. Upstream changed the file differently: refused with the pull's own line; the working file is untouched.
7. A second `afterMerge` and a second `--auto` with the files still uncommitted: nothing breaks, the line prints again, no "needs the owner".
8. Two or more formats behind: one update, one record per file.
9. A release-channel project: the PR line and the pin write as today.
10. `trickster.config.json` `version` equals `FORMAT`.
`test/dev-pin-merge.test.js` BUSY rows and `test/unit/pin-update-dirty.test.js` keep passing.

## Critique
Round 1 (7 findings, on the fingerprint design) was all taken: the second gate `pullFirst` (Decision 2); an ignored file equal to upstream is
restored before the pull (3); the recorded sha256 replaces recomputing `MIGRATIONS` (1-2); every file the update writes gets a record (1); the
`FORMAT` test (6); test gaps (Test plan 1-8); line cites. Round 2 (8 findings) was on the "nothing tracked" design; the owner chose this one:
- 1 declined: rules in an untracked local file reaching worktrees; belongs to the later story (Decision 7), this design leaves rules tracked
- 2 declined: `--auto` and old notices with a format number that never rises; here the number still rises, repeated `--auto` is Test plan 7
- 3 declined: read-time upgrade equal to the write; this design writes as today (Decision 7, later story)
- 4 declined: the rules reader list and a new rules check; later story (Decision 7)
- 5 declined: splitting `prepareSettings` into tracked and local; later story (Decision 7); the backup covering both files is Test plan 4
- 6 declined: gitignoring `.claude/settings.local.json`; later story (Decision 7)
- 7 declined: Claude Code's merge of the two settings files; later story (Decision 7)
- 8 taken: Test plan 4, 7 and 9 and the `FORMAT` guard note (Decision 6)
Owner: agreed 21-12, values 5aee0341, main ba8428591

## Reuse
`busyReason` / `namedDirty` / `dirtyFiles` (`latest.js`, `pull-first.js`), `equalsBase` and the diff backup of `pull-first.js`, the `committed` list and `backup.js` of the update.

## Status
tests first: 36aa38295. Rewritten 21-12 on the owner's route ("never block, no PR"). Route: normal (the gates are install code, `latest.js`/`pull-first.js`; the
security-reviewer reads them at the build). Next: the owner's agreement, tests first, then the build.
