<!-- template: spec -->
# Fix spec: an update's own writes do not block the next update (story #1126)

## Problem
`trickster update` migrates `trickster.config.json` (and writes `.claude/settings.json`, on the github route the workflow file) in the main
checkout and leaves them uncommitted (`scripts/install/update.js` header: "the pin moves here: commit it in a PR"). The next dev
auto-update after a merge (`busyReason`, `scripts/install/latest.js:54-58`, the dirty test at :57) reads any tracked change as the owner's
work (`git status --porcelain --untracked-files=no`) and skips with `pin update skipped: uncommitted files in the main checkout:
trickster.config.json`. So every project that took a config format step stops getting versions until someone commits or stashes the
file. Seen on this repo (`"version": 19` to `20`, the format-20 step of #1116 part A, committed config still 19) and on a second
project, same file. `pull-first.js:74` (`trickster update`) tolerates a file equal to the base version; nothing tolerates the
update's own uncommitted write.

## Root cause
| What | Where |
|---|---|
| The update writes the migrated files and stops there | `update.js:102-104, 131-151, 171` (`committed` list, `saveSettings`, `writeJson`) |
| Two gates read that write as the owner's work | `latest.js:57` `busyReason`, and `pull-first.js:70-77` `pullFirst` (the child `update` that `updateFromChat` starts runs it) |
| This repo's own PR for format 20 did not commit the migrated config | `CLAUDE.md` "Releases": a format step migrates this repo's config in the same PR; `trickster.config.json:2` is 19, `config.js:8` `FORMAT` is 20 |

## Decision
1. When `update` writes a file it migrated (the `committed` list of `update.js:102`: `trickster.config.json`, `.claude/settings.json`, the workflow file), it records the sha256 of the bytes it wrote, one record per file, in the state folder (`update.js:151`).
2. One shared helper says "this dirty file is the update's own write": the file's sha256 equals its record. `busyReason` and `pullFirst`'s dirty check both use it, so neither blocks on it. A hand edit changes the sha256, so it blocks and is named as today (#880).
3. Before the pull, an ignored file whose bytes equal `origin/<base>`'s version is restored with the existing diff backup of `pull-first.js`, so `git pull --ff-only` does not abort (the owner committed the migrated config in a PR and it merged). If upstream's bytes differ, the pull is refused with its own line and the working file stays.
4. A merge that ignores such a change prints one line on every merge until it is committed: `config migrated by the last update, not committed: commit it in a PR`; the merge and the tag stand, exit 0.
5. This repo: its committed config moves to the format its migrations write (version 20) in the PR that fixes this, and a test pins that `trickster.config.json`'s `version` equals `FORMAT` (`config.js:8`), so a format step without its config can never merge again.
6. Out of scope: committing for the owner (trickster never commits on main), a new config key, the dashboard.

## Spec values
1. Records: the sha256 of each file `update` wrote, in the state folder; the record goes when the file equals HEAD (committed).
2. The message line: text above, no cause record.
3. Other skip reasons (other branch, running check, divergence) are unchanged.

## Test plan
`test/unit/update-own-migration.test.js` (new, in its lane `files` and `command`; a fake project with a git main checkout, spaces and non-ASCII letters in its folder; the real `update` and `pullFirst` run through `updateFromChat`):
1. Config migrated by the real update, uncommitted, nothing else dirty: `afterMerge` updates, prints the line, exit 0; the session-start `--latest` path too.
2. Config edited by hand after the migration (sha256 differs): skips and names the file.
3. Migrated config plus another dirty file: skips and names only the other file.
4. `.claude/settings.json` written by the update and dirty: not a blocker.
5. Upstream committed the same bytes: the pull succeeds and the checkout is clean.
6. Upstream changed the file differently: refused with the pull's own line; the working file is untouched.
7. A second `afterMerge` with the config still uncommitted: updates again, nothing breaks, the line prints again.
8. Two or more formats behind: one update, one record.
9. `trickster.config.json` `version` equals `FORMAT`.
`test/dev-pin-merge.test.js` BUSY rows and `test/unit/pin-update-dirty.test.js` keep passing.

## Critique
- 1 taken: `pullFirst` is a second gate; Decision 2, Test plan 1
- 2 taken: an ignored file equal to upstream is restored before the pull; Decision 3, Test plan 5-6
- 3 taken: the recorded sha256 replaces recomputing `MIGRATIONS`; Decision 1-2
- 4 taken: every file update writes gets a record; Decision 1, Test plan 4
- 5 taken: the `FORMAT` test; Decision 5, Test plan 9
- 6 taken: Test plan 1-8
- 7 taken: line cites corrected, the message repeats each merge; Decision 4

## Reuse
`busyReason` / `namedDirty` / `dirtyFiles` (`latest.js`, `pull-first.js`), `equalsBase` and the diff backup of `pull-first.js`, `saveSettings`
and `writeJson` of `update.js`; the state folder as the record's home.

## Status
Spec drafted 21-12, critic done (7 findings, all taken), owner's Q&A next. Root cause read in the code (`latest.js:57`, `pull-first.js:70-77`,
`update.js:102-151`) and the dirty diff (`"version": 19` to `20`). Next: the owner's yes, tests first, then the build.
