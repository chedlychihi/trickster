<!-- template: spec -->
# Feature spec: the gates read the profile, test rows of parts 1b to 5 (stories #677, #612, #710)

Values: `docs/specs/gates-read-profile.md` (P, D, G, C, R) and `docs/specs/gates-read-profile-parts.md` (A, the
parts). Part 1a's rows are in the main file.

## Spec values

None of its own: each row below names the value it holds.

## Test plan

Fake gh, fake clock, temp projects with spaces and non-ASCII letters, every child stopped by its test; no real
`gh`, no server. (guard) passes today. A new test file joins its lane's `command` and `files` in the same commit.

Part 1b, `test/gates-read-profile-ci.test.js` (lane merge) and rows in `test/check-profiles-config.test.js`:

1. C2: no stored `strict.ci.required` gives both systems; with only `strict.ci.runs: ["linux"]` stored the
   config loads and `required` is `["linux"]`; a stored `["linux"]` is kept.
2. C2: every config the format allowed before still loads (the old valid fixtures, guard).
3. C1: merge, GitHub route, a diff under `scripts/hooks/`, security approved: waits for both names and merges
   when both are green.
4. C3: the second run red: refused, the text ends `(strict: prGate.profiles.strict.ci.required)`.
5. C3: the second run never starts: the 2 minute refusal, with the same ending.
6. C1: `standard`, the second run red: the merge goes on (guard).
7. C3: a fallback PR that stores one system merges with the second run red.
8. C1: an empty `strict.ci.required` waits for the base's list only.
9. C1: the wait for both runs ends at `ciWaitMinutes` with today's text.
10. The local train and the dev channel pass the same list. GitHub train: with a `strict` member the train PR waits
    for both names and a red second run refuses with C3's ending; with no `strict` member the second run red merges; a
    split half without the `strict` member requires the base's list only (`train-github.js` `certify`, `stillOurs`, the
    merged proof).
11. Update note: a stored value naming fewer systems than `runs` prints the note once; equal lists print
    nothing; the config file is not rewritten.

Part 2a, `test/import-map.test.js` (rules, lane unit) and `test/journeys/affected-check.test.js` (lane unit):

1. `scan`: each form of A2 (a) gives its edge; a package or `node:` name gives none.
2. `scan`: `path.join(ROOT, "scripts", "lib", "x.js")` and `"bin/cli.js"` give path edges only when the file is
   tracked; `path.join(ROOT, "scripts", ...parts)` gives a folder edge.
3. `scan`: a template literal with `${` after a literal folder run gives a folder edge; one without `${` is a
   literal (A2 c).
4. `scan`: `["bin", "scripts", "hooks"]` gives three folder edges; an array naming no tracked folder gives none.
5. `scan`: `require(name)` marks `opaque`; `path.join(ROOT, part)` gives no edge (the known limit, held by a row).
6. `fileHash`: for every test file of this repository the new edges contain every edge the old `REQUIRE` found.
7. `closure`: a cycle ends; a missing file is skipped; a path outside the repository is ignored.
8. A5.1: a changed test file is planned alone in its lane, why `changed`.
9. A5.2: one importer of two is planned; no importer plans the lane in full; more than half plans it in full.
10. A5.4 and A5.5: a `.json`, a `.md`, the config and an unowned file select what they select today (guard).
11. A5.6: a lane with an npm command is planned in full. A4: a test that reaches an `opaque` file is planned.
12. A8: an injected clock past 20 seconds between two files, and a scan that throws: the line, lanes in full.
13. A9: the block names the counts (the header's sum equals the lanes' sums), each file with its reason,
    `+ <n> more` past 20, and `(plan only: the lanes run in full)`.
14. Plan only: with the block printed, the lanes that run and their commands equal today's (guard).

Part 2b, rows in `test/unit/affected-check.test.js` and `test/unit/import-map.test.js`:

1. A6: the narrowed command and `args` equal the head plus the files; an unapproved lane is red before it runs.
2. A7, `remember`: a narrowed green lane is not saved when it ends; a lane run in full in the same run is.
3. A7, the final save: the entry holds `narrowed: true`, `complete: false`, `affected`, and only the full lanes.
4. A7: no status is posted after a narrowed green, by `check --light` or by `ship`; a run in full posts (guard).
5. A7: a red at the head (`invalidate`) and `uncertify` each clear a narrowed green; a narrowed save keeps the
   head's full certificate. No review gate row: since #715 the GitHub route never reads `greensOf`.
6. A7: `findGreens`, `reusable` and the local merge gate do not count a narrowed entry: the lane runs again.
7. A7: a partial save (`old` path) at the same head keeps `affected`.
8. G1: `check`, `check --lane`, `check --all` and `check --no-post` run what they run today (guard).
9. G2: on the local route `affected` runs the selected lanes in full and saves them as today (guard).
10. `quick` on the GitHub route: no lane, a narrowed entry, the cheap gates and the audit still refuse a bad change.
11. Race: a file changes while the lanes run: `check source changed while running`, nothing saved (guard).
12. A2 f: a path joined or resolved from `__dirname` gives its file or folder edge from the file's folder.
13. A2 e: a nested non-literal `require(a(b(c)))` marks the file `opaque`.
14. A2 a: `index.js` is resolved before a `.cjs` or `.mjs` beside the folder.
15. G2: `check --light --no-post` on the GitHub route runs the affected files, saves nothing and posts nothing.
16. P5: a checkout config that names another base branch on the GitHub route narrows nothing.

Part 3, `test/gates-read-profile-ship.test.js` (lane ship):

1. GitHub route, `standard`: `ship` runs the affected files before the push; a red one pushes nothing.
2. The same head after a green `check --light`: no lane starts; the push happens.
3. The profile or the file list changed since that green: the lanes run again.
4. `quick`: the cheap gates only, as today (the old test, kept for `quick`).
5. Refused: an unapproved lane on the GitHub route stops the ship before the push when lanes will run.
6. Local route: `ship` runs the selected lanes in full and posts the status (guard).

Part 4, `test/gates-read-profile-review.test.js` (lane story):

1. `chainOf`: `none` gives `builder`; `one` today's chain by route (guard); `risky` the risky chain.
2. The hook: a story routed normal with a risky file on its branch: the card-reviewer's APPROVED alone writes no
   `approved` fact; with the security-reviewer's at the same sha it does.
3. The hook: the branch's diff cannot be read, or git passes 5 seconds: treated as `strict`.
4. Local route, `strict`: the merge gate plans every lane and reuses the greens saved in full.
5. Local route, `standard`: the gate plans the selected lanes in full (guard).
6. The train refuses a `quick` story without the hook's `approved` fact (guard).

Part 5, `test/import-map-shared.test.js` (lane unit):

1. A helper two lanes match, imported by tests of one: that lane in full, the other `not selected`.
2. A helper no test imports: no lane from it; an otherwise empty plan takes the fallback lane, as today.
3. A non-JS file under the helpers folder keeps today's rule (guard).
4. Only if A3 is built: an unchanged file is not read again; a changed one is; a new file in a folder edge is
   found; bad JSON or another `v` is built again; two checks at once leave one valid file; an entry of a deleted
   file is gone after the next write.

## Status

06-12: written with spec review 1. Nothing built. Next: part 1a's rows (main file).
