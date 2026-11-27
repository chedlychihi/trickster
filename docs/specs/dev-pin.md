<!-- template: spec -->
# Feature spec: the dev pin, no pin PRs on the dev channel (story #220)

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
  3. The main checkout is busy (not on the base branch, uncommitted tracked changes, or another session holds the
     check lock): the merge and the tag stand; one line `Update skipped: <reason>; run /trickster:update`; the next
     session start retries.
  4. Session start and `/sync` (skill `sync` step 5) in any dev-channel clone: a dev tag newer than `current.json`
     → `trickster update --latest` without asking; one line `Updated to <version>: type /reload-plugins`.
  5. Until `/reload-plugins`, the loaded plugin is older than `current.json`: the hooks run the pinned copy and print
     once per session `trickster <new> is installed: type /reload-plugins`; nothing is refused for it.
Who can do what: only `trickster merge` (the main conversation) and the user's session start update; agents never
  run `update`. A release project is never offered a dev tag (`update.js:84` unchanged).
Created / changed: `<state>/pkg/current.json` (`{ "version", "at" }`, local, never committed); the config value
  `"dev"`; `.claude/settings.json` without `ref` on the dev channel; `update --latest`; text in skills `sync`,
  `update`, `orchestrate` and spec `setup-install.md` (part 3, flow 6).
Ends / cleanup: older `pkg/v*` copies stay as today (`project-cleanup` removes them); a failed update restores its
  backup as today.
Settings: none new; `channel` decides (`"dev"` or `"release"`).
After: none. Not included: the release channel; Codex clones (they read the main checkout's pinned copy as today).
Open questions: none (owner answers 27-11).

## Spec values

- Config: `trickster` is an exact version or `"dev"`; `"dev"` only with `channel: "dev"`, else the config check
  refuses: `"trickster": "dev" needs "channel": "dev"`.
- `current.json`: `<state>/pkg/current.json`, `{ "version": "<x.y.z-dev.N>", "at": "<ISO>" }`, written last by every
  update of a dev-channel project; read wherever the pin is read (`hooks/pinned.js` `inspect`, `shim-run.js`,
  `update.js` `from`, `dev-version.js` `newestFor`, `doctor`).
- No `current.json` with `"dev"`: the hooks refuse `no dev version is installed in this clone: type
  /trickster:update`; `/trickster:update` installs the newest dev tag.
- The update's config write: `next.trickster = raw.channel === "dev" ? "dev" : VERSION`; a second update to a newer
  dev tag leaves the config and `.claude/settings.json` byte for byte unchanged.
- Settings ref (owner 27-11, "No ref on dev"): on `channel: "dev"`, `prepareSettings` removes `ref` from the
  trickster marketplace source; `marketplace add` in the fallback uses `--scope local` so no committed file
  changes; `update.js`'s check that the plugin's files equal the tag holds unchanged.
- When (owner 27-11, "Merge + session start"): `trickster merge` after the tag; session start and `/sync` through
  `trickster update --latest`, without asking.
- Busy main (owner 27-11, "Merge, skip the update"): reasons, word for word: `the main checkout is on <branch>, not
  <base>`, `the main checkout has uncommitted changes`, `another session holds the check lock`. Untracked files do
  not count as changes.
- Until reload (owner 27-11, "Warn, don't refuse"): dev channel, plugin version < `current.json` version (semver,
  `compareVersions`) → run the pinned copy, warn once per session; plugin newer than `current.json` → refused as
  today (`versions differ: …`, type /trickster:update); release channel → strict as today.
- `update --latest`: the newest tag for the project's channel (`newestFor`); none newer → `On trickster <version>,
  the newest.` and exit 0; a release project behaves as today (releases only).

## Test plan

`test/dev-pin.test.js` (journeys; fake `claude` and a local tag repository as `test/setup-install-part2.test.js`),
temp folders with spaces and non-ASCII letters:
1. Config check: `"dev"` with `channel: "dev"` valid; with `channel: "release"` refused with the Spec values text.
2. First update of a dev project: config `trickster` becomes `"dev"`, `.claude/settings.json` loses `ref`,
   `current.json` holds the version; a second update to a newer tag: config and settings unchanged byte for byte,
   `current.json` moved; the pinned copy of the new version verified.
3. Hooks (`inspect`): dev, plugin = `current.json` → runs; plugin older → runs and warns `/reload-plugins` once;
   plugin newer → refused; no `current.json` → refused naming `/trickster:update`; release channel, plugin older →
   refused as today.
4. Merge on dev (fake gh, as the dev-release tests): clean main checkout on main → pulled, fake claude called,
   `current.json` moved, last line names `/reload-plugins`; uncommitted change, other branch, check lock held → merge
   and tag done, the skip line with its reason, `current.json` unchanged; an untracked file alone → updated.
5. `shim-run.js` with `"dev"` runs `pkg/v<current>/bin/trickster.js`; `update --latest` with nothing newer prints the
   newest line and changes nothing; a release project never takes a dev tag.

## Status

Spec agreed 27-11 (owner Q&A, one round of 4).
