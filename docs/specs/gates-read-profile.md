<!-- template: spec -->
# Feature spec: the gates read the profile; affected tests by import map (stories #677, #612)

Feature: check profiles part b2. Parts 2 to 5: `docs/specs/gates-read-profile-parts.md`.
Goal: a small change stops paying for the checks of a large one, and a risky change cannot pick a light profile.
Who: the owner and every agent, at each `check --light`, `ship` and `merge`.
Flow: 1. `check --light` prints the profile and why, then runs what its `local` knob says. 2. `ship` does the same
  before the push. 3. `merge` works the profile out again on the PR's final diff and waits for what it requires.
Who can do what: only the owner loosens (`trickster profile`, check-profiles "Owner proof"); an agent prints or
  picks `strict`; a diff on a risky path gets `strict` whoever asks.
Created / changed: `<trustDir>/import-map.json` (part 5); an `affected` field on a check entry in `checks.json`.
Ends / cleanup: map entries of files that are gone are dropped at each write; the file is safe to delete.
Settings: no new key. One default changes: `prGate.profiles.strict.ci.required` is both systems (C2).
Notifications: one `profile:` line per command; the `affected:` block; no new fact kind.
Reuse: `effective`, `current`, `readState` (`scripts/lib/profile.js`); `routeOf`'s risky list
  (`scripts/story/route.js:40`); `REQUIRE`, `fileHash`, `runFileCachedLane` (`scripts/lanes/cache.js:67`, `:69`,
  `:89`); `testParts` (`scripts/lanes/approval.js`); `makePlan`, `changedFiles` (`scripts/lanes/plan.js`);
  `requiredFor` (`scripts/ship/ci-merge.js:96`); `kindOf`, `NAMES` (`scripts/lib/config-ci.js`); `baseGate`
  (`scripts/ship/context.js`). New: `scripts/lanes/import-map.js` (none exists: searched `import map`, `importers`,
  `reverse`, `affected`).
Not included: the dashboard switch (#678); the approval that survives a base merge (#611); the rerun of failed
  files only (#700); a reader of the nightly run; load settings in a profile (Q4).

Owner decisions quoted below: 06-12 on #677 ("On the GitHub route the local side before a push follows the profile:
quick = nothing local, CI decides; standard = only the test files the change touches (import map, #612); strict
(forced on risky paths: hooks, gates, ship, install) = affected locally plus both CI systems required. Unknown reach
(a helper used widely, config, a non-JS file): the lane that owns the file runs in full; a shared test helper runs
the lanes that import it, not all (#710)."); 05-12 on #612 ("it is the 'affected' engine that profile standard
(local: affected) needs"). Threat model: agents are sloppy, not hostile.

## Spec values

### Which profile (P)

P1. **One function for every gate**: `profileAt(ctx, { config, story, files })` in `scripts/lib/profile.js` returns
    `{ name, source, why, knobs }`. `config` is the base's (P5), `files` the diff. Order, unchanged from
    check-profiles: "the story's choice, else the clone's, else the base's default ... forced strict then only
    raises it".
P2. **Route to profile.** tiny: the chosen profile. normal: the chosen profile. risky: `strict`, source `forced`,
    why `risky route`. A route never loosens a profile. No new key: the project's default is
    `prGate.profiles.default`, the owner's choice is `trickster profile <name> [--story <id>]`, and
    `prGate.router.riskyPaths` and `runtime.protected` add forced paths. No key maps a route to a looser profile.
P3. **Forced strict by diff.** A changed file (both names of a rename) that the router's risky list matches gives
    `strict`, why `forced: <first file>`. The list is the one `routeOf` builds (`LIGHT_EXCLUDED`,
    `runtime.protected`, the core `riskyPaths`, `prGate.router.riskyPaths`), exported from `route.js` as
    `riskyHit(files, config, root)` and called by both. `trickster.config.json` is already in it.
P4. **A PR with no story**: the clone's choice, else the default; P3 still applies. Under a forced `strict` the
    merge refuses: `PR #<n> touches <file> (strict): link a story so its security review can be recorded`.
P5. **Read from the base.** `merge` takes the definitions from `baseGate` and the diff from the fetched PR head
    (`CI.route`'s files; the local gate's diff). `check --light` and `ship` use `baseGate` too; when the base
    cannot be read they use `strict` from the code's defaults and say so. Never the branch's config. `merge`
    works the profile out once, under the merge lock; a choice made during its wait applies to the next run.
P6. **Override expiry** (security round 3, S7): a gate ends a story's override only on a `merged` fact in
    `facts.jsonl`, never on `stories.json` alone.
P7. **Shown** at the start of `check --light`, `ship` and `merge`, one line:
    `profile: strict (forced: scripts/hooks/x.js) · local affected · CI linux, windows · review risky`.

### What each gate reads (G)

G1. Plain `check`, `check --lane`, `check --all` and `check --no-post` (the CI command) read no profile.

| Reader | Knob | `prGate.ci: "local"` | `prGate.ci: "github"` |
|--------|------|----------------------|-----------------------|
| `check --light` | `local` | `affected`: A5's files; `full`: every lane | `none`: no lane; else A5's files |
| `ship` | `local` | the same run, reused (A7); posts the status | `none`: cheap gates; else the same run; no status |
| review gate | `review` | green `check --light` at the head; G3's verdicts | the same |
| `merge`, train | `ci.required`, `review` | local gate in full; `strict`: every lane | the list; `strict`: plus C1 |

The list is the base's `prGate.requiredChecks`. The cheap gates and the audit run in every cell. `none` on the
local route is refused when chosen (b1). A fallback PR on the GitHub route takes the local column at `merge`.
The review gate (`review-gate.js`) keeps asking for a green `check --light` at the head; what that check ran is
the `local` knob.

G2. On the GitHub route `local: full` runs as `affected` here: the lanes run in full in CI (owner 06-12).
G3. `review`: `none` puts no reviewer in the chain (`chainOf`); `one` is today's chain by route; `risky` is the
    risky chain, and `merge` then needs the security-reviewer's APPROVED at the PR head (today's rule, now also
    for a forced `strict` on a story routed normal). `merge <pr>` asks nothing new under `one`. The train keeps
    its rule in every profile: only the hook's `approved` fact merges unattended.
G4. Tests first is not read from the profile in this story (Q1).

### The import map (A)

A1. **Built** by `scripts/lanes/import-map.js`, a regex scan with no parser and no dependency. It starts from every
    lane's test files (`testParts` after `expandLane`) and follows edges until nothing new is found, so only files a
    test can reach are read. `fileHash` uses the same scan.
A2. **Edges of one file**: (a) a literal relative `require`, `require.resolve`, `import ... from`,
    `export ... from` or `import()`, resolved as `fileHash` does (the path, `.js`, `.json`, `.cjs`, `.mjs`,
    `/index.js`); (b) a path edge: the string literals of one call (`path.join(ROOT, "scripts", "lib", "x.js")`),
    or one literal holding `/`, that joined by `/` name a tracked file from the repository root; (c) a folder edge:
    such a run that names a tracked folder and is followed by a non-literal argument reaches every tracked JS
    file below it; (d) a `require(` or `import(` with no literal part marks the file `opaque`. Package and
    `node:` names are ignored. Comments are not removed: a false edge only adds tests.
A3. **Cache** (part 5): `<trustDir>/import-map.json` = `{ v: 1, files: { <path>: { hash, edges, folders, opaque }}}`,
    `hash` the sha256 of the file's text. An entry with the same hash is reused, any other is scanned again; folder
    edges are expanded against the current `git ls-files` at each read. Another `v` or bad JSON: built again. It
    holds edges only, never a result, and sits in the trust folder so no branch commits one.
A4. **Changed file to tests**: the reverse of the closure. A test whose closure holds an `opaque` file runs
    whenever its lane is selected, why `dynamic require in <file>`.
A5. **Selection**, per changed file F of `changedFiles` (untracked and both rename names included), joined over
    all files; a lane taken in full by one file runs in full:
    1. F is a lane's test file: it runs, why `changed`.
    2. F is JS and the `files` of one lane match it: that lane's tests that reach F, why `imports <F>` or
       `reaches <F> through <first hop>`. None: the lane in full, why `no test imports it`. More than half of the
       lane's test files: the lane in full, why `wide (<n> of <m>)`.
    3. F is JS and the `files` of two or more lanes match it (a shared file, such as a test helper): each of those
       lanes with a test that reaches F runs in full; the others are not selected by F (#710). Part 5; until
       then today's rule (every matching lane in full).
    4. F is not JS, or is `trickster.config.json` or a package manifest: today's rule, every lane whose `files`
       match in full (`configLanes` for the config), why `not a JS file` or `config`.
    5. F matches no lane: the fallback lane in full, as today, why `no lane owns it`.
    6. A lane whose command is not a `node --test ... test/...` list (`testParts` is null) always runs in full.
    7. A docs-only plan runs no lane, as today.
    The map only narrows inside the lanes the `files` globs select; it never adds a lane (Known limits).
A6. **The run.** A narrowed lane runs `[parts.head, ...files].join(" ")`, and a glob lane
    `args = [...lane.args.slice(0, -parts.paths.length), ...files]`, exactly as `runFileCachedLane` builds its
    subset, through `runLane` (the lane lock, the CPU cap, `timeoutMinutes`, default 15; the head's
    `--test-timeout=N` is kept). The approval of the lane's head covers a subset (`lane-approval-test-files.md`);
    an unapproved lane is red before it runs. With `lane.cache` on, the file cache then drops files already green.
A7. **What a narrowed run proves.** It certifies the head for the review gate and saves no lane as green:
    `Status.save` gets only the lanes run in full, and the entry gains
    `affected: { profile, lanes: { <lane>: [files] } }`. `ship` reuses it at the same head, profile and file
    lists. The local merge gate, `findGreens` and the train never read `affected`.
A8. **Timeouts.** The map has 20 seconds; each git call 5. On a timeout or an error: `import map not built
    (<why>): running the selected lanes in full`, and the lanes run in full.
A9. **Printed**, always, after the profile line; at most 20 files per lane, then `+ <n> more` (the whole list is in
    the run record):

    ```
    affected: 3 changed files, 6 of 94 test files in 3 lanes
      lib: 2 of 22 files
        test/phase2-config.test.js   imports scripts/lib/config.js
        test/short-temp.test.js      changed
      story: all 58 files            scripts/story/cards.js: wide (41 of 58)
      docs: all 14 files             docs/checks.md: not a JS file
      not selected: dashboard, codex (no test imports test/helpers/profile.js)
    ```

### Strict on CI (C)

C1. Under `strict` on a GitHub-route merge that is not a fallback PR, the list is the base's
    `prGate.requiredChecks` plus the generated name of each system in `strict.ci.required` (`linux` is
    `check (ubuntu-latest)`, `windows` is `check (windows-latest)`; `NAMES` order). `requiredFor` returns it and
    every caller passes it as both `required` and `list`, so `kindOf` is unchanged and calls the second run
    `required`. `quick` and `standard` keep the base's list (`required-ci-run.md` A9 stands for them).
C2. The default `strict.ci.required` becomes `["linux", "windows"]` (owner 06-12; A9 is amended for `strict`).
C3. **No lockout.** The list only grows from the pick, never drops it. A project with one usable runner sets
    `strict.ci.required` to that system: that PR changes `trickster.config.json`, so it is a fallback PR, judged
    by the local gate with C1 not applied, and it always can merge. An empty `required` adds nothing. The schema
    keeps `required` inside `runs`. A run that never starts gives the 2 minute refusal, which now ends
    `(strict: prGate.profiles.strict.ci.required)`.
C4. `ci.runs` stays stored and printed; the generated workflow runs both systems whatever it says.

### Everything still runs somewhere (N)

N1. Nothing new. The generated workflow's nightly `schedule` runs `check --all --no-post` on both systems (90
    minutes); `trickster check --all` is the release run (`releaseRunsAll`); CI's `check --no-post` and the local
    merge gate run the selected lanes in full on every PR.

### Never weakened (W)

W1. Protected branches, `--no-verify`, the secret scan, lint and audit, the pinned-copy SHA check, tests first
    (Q1), one story = one branch = one PR.
W2. The merge gate on the local route runs its lanes in full and never accepts a narrowed run.
W3. Risky is strict: P2 and P3 only raise, and no choice, flag or key lowers a forced `strict`.

## Touches

Grep 06-12 on origin/main 5a6217b.

**Files and callers**: `scripts/lib/profile.js` (`profileAt`; callers `check.js`, `ship.js`, `merge.js`,
`scripts/story/cards.js` `chainOf`, `scripts/hooks/agent-gates.js`); `scripts/story/route.js` (`riskyHit`; caller
`routeOf`); `scripts/lib/config-ci.js` (system to name); `scripts/lib/config-profiles.js` (C2);
`scripts/ship/ci-merge.js` `requiredFor` (callers `merge.js:78`, `finalChecks`), `merge.js:139`,
`dev-release.js:137`; `scripts/lanes/import-map.js` (new), `plan.js` `makePlan`, `check.js`, `cache.js`
(`fileHash` uses the scan), `scripts/ship/status.js` `save`; `scripts/ship/ship.js` (the GitHub branch at
line 104 and `unapproved`); `scripts/ship/merge-gate.js:161` (every lane under `strict`).
**Old tests**: `test/check-profiles-config.test.js` (the `strict` default); `test/check-profiles-effective.test.js`
(expiry read from `stories.json`); `test/ci-route-merge.test.js` "ship on github: the cheap gates still refuse
before the push; a clean branch opens its PR, no lane run, no status" (true under `quick` only);
`test/helpers/profile.js`.
**Lanes**: lib, story, ship, merge, unit (the fallback: `scripts/lanes/**` has no lane), docs.
**Build items**: 5 parts, one night each.
**In flight**: PR #249 (#675, the design probe) changes rules and agents, not these files. #712 (router gap) adds
paths to the same list: either order works. #611 and #700 change `status.js` and `cache.js`: they land after part 2.

Alternatives, non-goals and the Design probe: `docs/specs/gates-read-profile-parts.md`.

## Rollout

Each part is one PR on the risky route (gates), tests first, merged before the next starts.

1. **Part 1, the profile at the gates** (P1 to P7, C1 to C4, the `risky` half of G3). Files:
   `scripts/lib/profile.js`, `scripts/story/route.js`, `scripts/lib/config-ci.js`, `scripts/lib/config-profiles.js`,
   `scripts/ship/ci-merge.js`, `merge.js`, `dev-release.js`, `scripts/lanes/check.js` and `scripts/ship/ship.js`
   (the line only). Done when: a PR touching `scripts/hooks/**` under a chosen `quick` merges only with both CI
   runs green and the security APPROVED, and the three commands print P7's line.
2. **Part 2, the import map and `check --light`** (#612; A1, A2, A4 to A9 without A5.3, G1, G2).
3. **Part 3, `ship`** (the `ship` row; A7's reuse).
4. **Part 4, the review knob and the local route's `strict`** (G3, the `merge` row's local cell).
5. **Part 5, shared files and the cache** (#710; A5.3, A3).

**Migration**: none. No key is added or renamed, so no `MIGRATIONS` and no `REPAIRS` step, and this repo's
`trickster.config.json` does not change (its `strict.ci.required` already names both). C2 changes a default only:
a config that stores `["linux"]` keeps it, and `trickster update` prints `strict requires only <name>; add the
second to prGate.profiles.strict.ci.required to require both`. Pin window: a pinned copy older than part 1 reads
the same config and applies no profile. Undo: revert the part's commit; `import-map.json` may be deleted.

## Contract

- Kept: every config key; `check`, `ship` and `merge` flags; `PR check ...` lines; `trickster profile` output.
- Changed: `ship` on the GitHub route runs lanes under `standard` and `strict`; the `strict` default (C2); the
  2 minute refusal's ending (C3); `check --light` may run part of a lane.
- New: the `profile:` line (P7), the `affected:` block (A9), the P4 refusal, A8's line, `affected` in a check entry.

## Test plan

Fake gh, fake clock, temp projects with spaces and non-ASCII letters; no real `gh`, no server. (guard) passes today.

Part 1, `test/gates-read-profile.test.js` (lane merge) and `test/gates-read-profile-rules.test.js` (lane unit):

1. `profileAt`: story over clone over default; a risky route and a risky file each give `strict`, source `forced`.
2. `riskyHit` and `routeOf` agree on every path of the list, and on both names of a rename.
3. The base's definitions decide: a branch that edits its own profiles is judged by the base's (guard for merge).
4. An unreadable base at `check --light` gives `strict` and says so.
5. Merge, GitHub route, `standard`: the second run red, the merge goes on (guard).
6. Merge, a diff under `scripts/hooks/` with `quick` chosen: waits for both names; the second red refuses.
7. Refused: the same PR without the security APPROVED at the head; and with no story, P4's text.
8. A fallback PR that sets `strict.ci.required` to one system merges with the second run red (C3).
9. An override whose story is marked merged only in `stories.json` still applies; a `merged` fact ends it.
10. Race: `trickster profile quick` during the merge's wait: this merge keeps the profile it printed.
11. `check --light`, `ship` and `merge` print P7's line; `check --no-post` prints none.

Parts 2 to 5: `docs/specs/gates-read-profile-parts.md`.
Test files: `test/gates-read-profile.test.js`, `test/gates-read-profile-rules.test.js`, `test/import-map.test.js`,
`test/journeys/affected-check.test.js`, `test/gates-read-profile-ship.test.js`,
`test/gates-read-profile-review.test.js`, `test/import-map-shared.test.js`.

Failure modes and known limits: `docs/specs/gates-read-profile-parts.md`.

## Open questions

Q1. Tests first under `quick`: check-profiles value 9 exempts it, the brief for this spec lists tests first as
    never weakened. Recommended: keep it in every profile and amend value 9.
Q2. `prGate.router: false`: does a risky file still force `strict`? Recommended: yes, from the core list and
    `runtime.protected`; the router switch turns routing off, not a gate.
Q3. A shared helper change runs the importing lanes in full (the 06-12 words, built in part 5). Recommended: keep
    that, and narrow to the importing test files only after two weeks of A9's numbers.
Q4. Load (`heavySlots`, a low-load setting) in a profile (#677 log, 05-12)? Recommended: no; a profile says what
    must be green, load stays in `heavySlots` and the CPU cap.

## Status

06-12: specced from the owner's Q&A of 06-12 (#677 log). Nothing built. Next: the spec review (security and
isolation, risky route), then part 1's failing tests. Open: Q1 to Q4.
