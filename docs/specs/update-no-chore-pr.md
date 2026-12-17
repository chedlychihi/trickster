<!-- template: spec v3 -->
# Updates without a chore PR (#846)

Feature: a project's committed config says only which channel it follows and the oldest version it still works with;
  the exact version lives in each clone; a session start moves the clone by itself; no update needs a PR.
Goal: a stable-channel project today takes a chore PR (config pin, marketplace `ref`, CI workflow pin, its check, CI,
  merge) for every trickster version. After this story an update is a local act: the clone moves, no committed file
  changes, no PR. Extends the dev pin (`docs/specs/dev-pin.md`) to every channel; supersedes #845.
Who: owners and collaborators of any trickster project; every clone's session start; `trickster update`.
Comparable tools: rustup (`rust-toolchain.toml` names a channel, the machine holds the exact toolchain), Renovate and
  Dependabot (pin PRs: what this drops), npm ranges (a floor, newest within it). Taken: channel and floor committed,
  exact version local, within-major automatic.
Flow:
  1. Session start runs `trickster update --latest` (skill `sync` step 5, hooks). It lists the source's tags, applies the
     policy (Spec value 1) and, for a take, moves the clone through `update --from-chat` and the new plugin's
     `update --to <v> --auto`. One line: `Updated to <v>: type /reload-plugins`.
  2. `update --auto` is unattended: it refuses before changing anything when a config or state format migration would
     run: `needs the owner: <what>; run /trickster:update`, exit 0. The owner's `/trickster:update` runs the same
     update without `--auto`.
  3. A new major is never taken by session start: one line `needs the owner: trickster <v> is a new major; run
     /trickster:update --from-chat <v>`.
  4. A clone below `minVersion` is refused by the hooks until it updates (Spec value 5).
  5. The CI workflow reads `channel` and `minVersion` at run time and fetches the matching tag (Spec value 3).
  6. `update --rollback` puts the previous saved copy back (Spec value 4).
Who can do what: only `trickster update` (owner, or session start for within-major takes) changes a clone's version;
  agents never run it. A format migration or a major needs the owner. A moved tag, a copy that differs from its tag
  and a failed verification refuse as today.
Created / changed: config keys `channel` (`stable` or `dev`), `minVersion`, optional `pin`; config format step 15 (the
  next free number after main's top 13: if #813 lands first the build takes the next free one, the tests read the step
  by `to > 13`); `<state>/pkg/current.json` gains `previous`; `.claude/settings.json` marketplace `ref` is a branch;
  `.github/workflows/trickster-ci.yml` becomes one fixed text; `update --auto`, `update --rollback`; text in skills
  `sync`, `update`, `setup`, specs `dev-pin.md`, `setup-install.md`, `ci-route.md`.
Ends / cleanup: older `pkg/v*` copies stay (`project-cleanup`); rollback keeps the copy it leaves.
Settings: `channel` (default `stable`), `minVersion` (default none), `pin` (default none).
Notifications: the session-start lines above; the migration's notice.
Reuse: extends `update.js` (verify, backup, migrate), `latest.js` (`--latest`), `plugin-update.js`, `newestFor` and
  `compareVersions` (`dev-version.js`), `prepareSettings`, `ci-workflow.js`, the dev pin's `current.json` and
  `hooks/pinned.js` `devVersion`.
Not included: Codex clones (read the main checkout's copy as today); an exact version per commit (the CI log records the
  version it ran); a network fetch in the hooks; a downgrade by plain update.
Open questions: none (owner decisions 09-12).

## Spec values

1. Policy, `pickUpdate(channel, current, tags)` in `scripts/lib/dev-version.js` returns `{ auto, ask }`. `stable`:
   `auto` is the newest release tag above `current` with the same major (patch and minor); `ask` is
   `{ version, why: "major" }` for the newest release tag of a higher major, else null. `dev`: `auto` is the newest
   `-dev.` tag above `current`; `ask` null. Dev tags are never offered to `stable`. No newer tag: `{ auto: null, ask: null }`.
2. Config: `channel` is `stable` or `dev`; the old value `release` stays accepted (read as `stable`, rewritten by the
   migration). `minVersion` is an exact version number, optional. `trickster` is no longer required; a config that
   still has it is valid until migrated. `pin` is an optional exact version (never `"dev"`).
3. CI workflow: one fixed text. `generate()` takes no commit; its text is the same for every version. It reads
   `channel` and `minVersion` from `trickster.config.json`, runs `git ls-remote --tags` on the trickster source, picks
   the newest tag the channel allows that is not below `minVersion` (the `pin`, when set, wins), checks out that tag, and
   verifies `git rev-parse HEAD` equals the tag's commit. The run log prints the version and commit it used. `update` never
   rewrites the workflow; a project on the old pinned file gets the thin one in the migration's PR.
4. Kept: the tag's commit check (a moved tag is refused naming both SHAs), the copy's SHA check, backup and restore, lane
   approvals after a changed command (`trickster approve`), no edit of the pinned copy. Rollback:
   `current.json` is `{ version, at, previous }`; `trickster update --rollback` verifies the copy of `previous`
   (SHA record), writes it as `version` with the old one as `previous`, changes no committed file, and prints
   `Rolled back to <v>: type /reload-plugins`. No previous copy: `no previous copy to roll back to`, exit 1, nothing changed.
5. Floor: the hooks (`pinned.js` `inspect`) take the clone's version from `current.json` on every channel; a version below
   `minVersion` is a problem: `trickster <v> is below minVersion <m>: type /trickster:update`. With no `current.json`
   and no `pin`: `no version is installed in this clone: type /trickster:update`. `minVersion` moves only by a migration
   PR that changes the config or state format incompatibly.
6. Migration (format step, `scripts/lib/migrations.js`): a release config's `trickster: "<v>"` becomes `channel: "stable"`
   and `minVersion: "<v>"`, `trickster` removed; a dev config loses `trickster: "dev"`, keeps `channel: "dev"`, gets no
   `minVersion`. It adds no `pin`. Notice: `the config holds channel and minVersion now (floor <v>); updates take no PR any more`.
   The update that runs it prints the PR line once (config, settings, workflow); every later update prints none.
7. Marketplace ref: `prepareSettings` writes `ref: "stable"` for `stable` (and `release`), `ref: "main"` for `dev`; never a
   version ref. The claude CLI steps (`plugin-update.js`) add the marketplace without `#v<version>`.
8. Exact pin kept as an option: a config with `pin: "<v>"` makes `update` rewrite `pin` and print the PR line (the
   workflow takes the `pin` tag). Default: no pin.
9. `update --auto`: same as `update` plus the owner-ask of flow 2; it passes when the config version and the state's
   `format.json` already equal this package's format. `--latest` hands `--auto` to the new plugin's update.
10. Offline or a missing tag: `update --latest` prints `Update skipped: <reason>; run /trickster:update` and exits 0; the
    clone stays as it is. A plain `update` of a missing tag still fails with exit 1.
11. Format number: the step's `to` is the next free number after main's top at build time (15 when main is on 14, after #813 took 14), and
    `config.js` `FORMAT` moves with it.
12. Edge cases. Offline or tag missing: Spec value 10. Two clones: each moves itself at its own session start; the
    committed files never differ between them. CI before the first update: the old pinned workflow runs as it did; after
    the migration PR the thin one runs. Downgrade: a plain update never goes back (as today); only `--rollback`, to the
    saved previous copy. A release project with an exact pin: Spec value 6 (one last PR, then none). A dev project:
    the same, with no floor. A `pin` project: Spec value 8. A clone below `minVersion` with no network: refused by
    the hooks, `/trickster:update` needs the source. The moved-tag and failed-copy refusals of Spec value 4 hold on
    every path, `--auto` and `--latest` included.

## Touches
**Files and callers**: new `docs/specs/update-no-chore-pr.md`, `docs/changes/846-update-no-chore-pr.md`; changed
`scripts/lib/config.js`, `scripts/lib/migrations.js`, `scripts/lib/dev-version.js`, `scripts/install/update.js`,
`scripts/install/latest.js`, `scripts/install/plugin-update.js`, `scripts/install/plugin-settings.js`,
`scripts/install/ci-workflow.js`, `scripts/install/ci-file.js`, `scripts/install/setup.js`,
`scripts/install/shim-run.js`, `hooks/pinned.js`, `scripts/lib/git-hooks.js`, `bin/trickster.js`, `skills/sync/SKILL.md`,
`skills/update/SKILL.md`, `skills/setup/SKILL.md`, `docs/specs/dev-pin.md`, `docs/specs/setup-install.md`,
`docs/specs/ci-route.md`; this repo's `trickster.config.json` and `.claude/settings.json` (migrated in the same PR);
tests `test/install/update-no-pr-config.test.js`, `test/install/update-no-pr-update.test.js`,
`test/install/update-no-pr-session.test.js`, `test/helpers/update-no-pr.js`.
**Old tests**: tests that expect `trickster` in a written config, a `ref: v<version>` marketplace, a pin commit in the
workflow or `release` as the only non-dev channel: `test/dev-pin.test.js`, `test/dev-pin-merge.test.js`,
`test/ci-route-setup.test.js`, `test/journeys/update*.test.js`, `test/setup-install*.test.js`; a miss is named in the hand-off.
**Lanes**: install, lib (the new tests sit in `test/install/`, already in the install lane).
**Build items**: 1 (config, migration, policy), 2 (update, rollback, `--auto`), 3 (settings, workflow, hooks, docs).
**Built files, added after the build** (every file the branch changes that is not named above): `scripts/dashboard/self-update.js`,
`scripts/install/ci-workflow-legacy.js`, `scripts/install/trickster-ci.template.yml`, `scripts/install/update-parts.js`,
`scripts/ship/ci-workflow.js` (also declared by #705: whoever lands second merges), `test/helpers/ci-flow.js`,
`test/helpers/dev-pin.js`, `test/dev-pin-rewrite.test.js` (also declared by #705), `test/journeys/setup.test.js`,
`test/journeys/update.test.js`, `test/setup-install-part2.test.js`, `test/setup-install-part3.test.js`,
`test/setup-install-review.test.js`, `test/dev-config-format.test.js`, `test/dev-pin.test.js`, `test/dev-pin-merge.test.js`, `test/ci-route-setup.test.js`.
**In flight**: #813 (also moves the config format).

## Alternatives and non-goals
Keeping an exact pin by default: refused, it is the chore PR. A version range in the config: refused, `minVersion` plus
channel is enough. A ref per version in the marketplace: refused, it forces a settings PR. A network check in the hooks:
refused, the hooks stay offline; a floor needs `current.json` only.

## Design probe
Uncovered: two clones on different versions (each updates itself, Spec value 1); CI before the first update (old pinned file, Spec value 3).
General form: the dev pin's `current.json` and `devVersion` become the one clone-version store for every channel.
Wins: no pin PR, no CI re-run per version; later a rollback and a floor are the same two files.
Cost: one CI run and review fewer per version; the owner is asked only for a major or a format migration.
Changeability: the one place is `pickUpdate` plus the format step; a new channel is a new branch name, not code.

## Rollout
The first `trickster update` after this ships migrates once and prints one last chore PR (config, settings, thin
workflow). Until a clone updates, its old pinned workflow keeps working. A clone on a plugin without this feature refuses
the new config format by its own check (`update trickster`).

## Contract
Config keys `channel` (`stable` | `dev`), `minVersion`, `pin`; commands `trickster update [--auto] [--rollback]
[--latest] [--source <repo>]`; `<state>/pkg/current.json` `{ version, at, previous }`; marketplace `ref` `stable` or `main`;
lines `needs the owner: ...`, `Update skipped: ...`, `Rolled back to <v>`.

## Test plan
`test/install/update-no-pr-config.test.js` (unit):
  1. config check accepts channel `stable` and `minVersion` with no `trickster`; refuses a `minVersion` and a `pin` that
     are no version.
  2. the migration: release pin to `stable` and `minVersion`, no channel the same, dev drops `"dev"`, no floor; `FORMAT`
     moves with it and its notice names `minVersion`.
  3. `prepareSettings` writes ref `stable` for stable and release, `main` for dev.
  4. the workflow is the same text for any commit, holds none, reads channel and `minVersion`, lists tags, checks the commit.
  5. `pickUpdate`: same-major newest, never a dev tag, a major asks, only a major takes nothing, dev newest, nothing newer.
`test/install/update-no-pr-update.test.js` (journey):
  6. the first update of an exact pin migrates once and prints the PR line; the next update changes no committed file.
  7. an optional `pin` rewrites the pin and prints the PR line.
  8. `update --auto` proceeds in the same format, asks the owner before a format migration and changes nothing.
  9. `update --rollback` returns to the previous copy with no committed change; with none it refuses.
`test/install/update-no-pr-session.test.js` (journey, fake tag repo and fake claude):
  10. session start takes the newest same-major tag, hands `--auto`, sets the ref to the branch.
  11. a new major asks the owner and runs nothing; an unreachable source skips with one line, exit 0.
  12. the hooks read `current.json` on the stable channel; a clone below `minVersion` is refused.
Not tested by a fixture (checked by hand in the build's one real run): the thin workflow on a real GitHub runner.

## Status
Built (branch `feature/a-846-update-no-chore-pr`): format step 15, `pickUpdate`, `update --auto` and `--rollback`, `current.json`
`previous`, the hooks' floor, the settings ref as a branch, the fixed workflow (`scripts/install/trickster-ci.template.yml`; the
old pinned text stays in `ci-workflow-legacy.js` only to recognise an old file), docs and skills. Owner decisions 09-12: the old
channel `release` loads as `stable`; a dev project gets no floor. Not run by a fixture: the thin workflow on a real runner, and the
`stable` branch of the trickster repository, which the release step must move to each release tag. A `--auto` update writes no
committed file (settings, config and workflow are the owner's update). Old tests changed: see the hand-off.

Lows built in #872 (branch `fix/a-872-update-lows`): `rollbackNow` refuses a `state.dir` outside the project (`isInside`); `cacheDiffers` checks the plugin cache copy against the tag before it runs and fails closed; `pickNote` in `ci-merge.js` prints a note for a PR that changes `pin`, `minVersion` or `channel`. A cache copy that differs only in line endings passes (`differences` ignores them).

Fix round 1 (security review). This repo's `trickster.config.json` stays at format 12 on purpose: the installed pinned copy
(0.1.4-dev.219) reads format 13, so its pre-commit hook refuses a format 15 config, and the pinned copy is never edited nor a
hook bypassed. The migration was run on the file and is clean (version and the `trickster` key only). So
`test/dev-config-format.test.js` allows up to two formats behind while the pinned copy cannot read the newest; the first
`trickster update` after the merge migrates the file. The workflow reads `channel`, `minVersion` and `pin` from the PR's base
commit (`BASE_SHA`), so a PR cannot pick the version that judges it. `--auto` writes no committed file on any path: the
marketplace ref, ASK/DENY rules and REPAIRS in `.claude/settings.json`, the config, the workflow and a created playbook
(`updateFromChat`, the `goBack` branch). `--rollback` refuses a `previous` that is no version number; the hooks refuse a
`minVersion` they cannot compare (a prerelease such as `1.0.0-rc.1`). Follow-up, not done: `plugin-update.js` `defaultUpdate`
verifies the plugin cache copy with `tagCommit` before it spawns it (security LOW 2).
