<!-- template: spec -->
# Feature spec: the gates read the profile, the later parts and the import map (stories #677, #612, #710)

Part 1a, the values P, D, G, C, R, N and W, the migration and the open questions are in
`docs/specs/gates-read-profile.md`. Test rows: `docs/specs/gates-read-profile-tests.md`. Each part is one PR on the
risky route, tests first, built only on a base that holds the parts it names.

## Spec values

### The import map (A)

A1. **Built** by `scripts/lanes/import-map.js`, a regex scan with no parser and no dependency. It starts from every
    lane's test files (`testParts` after `expandLane`) and follows edges until nothing new is found, so only files a
    test can reach are read. `fileHash` (`cache.js:69`) uses the same scan; it also feeds the merge gate's file
    cache, so the new scan must find every edge the old `REQUIRE` found (a test row holds this for every test file).
A2. **Edges of one file**:
    (a) a literal relative `require`, `require.resolve`, `import ... from`, `export ... from` or `import()`,
        resolved as `fileHash` does, in Node's order: the path, `.js`, `.json`, `/index.js`, and only then the
        guesses `.cjs`, `.mjs` (part 2b: with `x.cjs` beside `x/index.js`, `require("./x")` is `x/index.js`);
    (b) a path edge: the string literals of one call (`path.join(ROOT, "scripts", "lib", "x.js")`), or one literal
        holding `/`, that joined by `/` name a tracked file from the repository root;
    (c) a folder edge: such a run that names a tracked folder and is followed by a non-literal argument reaches
        every tracked JS file below it. A template literal with `${` is a non-literal argument
        (``path.join(ROOT, "scripts", "hooks", `${name}.js`)`` reaches `scripts/hooks/**`); one without is a literal;
    (d) an array literal whose string elements name tracked top-level folders (`["bin", "scripts", "hooks"]`, the
        helper that copies the tree) gives a folder edge to each;
    (e) a `require(` or `import(` with no literal part, however deeply nested (`require(a(b(c)))`), marks the
        file `opaque`;
    (f) `path.join(__dirname, ...)` and `path.resolve(__dirname, ...)` give the edges of (b) and (c) from the
        file's own folder, not the repository root (part 2b).
    Package and `node:` names are ignored. Comments are not removed: a false edge only adds tests.
A3. **Cache** (part 5, only if needed): `<trustDir>/import-map.json` =
    `{ v: 1, files: { <path>: { hash, edges, folders, opaque } } }`, `hash` the sha256 of the file's text. An entry
    with the same hash is reused; folder edges are expanded against the current `git ls-files` at each read.
    Another `v` or bad JSON: built again. It holds edges only, never a result, in the trust folder.
A4. **Changed file to tests**: the reverse of the closure. A test whose closure holds an `opaque` file runs
    whenever its lane is selected, why `dynamic require in <file>`.
A5. **Selection**, per changed file F of `changedFiles` (untracked and both rename names included), joined over
    all files; a lane taken in full by one file runs in full:
    1. F is a lane's test file: it runs, why `changed`.
    2. F is JS and the `files` of one lane match it: that lane's tests that reach F, why `imports <F>` or
       `reaches <F> through <first hop>`. None: the lane in full, why `no test imports it`. More than half of the
       lane's test files: the lane in full, why `wide (<n> of <m>)`.
    3. F is JS and the `files` of two or more lanes match it (a shared file, such as a test helper): each of those
       lanes with a test that reaches F runs in full; the others are not selected by F (#710, D3). Part 5; until
       then today's rule (every matching lane in full).
    4. F is not JS, or is `trickster.config.json` or a package manifest: today's rule, every lane whose `files`
       match in full (`configLanes` for the config), why `not a JS file` or `config`.
    5. F matches no lane: the fallback lane in full, as today, why `no lane owns it`.
    6. A lane whose command is not a `node --test ... test/...` list (`testParts` is null) always runs in full.
    7. A docs-only plan runs no lane, as today.
    The map only narrows inside the lanes the `files` globs select; it never adds a lane.
A6. **The run** (part 2b). A narrowed lane runs `[parts.head, ...files].join(" ")`, and a glob lane
    `args = [...lane.args.slice(0, -parts.paths.length), ...files]`, exactly as `runFileCachedLane` builds its
    subset, through `runLane` (the lane lock, the CPU cap, `timeoutMinutes`, default 15; the head's
    `--test-timeout=N` is kept). The approval of the lane's head covers a subset (`lane-approval-test-files.md`);
    an unapproved lane is red before it runs. With `lane.cache` on, the file cache then drops files already green.
A7. **What a narrowed run saves** (part 2b; GitHub route only, G2). A run is narrowed when any lane ran a subset
    or the knob ran no lane. Both save sites follow it:
    - `remember` (`check.js:132-140`), which saves each green lane as it ends, skips a narrowed lane;
    - the final save (`check.js:169`) passes only the lanes run in full, and `Status.save` writes the entry with
      `narrowed: true`, `complete: false` and `affected: { profile, lanes: { <lane>: [files] } }`; its `old`
      path (partial saves) carries `affected` over. `keys` (`check.js:129`) keep the full lanes' keys, so a
      narrowed lane has no saved key to match.
    A narrowed entry is never `complete: true`, and the `Local checks passed` status is never posted for it
    (`check.js:176`, `ship.js`): only a run whose lanes all ran in full posts. The review gate does not read it
    (since #715 the GitHub route's green is the PR's CI runs, so `greensOf` stays as it is); `invalidate` and
    `uncertify` clear `narrowed` and `affected`. A narrowed run never replaces a full certificate of the same head.
    A lane that lists a pattern among its tests is never narrowed.
    `ship` reuses a narrowed entry at the same head, profile and file lists. The local merge gate, `findGreens`,
    `reusable` and the train never read `narrowed` or `affected`.
A8. **Time limit.** The scan is synchronous, so the limit is a deadline checked between files: 20 seconds from
    an injectable clock (`now`, default `Date.now`). Each git call has 5 seconds. Past the deadline or on an
    error: `import map not built (<why>): running the selected lanes in full`, and the lanes run in full.
A9. **Printed** after the profile line whenever the knob is `affected`; at most 20 files per lane, then
    `+ <n> more` (the whole list is in the run record). In part 2a the first line ends
    `(plan only: the lanes run in full)`.

    ```
    affected: 3 changed files, 74 of 94 test files in 3 lanes
      lib: 2 of 22 files
        test/phase2-config.test.js   imports scripts/lib/config.js
        test/short-temp.test.js      changed
      story: all 58 files            scripts/story/cards.js: wide (41 of 58)
      docs: all 14 files             docs/checks.md: not a JS file
      not selected: dashboard, codex (no test imports test/helpers/profile.js)
    ```

### Part 1b: strict's CI rule (needs 1a and #699 green, R1)

- Values: C1 to C4, R1. Files: `scripts/lib/config-profiles.js` (`withDefaults`' clamp, the default),
  `scripts/lib/config-ci.js` (system to name), `scripts/ship/ci-merge.js` (`requiredFor`), `merge.js`,
  `dev-release.js`, `train.js:145`, `scripts/install/update.js` (the note), the three docs of Touches.
- Done when: with the Windows run green here, a PR under `scripts/hooks/**` waits for both names; a config that
  stores only `strict.ci.runs: ["linux"]` loads and waits for Linux; a red second run refuses with C3's ending;
  a fallback PR that stores one system merges with the second run red.

### Part 2a: the scan and the print, nothing narrowed (#612; needs 1a)

- Values: A1, A2, A4, A5 without A5.3, A8, A9. `check --light` and `ship` run exactly what they run today.
- Files: `scripts/lanes/import-map.js` (new, under 200 lines: `scan(text)`, `closure(root, tests)`,
  `affected(root, lanes, files, { now })`), `scripts/lanes/check.js` (prints A9), `scripts/lanes/cache.js`
  (`fileHash` calls `scan`).
- The replay: the last ten merged PRs, each checked out in a scratch worktree, `check --light` read up to the
  block. The PR body holds one row per PR: files planned, files of the selected lanes, lanes narrowed, and each
  `wide` or `no test imports it` with its cause; plus the scan's time on this repository.
- **Go or no-go** (Q2): 2b is built only if at least 5 of the 10 PRs narrow a lane and the planned files are at
  most 60 % of the selected lanes' files over the ten. Else the story stops here, Status holds the numbers, and
  the owner decides.
- Done when: the block prints on this repository, no lane runs differently from today, and the numbers are in
  the PR body and in Status.

### Part 2b: run the subset (needs 2a's go)

- Values: A6, A7, G1, G2 and the `check --light` row. Files: `scripts/lanes/import-map.js` (`affected` returns
  `only`, the narrowed lanes' files), `scripts/lanes/check.js` (runs `only`; `remember`, the final save and the
  post follow A7), `scripts/lanes/cache.js` (the subset builder of `runFileCachedLane` is shared),
  `scripts/lanes/plan.js` (holds `checkPlan`), `scripts/ship/profile-gate.js` (the base's route),
  `scripts/ship/status.js` (`save`, `invalidate`, `uncertify`).
- Done when: on the GitHub route a change to one leaf module under `scripts/lib/` runs fewer files than its lane
  holds, no status is posted, a `quick` choice runs no lane, and on
  the local route and with no flag `check` runs exactly what it runs today.

### Part 3: `ship` follows the profile (needs 2b)

- Values: the `ship` row. Files: `scripts/ship/ship.js` (the GitHub branch runs the light check when the knob is
  not `none`, inside a heavy slot as the local route does; `unapproved` also stops the GitHub route when lanes
  will run), `scripts/ship/status.js` (the same-head read of a narrowed entry).
- Done when: on the GitHub route `ship` after a green `check --light` at the same head starts no lane and says
  `Reused green check of <sha>`; a new commit runs the affected files before the push; `quick` pushes after the
  cheap gates as today; a red file stops the ship with nothing pushed.

### Part 4: the review knob and the local route's `strict` (needs 1a only)

- Values: G3, the `merge` row's local cell (the b1 table's value). Files: `scripts/story/cards.js` (`chainOf`
  reads the story's profile: `none` gives `builder`, `risky` the risky chain), `scripts/hooks/agent-gates.js`
  (the `approved` fact needs both verdicts when `review` is `risky`), `scripts/ship/merge-gate.js:161` (the plan
  is every lane under `strict`), `scripts/lanes/check.js` (`full` on the local route plans every lane).
- The hook has no diff of its own: it reads it as `merge` does, `mergeBase` plus `changedFiles` of the story's
  branch, each git call limited to 5 seconds; unread gives `strict`.
- Done when: a story routed normal whose branch touches a risky path gets no `approved` fact from the
  card-reviewer alone; under `strict` on the local route the gate names every lane; under `quick` a card brief
  lists no reviewer and the train still refuses that story without the hook's `approved` fact.

### Part 5: the shared-file rule (#710; needs 2b), and the cache if the scan is slow

- Values: A5.3; A3 only if 2a measured more than 2 seconds for the scan on this repository, else A3 is dropped
  and Status says so. Files: `scripts/lanes/import-map.js`, `scripts/lanes/plan.js` (a shared JS file no longer
  selects a lane by its glob alone).
- Done when: on this repo an edit to one file under `test/helpers/` selects only the lanes with a test that
  reaches it, each in full, and the others are printed as `not selected`.

## Test plan

The rows of every part after 1a: `docs/specs/gates-read-profile-tests.md`.

## Failure modes (all parts)

- The map misses an edge: a test that should run does not, here. CI runs the lane in full on the same PR and
  the nightly runs everything; a narrowed green is never a lane green (A7).
- The map cannot be built: A8, lanes in full. A corrupt cache: built again.
- `profile.json` unreadable: the command stops with the file's error, as b1; it never falls back to a looser profile.
- The diff or the base cannot be read: `strict` (P4, P5).
- The base moves during a merge: `upToDate` already refuses; the profile is worked out again on the next run.
- A narrowed green then a stricter profile at the same head: file lists or profile differ, so it runs again.
- The second CI run red or never started under `strict`: the refusal names the key; C3's PR is the way out.

## Known limits (all parts)

- The map's known misses: a path built from variables only (`path.join(ROOT, part)` in a loop); a file read
  as text with `fs` (docs, skills, rules, `hooks/hooks.json`, `package.json`, the config: such tests in another
  lane stay unselected, #372 stays open); a script started by a name computed at run time.
- The helper that copies the whole tree (A2 d) and a test that starts the CLI both reach every script, so most
  lanes of this repository print `wide` and run in full; review 1 measured lib and install narrowing and ship,
  merge and codex wide. Part 2a's number decides whether 2b is worth building.
- A test in a lane the globs do not select is not run here even when it imports the changed file (as today).
- Displays (`dashboard/prs.js`, `needs-you.js`) read the base's list: under `strict` they may show a red second
  run as not blocking; the merge decides (`required-ci-run.md` A7).
- Until part 4, a story routed normal with a risky diff is still marked `approved` by the card-reviewer alone;
  `merge` and the train refuse it with P6's text.
- Nobody is told when the nightly run is red (its reader is its own story).
- A fallback PR under `strict` is proven on this PC's system only (the local gate), as every fallback PR today.
- A project whose branch protection requires the local status sees none after a narrowed run (GitHub route).

## Alternatives and non-goals (all parts)

- A second list of strict paths: refused by the owner ("one list, not a second").
- A route-to-profile key (tiny gives `quick`): a card's `## Files` is agent text; only the owner loosens.
- Narrowing on the local route too: the posted status and the saved greens would mean less than today.
- The map also adding tests from lanes the globs do not select: nearly every lane would run.
- A parser (an added dependency) or coverage traces from a test run: a regex scan, as `fileHash` already has.
- A `REPAIRS` step for C2: the clamp makes it unneeded.

## Design probe (all parts)

- Uncovered: edges built from variables; tests in unselected lanes; files read as data; the nightly's reader.
- General form: one function gives the profile to every gate; one list forces `strict`; one map narrows a lane.
- Wins: now (1a), a risky diff needs the security review whatever was chosen or routed. Later, both systems for
  risky changes (1b) and a helper or test edit that stops running nine lanes (2b, 5).
- Cost: about 60 code lines for 1a, 30 for 1b, 200 for the scan; seven risky-route reviews. No format step.
- Changeability: each knob is a config value judged by the base; the map is one module behind `makePlan`.

## Status

06-12: specced with the main file; spec review 1 applied (A2 c to e, A7's two save sites, A8's clock, A9's
example, parts 2a and 2b). Nothing built. Next: part 1a (main file).

07-12: part 2a tests first: `test/unit/import-map.test.js` (commit "Tests first: #677 part 2a, the import map
(failing)"). Next: part 2a's code.

08-12: part 2a built. Replay of the last ten merged PRs (#279, #277, #273, #274, #272, #271, #267, #270, #268,
#269): **no-go**. 0 of 10 narrow a lane; planned 2082 of the selected lanes' 2082 files (100 %). Even with a perfect
map at most 3 (#273, #274, #267) could: the other lanes are full by A5.3 to A5.5. 9 of the 10 are also forced
`strict` (`local full`), so 2b would not narrow them. The map itself is wide: 337 of the lanes' 350 tests reach
`bin/trickster.js` and a dynamic require. Scan of 350 test files: 0.48 s, so A3 (the cache) is dropped. Gap in A2 (b):
`path.join(__dirname, ...)` gives no edge. `ship` prints no block (its profile line is its own). Owner 08-12: build 2b anyway,
for other projects.

08-12: part 2b tests first: `test/unit/affected-check.test.js` and three A2 rows in `test/unit/import-map.test.js`
(commit "Tests first: #677 part 2b, run the affected subset (failing)"). Next: part 2b's code.

08-12: part 2b built. `greensOf` unchanged and its test removed (see A7). `only` is a map beside the plan, not a lane
field, so a narrowed lane's saved key stays the full lane's. Next: part 3.
