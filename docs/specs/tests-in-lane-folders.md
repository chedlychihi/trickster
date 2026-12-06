<!-- template: spec -->
# Spec: this repo's tests in one folder per lane (story #667)

Feature: the 305 test files of this repo move from flat `test/`, `test/journeys/` and `test/tools/` into
  `test/<lane>/`, one folder per lane (docs, dashboard, codex, story, ship, merge, install, lib, unit). Each lane
  drops its file list from `command` and selects its tests with `testGlob` (story #438: `scripts/lanes/globs.js`,
  [workflow-simplify-part2](workflow-simplify-part2.md) "Fix 5", tests `test/lane-glob.test.js`). A new test file
  then edits no line of `trickster.config.json`. `test/helpers/` and `test/fixtures/` stay, shared.
Goal: a PR that edits `trickster.config.json` falls back to the 30-minute local gate (`ci-merge.js:43`).
  Every feature adds a test file and each lane names its files in `command`, so every PR edits the config: 0 of 7
  PRs took the fast route in one night, and parallel PRs conflict on the lane lines.
Who: the owner and every builder agent of this repo. Product code is not touched: `testGlob` exists.
Owner decisions (06-12, fixed): one folder per lane, `test/<lane>/**`; journeys and tools tests move into their
  lane's folder; two PRs (below), after the open PRs (#251-#255) merge. Replaces "a journey keeps
  its folder, takes a lane prefix" (`workflow-simplify-part2.md:24-26`, never built).

## Spec values

1. The map is generated, never typed. A lane's files are the `test/...` words of its `command` (`testParts`,
   `scripts/lanes/approval.js:27`); each goes to `test/<lane>/<basename>`. Read at `02be0556`: 305 files, each in
   exactly one lane; none in two, none missing, none unlisted. The script prints the full map; none is committed.

   | lane | files | folder | lane | files | folder |
   |---|---|---|---|---|---|
   | docs | 14 | `test/docs/` | install | 29 | `test/install/` |
   | dashboard | 34 | `test/dashboard/` | lib | 22 | `test/lib/` |
   | codex | 8 | `test/codex/` | unit | 101 | `test/unit/` |
   | story | 60 | `test/story/` | ship | 16 | `test/ship/` |
   | merge | 21 | `test/merge/` | total | 305 | |

2. Name clashes: 5 basenames exist both flat and in `test/journeys/`, each pair inside one lane: `merge-train`
   (merge), `picture-steps` and `planner` (unit), `story-branches` and `work-router` (story). The `journeys/` one
   becomes `<name>-journey.test.js`. The script stops on any other clash.
3. Config after the move: each of the 9 lanes has `command` = `node --test --test-timeout=300000` and
   `testGlob` = `test/<lane>/**/*.test.js`. `files` keep the source globs and `test/helpers/**` (a helper change
   selects every lane, as today); the test entries leave `files`, and `expandLane` adds the glob (`globs.js:33`),
   `plan.js` and `cache.js:61` see the same set. `npm test` (`test/**/*.test.js`) needs no change.
4. Requires: a flat test is one level deeper; `test/journeys/*` and `test/tools/*` keep their depth. The script
   rewrites in the flat tests `./helpers/` to `../helpers/`, `../scripts/` to `../../scripts/`, `../hooks/` to
   `../../hooks/`, and `ROOT = path.join(__dirname, "..")` (7 files) to `"..", ".."`. 30 files use `__dirname`.
5. Path text: the script applies the old-to-new map to tracked text outside `docs/specs/` and `CHANGELOG.md`: 165
   `scripts/` files (comments `Tests: test/x.test.js`), helpers, and 103 test files that name another test (as
   `retro-intake-sizes.test.js:14`). The 80 files in `docs/specs/` name test paths: they stay (history, a spec
   describes its day). Docs outside specs, skills, rules and agents name none.
6. The test that proves the new state (written first, fails today): `merge-train.test.js:96` asserts "every test
   file is named by a lane's command". It becomes: (a) every `*.test.js` under `test/`, outside `helpers/` and
   `fixtures/`, sits in `test/<lane>/` of a lane of the config; (b) no lane of this repo has a test path in
   `command`; (c) each lane's `testGlob` is its folder and each folder is a lane's.

## Fallback (the central question)

Answer: no, a PR that only adds `test/<lane>/new.test.js` no longer falls back. `route()` (`ci-merge.js:43`) sets
`fallback` for two reasons only: a diff path matching `^\.github\/` or `^trickster\.config\.json$`, or a diff that
cannot be read (`:39`); `ci-route.md:31-35` says the same. Neither holds. CI finds the file through `git ls-files`
(`globs.js:20`) and the lane's glob. Caveats:
- A file must be tracked (`git add`) before `trickster check` runs it; an untracked test is not run, silently.
- A PR that edits the config for any other reason still falls back (`route()` ignores that `prGate` keys select no
  lane, `ci-route-reuse.md:52`). Narrowing that is a follow-up, not this story.

## Why two PRs, and the transitional form (no code change)

The gate runs the BASE's lanes on the head's tree (`ci-route.md:37`, `merge-gate.js:157`) and counts audit findings
per path against the base's baselines (`merge-gate.js:116-125`). One PR that moves files and swaps the lanes would
run old paths that no longer exist (red, `approval.js:46`). So the base must already accept
the new layout. A lane takes `command` test names and `testGlob` together, but the names are dropped: `expandLane`
runs `testParts(command).head` plus the glob matches only (`globs.js:30-33`). `testGlob` may be a list, and a list
item with no wildcard is a valid glob (`config-workflow.js:5`). So the transitional lane needs no code:

    { "name": "ship", "command": "node --test --test-timeout=300000",
      "testGlob": ["test/ship-approvals.test.js", "...every old path of the lane...", "test/ship/**/*.test.js"],
      "files": ["scripts/ship/**", "test/ship/**", "test/helpers/**", "...as today, old test entries kept..."] }

Matching is over tracked files: the old paths now, the new folder after PR 2 (1 to 400 files,
`globs.js:21-23`; the union holds at least 1). Old entries stay in `files`, so the base selects the lane on either
path; `test/<lane>/**` is added so a moved file is covered too.

## PR 1: transitional config

- Content: the 9 lanes as above (script from the map); the 3 test-quality findings fixed (`journeys/setup`
  temp-not-removed x2, `journeys/state` and `phase3-stories` child-not-stopped), baseline emptied; nothing moves.
- Tests first (commit 1): (a) every lane has `testGlob` and no test path in `command`; (b) for every lane the
  expanded file set equals the old `command` set (parity: 305 files, none lost); (c) `test-quality.json` is `{}`.
- Its gate: the base is main's old config (approved); head tree unchanged, so old commands pass. It edits the
  config, so it falls back to the local gate (once, the last time).
- Approvals: the branch's own `trickster check` needs the 9 `testGlob` keys (`approval.js:35-36`) approved first.
  After the merge: the owner runs `trickster approve <lane>` for the 9 lanes (any order), once per clone. PR 2's
  gate needs them (it runs the base's lanes). Agents never approve; the gate prints the list (`merge-gate.js:175`).

## PR 2: the move

- Content: the script (scratchpad, never committed; re-run on a fresh main): `git mv` by the map, requires and
  path text rewritten, `-journey` renames, the 9 lanes cut to the final `testGlob` `test/<lane>/**/*.test.js` (the
  old paths leave `testGlob` and `files`), `test:tools` dropped from `package.json`.
- Tests first (commit 1): value 6 (a), (b), (c) (rewrites `merge-train.test.js:96`), red on the old layout; and a
  gate journey in a fake repo: base = PR 1's transitional lanes, head = moved tree, merge gate green.
- Its gate: the base's lanes find the moved files by `test/<lane>/**`; no audit finding (baseline empty).
- Approvals: the final `testGlob` text differs, so the same 9 approvals run once more after the
  merge (one more round; the price of two PRs). A later new test file needs no approval and no config edit.
- Then: one full `npm test`, and one with `TEMP`/`TMP` at an 8.3 path (CLAUDE.md), before the push.

## Touches (both PRs)

- Cache and reuse keys (`cache.js:58-97`) hold paths: each PR runs every lane cold once. Ubuntu: no case risk.
- Unchanged: `import.js:13` (`test/fixtures/`), `rule-churn.js:33` (basename), the pick of changed tests.
- Playbook line (orchestrator decided, owner confirms): a spec's test paths are those of its day.

## Test plan

- PR 1 and PR 2 tests as listed; `test/lane-glob.test.js` stays green, plus one case: a list of an exact path and a
  folder glob (`test/x/**/*.test.js`) selects both an old flat file and a nested one.

## Status

Spec written 06-12, owner answers in (two PRs, `-journey`, history stays); not built. Read at `02be0556`.
