<!-- template: spec -->
# Feature spec: the dev pin, no pin PRs on the dev channel (story #220)

> Updated by #846 (`docs/specs/update-no-chore-pr.md`): every channel now keeps its exact version in `<state>/pkg/current.json` (`{ version, at, previous }`); the config holds `channel` and `minVersion` and never `"trickster": "dev"`; the marketplace `ref` is the branch `main`; release projects no longer keep exact pins.

Feature: on the dev channel the committed config says `"trickster": "dev"` once; the exact dev version a clone runs
  lives in that clone's uncommitted state (`<state>/pkg/current.json`). `trickster merge`, after tagging, updates
  the main checkout itself; session start and `/sync` update any other clone to the newest dev tag. No pin PR, no
  committed plugin ref, no version bump for a pin. Release-channel projects keep exact pins, unchanged.
Goal: moving to a new dev version takes zero manual steps but `/reload-plugins` (27-11 it took ~8: marketplace
  remove/add, install, update, `/reload-plugins`, a pin PR with its check, CI and merge, which bumped the version
  again). Covers #19's follow-ups "update --dev automation", "pin-only PRs no bump", "session-start update".
Who: the owner and collaborators of a `channel: "dev"` project (today: trickster itself); `trickster merge` in the
  main conversation; every clone's session start.
Comparable tools: rustup (`rust-toolchain.toml` commits the channel `nightly`, each machine installs its own
  toolchain), npm dist-tags (`next` resolved at install, the exact version kept locally), Renovate/Dependabot (pin PRs:
  what the dev channel drops). Taken: the channel is committed, the exact version is local.
Flow:
  1. The first update of a dev-channel project writes `"trickster": "dev"` into the config and removes the
     marketplace `ref` from `.claude/settings.json` (both in that update's one PR, the last pin PR); it writes
     `<state>/pkg/current.json`.
  2. `trickster merge <pr>` on the dev channel: the version commit, the merge and the tag as today (setup-install
     part 3); then the main checkout's update: `git pull --ff-only` there, the plugin moved through the claude CLI
     (`update --from-chat` steps 2-4), the pinned copy saved, repairs run, `current.json` moved. Last line:
     `Updated this clone to <version>: type /reload-plugins`.
  3. The main checkout is busy (not on the base branch, uncommitted tracked changes, a check running in it, or another
     update running in this clone): the merge and the tag stand; one line `Update skipped: <reason>; run
     /trickster:update`; the next session start retries.
  4. Session start and `/sync` (skill `sync` step 5) in any dev-channel clone: a dev tag newer than `current.json`
     → `trickster update --latest` without asking; one line `Updated to <version>: type /reload-plugins`.
  5. Until `/reload-plugins`, the loaded plugin is older than `current.json`: the hooks run the pinned copy and the
     session is told once `trickster <new> is installed: type /reload-plugins`; nothing is refused for it. The first
     move away from a plugin without this feature still refuses (its own strict check) until `/reload-plugins`.
Who can do what: only `trickster merge` (the main conversation) and the user's session start update; agents never
  run `update`. A release project is never offered a dev tag (`update.js:84` unchanged).
Created / changed: `<state>/pkg/current.json` (`{ "version", "at" }`, local, never committed); the config value
  `"dev"` (config FORMAT 3, a `migrations.js` step); `.claude/settings.json` without `ref` on the dev channel;
  `update --latest`; `<state>/reload-seen.json`; text in skills `sync`, `update`, `orchestrate`, `setup` and spec
  `setup-install.md` (part 3, flow 6).
Ends / cleanup: older `pkg/v*` copies stay as today (`project-cleanup` removes them); a failed update restores its
  backup as today.
Settings: none new; `channel` decides (`"dev"` or `"release"`).
After: none. Not included: the release channel; Codex clones (they read the main checkout's pinned copy as today).
Open questions: none (owner answers 27-11).

## Spec values

- Config: `trickster` is an exact version or `"dev"`; `"dev"` only with `channel: "dev"`, else the config check
  refuses: `"trickster": "dev" needs "channel": "dev"`.
- `current.json`: `<state>/pkg/current.json`, `{ "version": "<x.y.z-dev.N>", "at": "<ISO>" }`, written last by every
  update of a dev-channel project. `inspect` (`hooks/pinned.js`) returns `pin` = that version, so no reader ever sees
  `"dev"` as a version: `shim-run.js`, `update.js` `from`, `dev-version.js` `newestFor`, `setup.js:26`,
  `bin/trickster.js:65`, `git-hooks.js:57,88`, `fixLine` (`pinned.js:103`). `doctor` prints `pin: dev → <version>
  (current.json)`.
- No `current.json` with `"dev"`: the hooks refuse `no dev version is installed in this clone: type
  /trickster:update`; `/trickster:update` installs the newest dev tag.
- Format: config FORMAT 3; a `MIGRATIONS` step (`scripts/lib/migrations.js`) turns a dev-channel config's exact pin
  into `"dev"`, notice `the dev channel pins "dev"; the exact version is local (.trickster/pkg/current.json)`. A
  release config migrates unchanged. An older copy reading FORMAT 3 asks to update trickster (`config.js:70`).
- The update's config write: `next.trickster = next.channel === "dev" ? "dev" : VERSION`; a second update to a newer
  dev tag leaves the config and `.claude/settings.json` byte for byte unchanged, and the line `commit
  trickster.config.json and .claude/settings.json in a PR` prints only when either file's bytes changed.
- Setup: `setup.js:32` writes `"dev"` on the dev channel; `prepareSettings` takes the channel at every call site
  (`setup.js:85,116`, `plugin-update.js:37`, `update.js`), so a re-run of `/trickster:setup` never puts `ref` back.
- Settings ref (owner 27-11, "No ref on dev"): on `channel: "dev"`, `prepareSettings` removes `ref` from the
  trickster marketplace source. The claude CLI steps (`plugin-update.js:46-53`) on dev: the fallback's `marketplace
  remove`, `marketplace add` (no `#ref`) and `plugin install` use `--scope local`; afterwards `git checkout --
  .claude/settings.json` in the main checkout drops any edit the CLI made (as `plugin-update.js:43` does for
  worktrees), then `prepareSettings` runs. `update.js`'s check that the plugin's files equal the tag is unchanged.
- Locks: one update at a time per clone through the existing `<git common dir>/trickster/update` lock, now held
  around the whole `update --latest` and the merge's update (the claude CLI steps included); held → `Update skipped:
  another trickster update is running in this clone`, exit 0.
- When (owner 27-11, "Merge + session start"): `trickster merge` after the tag; session start and `/sync` through
  `trickster update --latest`, without asking.
- Busy main (owner 27-11, "Merge, skip the update"): reasons, word for word: `the main checkout is on <branch>, not
  <base>`, `the main checkout has uncommitted changes`, `a check is running in the main checkout`, `another trickster
  update is running in this clone`. Untracked files do not count as changes. A check runs in the main checkout when a
  live lane lock (`~/.trickster/locks/lane-<key>-*.json`, `artifacts.js:113,192-197`, its pid alive) names it as its
  `worktree`, compared with `fs.realpathSync.native`.
- Until reload (owner 27-11, "Warn, don't refuse"): dev channel, plugin version < `current.json` version (semver;
  `pinned.js` keeps its own small compare, it stays self-contained) → run the pinned copy with env
  `TRICKSTER_RELOAD=<version>`; the copy's `guided-collab` hook adds `trickster <version> is installed: type
  /reload-plugins` as additional context once per `session_id` (marker `<state>/reload-seen.json`, as
  `known-errors.js:41-46`); `pinned.js` never writes its own output beside the copy's. Plugin newer than
  `current.json` → the pinned copy runs too, with one notice (#429, `update-lock-race.md`); an exact version in the config → strict.
- Going back (an older plugin's update over the backup it left, `goBack`): works as today; on the dev channel the
  restored config keeps `"dev"`, `current.json` names the older version and `.claude/settings.json` has no `ref`.
- `update --latest`: the newest tag for the project's channel (`newestFor`) from `git ls-remote --tags` of the
  update source (`--source`, else `defaultSource`, `source.js`), never gh; none newer → `On trickster <version>, the
  newest.` and exit 0; a release project behaves as today (releases only).

### Fix #316: every install record on the target (owner Q&A 28-11)

The real run of 28-11 left the main checkout's older `project`-scope record on 0.1.4-dev.6 beside the fallback's
`local` one on dev.44; the desktop app loaded dev.6, whose hook refused the `"dev"` pin (`pkg\vdev` missing). A
worktree's `local` record (dev.14) also stayed: `plugin-update.js:48` removes `project` records only.
- Worktrees: every install record of a worktree of this repository is uninstalled, at its own scope (`project` and
  `local`), from that worktree, its tracked `.claude/settings.json` restored after.
- Older main record: after the update and the fallback, each main-checkout record whose `version` is not the target
  is uninstalled at its own scope (`claude plugin uninstall trickster@trickster --scope <scope>`, from the main
  checkout), the tracked `.claude/settings.json` restored after; never the last record left on the target.
- Final check: `installed_plugins.json` read again; a main-checkout record still off the target, or none on it →
  `FAIL install record <scope> is on <version>, not <target>` (none: `FAIL no install record is on <target>`), exit 1,
  before `trickster update` saves the pinned copy. A re-run starts at (1) and repeats nothing done.
- User-scope record (owner ruling 28-11): a record with no `projectPath` (Claude Code's default `/plugin install`) on the
  target counts as on it, for the final check and for "never the last record left on the target"; it is never
  uninstalled. A user record off the target with no main record on it still gives `FAIL no install record is on <target>`.

## Test plan

`test/dev-pin.test.js` (journeys; fake `claude` and a local tag repository as `test/setup-install-part2.test.js`),
temp folders with spaces and non-ASCII letters:
1. Config check: `"dev"` with `channel: "dev"` valid; with `channel: "release"` refused with the Spec values text.
2. First update of a dev project: config `trickster` becomes `"dev"`, `.claude/settings.json` loses `ref`,
   `current.json` holds the version; a second update to a newer tag: config and settings unchanged byte for byte,
   `current.json` moved; the pinned copy of the new version verified.
3. Hooks (`inspect`): dev, plugin = `current.json` → runs, `pin` is the version; plugin older → runs with
   `TRICKSTER_RELOAD`, and `guided-collab` adds the reload line once per session id (a second prompt: none); plugin
   newer → runs (`update-lock-race.md`); no `current.json` → refused naming `/trickster:update`; release channel, plugin older → refused
   as today; `fixLine` and the git-hooks lines name the version, never `vdev`.
4. Merge on dev (fake gh, as the dev-release tests): clean main checkout on main → pulled, fake claude called,
   `current.json` moved, last line names `/reload-plugins`; uncommitted change, other branch, a live lane lock naming
   the main checkout → merge and tag done, the skip line with its reason, `current.json` unchanged; an untracked
   file alone → updated. A fake claude that edits `.claude/settings.json` (the fallback) leaves the main checkout
   clean. Race: two updates at once → fake claude called once, the other prints the skip line.
5. `shim-run.js` with `"dev"` runs `pkg/v<current>/bin/trickster.js`; `update --latest` with nothing newer prints the
   newest line and changes nothing; a release project never takes a dev tag; a re-run of setup on the dev channel
   keeps `"dev"` and no `ref`; the "commit … in a PR" line only when a file changed.
6. Migration (`test/journeys/update.test.js`): a FORMAT 2 dev config migrates to FORMAT 3 with `"dev"` and the
   notice; a release config keeps its exact pin.
7. Fix #316 (`test/setup-install-part2.test.js`, fake `claude` that writes `installed_plugins.json`): a worktree
   `local` record is uninstalled with `--scope local`; a main `project` record on an older version beside a `local`
   one on the target is uninstalled with `--scope project` and settings stay clean; a fake whose uninstall does
   nothing → the FAIL line, exit 1, `trickster update` not run; one record already on the target → no uninstall; a
   user-scope record alone on the target → exit 0, no uninstall; a user record on the target beside an older main
   record → the main one uninstalled, the user one kept.

## Status

Spec agreed 27-11 (owner Q&A, one round of 4). Spec review 27-11 applied (7 findings: the CLI fallback's settings
edits, setup and the pin readers, the reload line's channel, the lane-lock busy check, the update lock, FORMAT 3 and
its migration, the tag source); the real run settles a `--scope local` marketplace beside the project one.
tests first: the commit "Tests first: #220 dev pin (failing)" (22 failing: 18 new in `test/dev-pin.test.js` and
`test/dev-pin-merge.test.js`, the format 3 journey, 3 rewritten in `update.test.js` and `setup-install-part3.test.js`).
Built 27-11: `hooks/pinned.js` (`devVersion`, the reload run), config FORMAT 3 and its `MIGRATIONS` step, `update.js`
(`"dev"`, `current.json` last, the PR line on changed bytes), `plugin-settings.js` (no ref on dev), `plugin-update.js`
(`--scope local`, the settings restored), `scripts/install/latest.js` (`update --latest`, the merge's update, the busy
checks, the update lock), the `guided-collab` reload line. Left for the real run: a `--scope local` marketplace beside
the project one, and this repository's own move to `"dev"` (after the merge, by the owner).
Fix #316 specced 28-11 (one Q&A round of 3): older records uninstalled, worktree records at every scope, final check;
tests first: d13f7cd; built 28-11 (`plugin-update.js`; the install-record fixtures of `test/helpers/dev-pin.js` and `test/setup-install-review.test.js` now hold a main record on the target).
