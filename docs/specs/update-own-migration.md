<!-- template: spec -->
# Fix spec: an update's own config migration does not block the next update (story #1126)

## Problem
`trickster update` migrates `trickster.config.json` in the main checkout and leaves it uncommitted (`scripts/install/update.js` header:
"the pin moves here: commit it in a PR"). The next dev auto-update after a merge (`busyReason`, `scripts/install/latest.js:56`) reads any
tracked change as the owner's work (`git status --porcelain --untracked-files=no`) and skips with `pin update skipped: uncommitted files
in the main checkout: trickster.config.json`. So every project that took a config format step stops getting versions until someone
commits or stashes the file. Seen on this repo (`"version": 19` to `20`, the format-20 step of #1116 part A, committed config still 19)
and on a second project, same file. `pull-first.js:74` (`trickster update`) already tolerates a file equal to the base version;
`latest.js` does not.

## Root cause
| What | Where |
|---|---|
| The update writes the migrated config and stops there | `scripts/install/update.js` (migration, `MIGRATIONS`) |
| The busy test cannot tell that write from the owner's edit | `scripts/install/latest.js:56` `busyReason` |
| This repo's own PR for format 20 did not commit the migrated config | `CLAUDE.md` "Releases": a format step migrates this repo's config in the same PR |

## Decision
1. `busyReason` ignores a dirty `trickster.config.json` when it is exactly the migration's own result: the working copy equals the
   migrations (`MIGRATIONS`) applied to the committed config. Any other dirty file, or a config with any other change, still blocks and is
   named as today (#880).
2. When it ignores such a change it says so in one line: `config migrated by the last update, not committed: commit it in a PR`; the
   merge and the tag stand, exit 0, as today.
3. Pulling over it is safe: if the pull would overwrite that file (upstream changed it too) the pull fails and the existing line
   `git pull --ff-only failed in the main checkout (...)` names it; nothing is reset.
4. This repo's committed config moves to the format its migrations write (version 20) in the PR that fixes this, so this checkout is clean.
5. Out of scope: committing for the owner (trickster never commits on main), a new config key, the dashboard.

## Spec values
1. The ignored change is only `trickster.config.json`, and only when byte-equal to the migration of HEAD's copy.
2. One message line, text above; no cause record for it (it is not a skip).
3. Other skip reasons (other branch, running check, divergence, pull failed) are unchanged.

## Test plan
`test/unit/update-own-migration.test.js` (new; fake project with a git main checkout, spaces and non-ASCII letters in its folder):
1. Config migrated by `update` and uncommitted, nothing else dirty: `afterMerge` updates (the fake plugin update runs), prints the one line, exit 0.
2. Config edited by hand (a changed key beside the migration): skips, names the file as today.
3. Migrated config plus another dirty file: skips and names only the other file.
4. Upstream changed the config too: the pull fails and its line is shown; the working file is untouched.
5. A clean checkout: unchanged output.
`test/dev-pin-merge.test.js` BUSY rows and `test/unit/pin-update-dirty.test.js` keep passing.

## Reuse
`busyReason` / `namedDirty` / `dirtyFiles` (`latest.js`, `pull-first.js`) and `MIGRATIONS` (`scripts/lib/migrations.js`); `equalsBase`
of `pull-first.js` is the model for "the file equals what the base gives".

## Status
Spec drafted 21-12, critic next, then the owner's Q&A. Root cause read in the code (`latest.js:56`, `pull-first.js:74`, `update.js`) and the
dirty diff (`"version": 19` to `20`). Next: tests first, then the build.
