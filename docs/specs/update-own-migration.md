<!-- template: spec -->
# Fix spec: an update changes nothing tracked on the dev channel (story #1126)

## Problem
`trickster update` writes tracked files in the main checkout and leaves them uncommitted ("the pin moves here: commit it in a PR",
`update.js` header): `trickster.config.json` (the format number, here `"version": 19` to `20`, the format-20 step of #1116 part A),
`.claude/settings.json` (trickster's permission rules, `prepareSettings` in `plugin-settings.js`, rewritten when a release changes a rule)
and, on the github route, the workflow file. The next dev auto-update after a merge (`busyReason`, `scripts/install/latest.js:54-58`, the
dirty test at :57) reads any tracked change as the owner's work and skips: `pin update skipped: uncommitted files in the main checkout:
trickster.config.json`. Seen on this repo and on a second project, same file. The owner does not want updates that need a PR.
On the dev channel the exact version is already local (`<state>/pkg/current.json`, #220/#846): only the format number and the rules
are tracked writes.

## Root cause
| What | Where |
|---|---|
| The update writes the format number and the rules into tracked files | `update.js:101-104, 131-151, 171`, `plugin-settings.js` |
| Two gates read that write as the owner's work | `latest.js:57` `busyReason`; `pull-first.js:70-77` `pullFirst` |
| This repo's PR for format 20 did not commit the migrated config | `CLAUDE.md` "Releases"; `trickster.config.json:2` is 19, `FORMAT` is 20 |

## Decision (owner 21-12: updates change nothing tracked; rules move to the local file)
1. Dev channel: `update` writes no tracked file. The config's format number stays as committed; an older config is upgraded when read, as `config.js` already does for steps from format 5 on (the line that applies `MIGRATIONS` with `one.config`); every format step must be written so a read-time upgrade equals what the write used to give.
2. Trickster's permission rules (the ASK/DENY lists of `plugin-settings.js`, `switch-rules`, `settings-deny.js`) are written to `.claude/settings.local.json` (per clone, untracked; Claude Code reads it like the project file). Rules already in `.claude/settings.json` stay as the owner's and are never removed by an update; the repair that removed old rules from it runs on the local file too.
3. Every reader of those rules reads both files through one helper (`settings-deny.js` is the model): `doctor`, `checks/setup.js`, `claude-tools.js`, `git-hooks.js`, `setup.js`, `analyse.js`. A rule missing from both fails closed as today.
4. `/trickster:setup` writes the local file on a fresh clone; the first update after the move writes it for an existing clone and tells the owner in one line (`trickster rules now live in .claude/settings.local.json`).
5. Release-channel projects keep their exact pin and the PR line, unchanged (a team's choice).
6. The workflow file on the github route is out of scope here and unchanged; if it changes with an update the existing PR line prints for it only.
7. This repo's committed config moves to version 20 in the PR that fixes this, and a test pins `trickster.config.json`'s `version` equals `FORMAT`, so a format step without its config never merges again.
8. Out of scope: committing for the owner (trickster never commits on main), a new config key, the dashboard.

## Spec values
1. A dev-channel update leaves `git status --porcelain --untracked-files=no` of the main checkout as it found it.
2. The one line of Decision 4, printed once, when the rules move.
3. `pin update skipped` for a dirty checkout stays for the owner's own edits (#880).

## Test plan
`test/unit/update-no-tracked-writes.test.js` (new, in its lane `files` and `command`; a fake project with a git main checkout, spaces and non-ASCII letters in its folder; the real `update` through `updateFromChat`):
1. A dev-channel config one or two formats behind: after `update` the tracked files are byte-identical, the config is read upgraded, `afterMerge` and `--latest` update again with nothing skipped.
2. Rules absent: the local file holds them; `doctor` and the setup check read them from there; `.claude/settings.json` is untouched.
3. Rules in the tracked file already: kept, not duplicated, not removed.
4. A rule missing from both files fails closed (the existing setup check line).
5. The owner's hand edit of the config still blocks the merge update and is named (#880).
6. A release-channel project: the PR line and the pin write as today.
7. `trickster.config.json` `version` equals `FORMAT`.
`test/dev-pin-merge.test.js` BUSY rows, `test/unit/pin-update-dirty.test.js` and the settings and setup tests keep passing.

## Critique
The first draft (record a fingerprint of each file the update wrote, exempt it in both gates) had 7 critic findings (the `pullFirst` gate, the
pull aborting over an identical local file, recomputing `MIGRATIONS`, the settings file, the `FORMAT` test, test gaps, line cites). The owner
replaced that design with "update changes nothing tracked", which removes findings 1-4 and 6 by construction; finding 5 is Decision 7 and
finding 7 is fixed in the cites. A second critic round runs on this version before the build.

## Reuse
`config.js` read-time migration (`MIGRATIONS` with `one.config`), `settings-deny.js` as the one reader, `prepareSettings` /
`saveSettings`, the existing repair of old rules, `<state>/pkg/current.json` for the version.

## Status
Rewritten 21-12 on the owner's decisions (no PR for updates; rules to `.claude/settings.local.json`). Route risky (permission rules are a
safety gate): security-reviewer at the build. Next: second critic, the owner's agreement, tests first, then the build.
