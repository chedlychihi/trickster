<!-- template: spec -->
# Feature spec: the gates read the profile, parts 2 to 5 (stories #677, #612, #710)

The values (P, G, A, C, N, W), part 1, the migration, the limits and the open questions are in
`docs/specs/gates-read-profile.md`. Each part is one PR on the risky route, tests first, built only on a base that
holds the part before it.

## Spec values

### Part 2: the import map and `check --light` (#612)

- Values: A1, A2, A4, A5 without A5.3, A6 to A9, G1, G2 and the `check --light` row.
- Files: `scripts/lanes/import-map.js` (new, under 200 lines: `scan(text)`, `closure(root, tests)`,
  `affected(root, lanes, files)`), `scripts/lanes/plan.js` (`makePlan` gains `affected`, a lane may carry `only`),
  `scripts/lanes/check.js` (reads `profileAt`, runs `only`, prints A9), `scripts/lanes/cache.js` (`fileHash` calls
  `scan`; the subset builder of `runFileCachedLane` is shared), `scripts/ship/status.js` (`save` takes `affected`).
- Done when: on this repo a change to one leaf module under `scripts/lib/` runs fewer files than the lane holds,
  the block of A9 names each file and why, a `quick` choice on the GitHub route runs no lane, and
  `trickster check` with no flag runs exactly what it runs today.
- First real run: the last ten merged PRs replayed with `check --light` in a scratch worktree; the printed counts
  go in the PR body. A lane that never narrows is listed there with its cause.

### Part 3: `ship` follows the profile

- Values: the `ship` row, A7's reuse.
- Files: `scripts/ship/ship.js` (the GitHub branch runs the light check when the knob is not `none`, inside a
  heavy slot as the local route does; `unapproved` also stops the GitHub route when lanes will run),
  `scripts/ship/status.js` (the same-head read of `affected`).
- Done when: on the GitHub route `ship` after a green `check --light` at the same head starts no lane and says
  `Reused green check of <sha>`; a new commit runs the affected files before the push; `quick` pushes after the
  cheap gates as today; a red file stops the ship with nothing pushed.

### Part 4: the review knob and the local route's `strict`

- Values: G3, the `merge` row's local cell, W2.
- Files: `scripts/story/cards.js` (`chainOf` reads the story's profile: `none` gives `builder`, `risky` the risky
  chain), `scripts/hooks/agent-gates.js` (the `approved` fact needs both verdicts when `review` is `risky`),
  `scripts/ship/merge-gate.js` (the plan is every lane under `strict`), `scripts/lanes/check.js` (`full` on the
  local route plans every lane, reuse as today).
- Done when: a story routed normal whose branch touches a risky path gets no `approved` fact from the
  card-reviewer alone; under `strict` on the local route the gate names every lane; under `quick` a card brief
  lists no reviewer and the train still refuses that story without the hook's `approved` fact.

### Part 5: shared files and the cache (#710)

- Values: A5.3, A3.
- Files: `scripts/lanes/import-map.js` (the cache read and write under `withLock`; the shared-file rule),
  `scripts/lanes/plan.js` (a shared JS file no longer selects a lane by its glob alone).
- Done when: on this repo an edit to one file under `test/helpers/` selects only the lanes with a test that reaches
  it, each in full, and the others are printed as `not selected`; a second `check --light` with no file changed
  scans no file; deleting `import-map.json` changes no result.
- The cache is built only if part 2's map takes more than 2 seconds on this repo; else A3 is dropped and Status
  says so.

## Test plan

Fake gh, temp projects with spaces and non-ASCII letters, every child stopped by its test. (guard) passes today.

Part 2, `test/import-map.test.js` (rules, lane unit) and `test/journeys/affected-check.test.js` (lane unit):

1. `scan`: each form of A2 (a) gives its edge; a package or `node:` name gives none.
2. `scan`: `path.join(ROOT, "scripts", "lib", "x.js")` and `"bin/cli.js"` give path edges only when the file is
   tracked; `path.join(ROOT, "scripts", ...parts)` gives a folder edge; `require(name)` marks `opaque`.
3. `closure`: a cycle ends; a missing file is skipped; a path outside the repository is ignored.
4. A5.1: a changed test file runs alone in its lane, why `changed`.
5. A5.2: one importer of two runs; no importer runs the lane in full; more than half runs it in full (`wide`).
6. A5.4 and A5.5: a `.json`, a `.md`, the config and an unowned file select what they select today (guard).
7. A5.6: a lane with an npm command runs in full. A4: a test that reaches an `opaque` file always runs.
8. A6: the narrowed command and `args` equal the head plus the files; an unapproved lane is red before it runs.
9. A7: a narrowed green certifies the head, saves no lane green, and the local merge gate runs that lane again.
10. A8: a map that throws or passes 20 seconds prints the line and runs the lanes in full.
11. A9: the block names the counts, each file with its reason, and `+ <n> more` past 20.
12. G1: `check`, `check --lane`, `check --all` and `check --no-post` run what they run today (guard).
13. `quick` on the GitHub route: no lane, the cheap gates and the audit still refuse a bad change.
14. Race: a file changes while the lanes run: `check source changed while running`, nothing saved (guard).

Part 3, `test/gates-read-profile-ship.test.js` (lane ship):

1. GitHub route, `standard`: `ship` runs the affected files before the push; a red one pushes nothing.
2. The same head after a green `check --light`: no lane starts; the push happens.
3. The profile or the file list changed since that green: the lanes run again.
4. `quick`: the cheap gates only, as today (the old test, kept for `quick`).
5. Refused: an unapproved lane on the GitHub route stops the ship before the push when lanes will run.
6. Local route: `ship` posts the status after a narrowed green; `merge` still runs the lanes in full.

Part 4, `test/gates-read-profile-review.test.js` (lane story):

1. `chainOf`: `none` gives `builder`; `one` today's chain by route (guard); `risky` the risky chain.
2. The hook: under `risky` the card-reviewer's APPROVED alone writes no `approved` fact; with the
   security-reviewer's at the same sha it does.
3. Local route, `strict`: the merge gate plans every lane and reuses the greens saved in full.
4. Local route, `standard`: the gate plans the selected lanes in full (guard).
5. The train refuses a `quick` story without the hook's `approved` fact (guard).

Part 5, `test/import-map-shared.test.js` (lane unit):

1. A helper two lanes match, imported by tests of one: that lane in full, the other `not selected`.
2. A helper no test imports: no lane from it; an otherwise empty plan takes the fallback lane, as today.
3. A non-JS file under the helpers folder keeps today's rule (guard).
4. The cache: an unchanged file is not read again; a changed one is; a new file in a folder edge is found.
5. Bad JSON or another `v`: built again, no error. Two checks at once: one valid file, no lost entry.
6. Cleanup: an entry of a deleted file is gone after the next write.

## Failure modes (all parts)

- The map misses an edge (a path built from variables only): a test that should run does not, here. CI and the
  local merge gate run the lane in full on the same PR; the nightly runs everything.
- The map cannot be built: A8, lanes in full. A corrupt cache: built again.
- `profile.json` unreadable: the command stops with the file's error, as b1; it never falls back to a looser profile.
- The base moves during a merge: `upToDate` already refuses; the profile is worked out again on the next run.
- A narrowed green then a stricter profile at the same head: file lists or profile differ, so it runs again (A7).
- The second CI run never starts under `strict`: the 2 minute refusal names the key; C3's PR is the way out.

## Known limits (all parts)

- A test that starts the CLI reaches every file the CLI loads, so such lanes often run in full (`wide`). The gain
  is on test files, helpers and leaf modules; A9's numbers show it per run.
- A test in a lane the globs do not select is not run here even when it imports the changed file (as today).
- A file read with `fs.readFileSync` is not an edge; non-JS files keep the glob rule (#372 stays open).
- Displays (`dashboard/prs.js`, `needs-you.js`) read the base's list: under `strict` they may show a red second
  run as not blocking; the merge decides (`required-ci-run.md` A7).
- Nobody is told when the nightly run is red (its reader is its own story).
- Until #712 lands, a risky path missing from the list forces nothing; both read the same list.
- A fallback PR under `strict` is proven on this PC's system only (the local gate), as every fallback PR today.

## Alternatives and non-goals (all parts)

- A second list of strict paths: refused by the owner ("one list, not a second").
- A route-to-profile key (tiny gives `quick`): a card's `## Files` is agent text; only the owner loosens.
- The map also adding tests from lanes the globs do not select: correct, but most tests start the CLI and reach
  every script, so nearly every lane would run. A known limit instead.
- A parser (an added dependency) or coverage traces from a test run: a regex scan, as `fileHash` already has.
- A coverage-based map recorded by CI: more exact; a later story once A9's numbers show the need.

## Design probe (all parts)

- Uncovered: edges built from variables; tests in unselected lanes; files read as data; the nightly's reader.
- General form: one function gives the profile to every gate; one list forces `strict`; one map narrows a lane.
- Wins: now, a risky diff needs both systems and the security review whatever was chosen; a helper or test edit
  stops running nine lanes. Later, #611 and #700 reuse the per-file lists of A7.
- Cost: about 80 code lines for part 1 and 250 for the map, with five risky-route reviews. No format step.
- Changeability: each knob is a config value judged by the base; the map is one module behind `makePlan`.

## Status

06-12: specced with the main file. Nothing built. Next: part 1 (main file), then part 2's failing tests.
