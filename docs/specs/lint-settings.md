<!-- template: spec v3 -->
# Lint settings: the line limit and the spec marker are the project's choice (#760)

Today `lintFile` (`scripts/checks/cheap-gates.js`) refuses every changed `.js`/`.md` over 260 lines and every
`docs/specs/*.md` without a spec mark, in every project, with no setting. This blocks a first install on an existing
project. Owner, 08-12: both are project settings, off unless the project turns them on; this repo keeps both on.

## Spec values

1. `lint.maxLines`: integer, 0 or more. Default 0 = no limit. Above 0: a `.js` or `.md` file over that many lines is
   refused, naming the file and the limit. This repo: 260.
2. `lint.specMarker`: boolean. Default `false`. `true`: a `docs/specs/*.md` file needs its template mark. This repo:
   `true`.
3. Each setting works alone. A bad type, a negative number or another key under `lint` is refused by the config check.
4. The exemptions stay while the limit is on: the root `CHANGELOG.md` has no limit; `docs/specs/trickster.md` is held to
   800, or to `lint.maxLines` when that is higher.
5. Readers, all through `lintFile`: the pre-commit lint (`staged-lint.js`, the checkout's config), the local merge
   gate (`merge-gate.js`) and the GitHub route's audit (`ci-merge.js`). Both gates read the base's config, so a PR
   cannot switch the lint off for its own merge. `trickster ship` and `trickster check` do not call `lintFile`.
6. Unchanged: the secret scan and every other gate; `doctor --audit` (its 800-line doc limit with
   `audit.longDocsExempt`, and the headings of marked docs).
7. Migration, config format 10: the step writes no key, so every existing project gets both off. `trickster update`
   prints a notice naming both keys and the old values (260, `true`), unless the config already has `lint`.

8. Since #1172 the limit is a ratchet: a file over it on the tip of the fetched `origin/<base>` (never the merge base)
   passes with no more lines than there. A new or renamed file, one that crosses the limit, or no such ref: refused.
   Pre-commit and the builder's end check read the configured base, both merge gates the PR's base.

## Touches

- `scripts/checks/cheap-gates.js` (`lintFile`), `scripts/checks/staged-lint.js`
- `scripts/ship/merge-gate.js`, `scripts/ship/ci-merge.js`
- `scripts/lib/config.js` (schema, default, FORMAT 10), `scripts/lib/migrations.js` (`to: 10`)
- `trickster.config.json` (pin chore, see Rollout), `docs/specs/trickster.md` ("## Config file")
- Old tests, rewritten (value 1, 2): `test/git-guard-lint.test.js`, `test/ship-merge-fixes.test.js`,
  `test/design-probe-lint.test.js`, `test/retro-intake-sizes.test.js` (they pass the settings; same checks)
- Old tests, rewritten (value 7): `test/check-profiles-migration.test.js`, `test/heavy-slots-config.test.js` (they
  pinned FORMAT 9)
- `test/helpers/ci-hosted.js` (a `config` option), `test/dev-config-format.test.js` (this repo keeps both on)

## Alternatives and non-goals

- Booleans for both: rejected, the number 260 would stay a literal another project cannot tune.
- A step that turns both on for existing projects: rejected, the surprise this fix removes would stay. The core cannot
  name this repo, so this repo's own config is edited by hand.
- Not here: a setting for the exemption paths, or removing the `docs/specs/trickster.md` path from the core; the
  `doctor --audit` 800-line limit.

## Design probe
Uncovered: a legacy project wanting the limit for new files only: not covered, the limit stays per changed file; follow-up if asked
General form: one `lint` block passed to the one `lintFile`; the next text lint is one more key there
Wins: a first install on an existing project is no longer blocked; later each project picks its own limit
Cost: one build, no new CI minutes; owner attention is one update notice
Changeability: a new lint rule goes in `lintFile` and its key in the config schema

## Rollout

Config format 10. This repo's `trickster.config.json` takes `"version": 10` and
`"lint": { "maxLines": 260, "specMarker": true }` in the pin chore after the release, as format 9 did: the pinned copy
refuses a key it does not know. `test/dev-config-format.test.js` allows one format behind until then, and fails a
format 10 config of this repo without both on. Between the merge and the chore this repo has no size or mark lint
once its pinned copy updates.

## Contract

`lintFile(file, text, lint, was)` returns the problems (`was()`: the file's lines on the base, value 8); `lint` is the loaded config's `lint`
(`{ maxLines, specMarker }`). No `lint` argument: no problems. `loadConfig(root).lint` always holds both keys.

## Test plan

- Rules (`test/git-guard-lint.test.js`): each setting alone, both off, a custom limit, the config check and defaults,
  migration `to: 10` (no key written, notice, an older config reads as off).
- Journeys: pre-commit lets long and unmarked files through with no `lint`, and refuses them when on; the local merge
  gate and the GitHub route's merge do the same (`test/ship-merge-fixes.test.js`).
- Secret scan: still refuses first (the existing test, with the lint on).

## Status

Built (config format 10). Next: this repo's pin chore turns both on. Open: none.
