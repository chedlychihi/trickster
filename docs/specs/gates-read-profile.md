<!-- template: spec -->
# Feature spec: the gates read the profile; affected tests by import map (stories #677, #612)
One proof reader per PR and profile CI shape are defined by [profile-proof.md](profile-proof.md) (#870).

Feature: check profiles part b2. Part 1a is the first block below and is buildable alone. The later parts and the
import map's values: `docs/specs/gates-read-profile-parts.md`; their test rows: `gates-read-profile-tests.md`.
Goal: a small change stops paying for the checks of a large one, and a risky change cannot pick a light profile.
Who: the owner and every agent, at each `check --light`, `ship` and `merge`.
Flow: 1. `check --light` prints the profile and why, then runs what its `local` knob says. 2. `ship` does the same
  before the push. 3. `merge` works the profile out again on the PR's diff and asks for what it requires.
Who can do what: only the owner loosens (`trickster profile`, check-profiles "Owner proof"); an agent prints or
  picks `strict`; a diff on a risky path gets `strict` whoever asks.
Created / changed: a `narrowed` check entry in `checks.json` (part 2b); `<trustDir>/import-map.json` (part 5).
Ends / cleanup: a narrowed entry ends as every check entry does (retention); the map file is safe to delete.
Settings: no new key. A project turns the second CI system on for `strict` with
  `prGate.profiles.strict.ci.required` (C2); nothing does it for the project.
Notifications: one `profile:` line per command; the `affected:` block (part 2a); no new fact kind.
Reuse: `effective`, `current`, `readState` (`scripts/lib/profile.js`); `routeOf`'s risky list
  (`scripts/story/route.js:40`); the diff read of `CI.route` and `fetched` (`scripts/ship/ci-merge.js`); `ready`
  (`scripts/ship/merge.js`); `baseGate` (`scripts/ship/context.js`); `requiredFor`, `kindOf`, `NAMES` (part 1b);
  `REQUIRE`, `fileHash`, `runFileCachedLane` (`scripts/lanes/cache.js:67`, `:69`, `:89`), `testParts`, `makePlan`
  (parts 2a, 2b). New: `scripts/lanes/import-map.js` (none exists: searched `import map`, `importers`, `affected`).
Not included: the dashboard switch (#678); the approval that survives a base merge (#611); the rerun of failed
  files only (#700); a reader of the nightly run; load settings in a profile (D4).

Owner decisions quoted: 06-12 on #677 ("On the GitHub route the local side before a push follows the profile:
quick = nothing local, CI decides; standard = only the test files the change touches (import map, #612); strict
(forced on risky paths: hooks, gates, ship, install) = affected locally plus both CI systems required. Unknown reach
(a helper used widely, config, a non-JS file): the lane that owns the file runs in full; a shared test helper runs
the lanes that import it, not all (#710)."); 05-12 on #612 ("it is the 'affected' engine that profile standard
(local: affected) needs"). Threat model: agents are sloppy, not hostile.
Decided at night 06-12 by the orchestrator after spec review 1, for the owner to confirm: the part order, R1, D1 to
D4, P8's choice, and "narrowing on the GitHub route only" (G2).

## Spec values

### Part 1a, built first: the diff decides the profile at every call site (P)

P1. **One function for every gate**: `profileAt(ctx, { config, story, files })` in `scripts/lib/profile.js` returns
    `{ name, source, why, knobs }`. `config` is the base's (P5), `files` the diff. Order, unchanged from
    check-profiles: "the story's choice, else the clone's, else the base's default ... forced strict then only
    raises it".
P2. **Route to profile.** tiny: the chosen profile. normal: the chosen profile. risky: `strict`, source `forced`,
    why `risky route`. A route never loosens. No new key: the project's default is `prGate.profiles.default`, the
    owner's choice is `trickster profile <name> [--story <id>]`, and `prGate.router.riskyPaths` and
    `runtime.protected` add forced paths. No key maps a route to a looser profile.
P3. **Forced strict by diff.** A changed file (both names of a rename, so a risky file renamed out still counts)
    that the router's risky list matches gives `strict`, why `forced: <first file>`. The list is the one `routeOf`
    builds (`LIGHT_EXCLUDED`, `runtime.protected`, the core `riskyPaths`, `prGate.router.riskyPaths`), exported
    from `route.js` as `riskyHit(files, config, root)` and called by both. With `prGate.router: false` (D2) the
    list is still built, without the project's `riskyPaths`: `riskyHit` sits above `routeOf`'s early return.
P4. **Read at every call site.** `ready()` reads the PR's diff itself, on every route (local, GitHub, fallback,
    the train): the fetched head (`refs/pull/<n>/head`, checked against `headRefOid`) against its merge-base with
    the fetched base, `--no-renames`, the head fetch (a network call) limited to 60 seconds, each local git call to 5 seconds. The read moves out of `CI.route` into
    one helper both use. **An unread diff gives `strict`**, why `forced: diff not read`, as an unread base does.
    Its refusal keeps the cause: `diff not read (<cause>): run merge again; if it stays unread, run the
    security-reviewer`; the GitHub train says the diff was not read.
    `check --light` and `ship` use `changedFiles`.
P5. **Read from the base.** `merge` takes the profile definitions from `baseGate`. `check --light` and `ship`
    use `baseGate` too (its fetch limited to 5 seconds); when the base cannot be read, offline included, they
    use `strict` from the code's defaults and say so. Never the branch's config. `merge` works the profile out
    once, in `ready()`, under the merge lock; a choice made during its wait applies to the next run.
P6. **The security review is asked by the profile, not by the stored route.** `ready()` asks for the
    security-reviewer's APPROVED at the PR head whenever `knobs.review` is `risky` (`merge.js:87` reads
    `story.route.path` today). The train's `ready()` call gets the same; its "not ready" line carries the text.
    Refusals name the command that fixes them:
    - with a story: `#<id> touches <file> (strict): run the security-reviewer on PR head <sha7>, then merge again`;
    - with no story: `PR #<n> touches <file> (strict): its security review needs a story. Run trickster story add
      "<title>", then trickster story set <id> --branch <head branch>, then the security-reviewer`.
    A PR with no story and no risky file merges as today: the clone's choice, else the default.
P7. **Override expiry** (security round 3, S7): a gate ends a story's override only on a `merged` fact in
    `facts.jsonl`, never on `stories.json` alone.
P8. **Gate-defining files join the one list in this part**: the core `riskyPaths` (`config-router.js`) gain
    `scripts/lanes/check.js`, `cache.js`, `plan.js`, `import-map.js`, `scripts/lib/profile.js`,
    `scripts/lib/config-profiles.js`, `config-ci.js`, `config-router.js`, `migrations.js`,
    `scripts/story/route.js`, `cards.js` and `scripts/profile/**`. Chosen over "#712 lands first": the files this
    part adds would otherwise be editable under `quick` the day it merges, and #712 then only adds a test per path.
P9. **Shown** at the start of `check --light`, `ship` and `merge`, one line:
    `profile: strict (forced: scripts/hooks/x.js) · local affected · CI linux, windows · review risky`.
    In part 1a the line is printed and only `review` is acted on (P6); `local` and `CI` act from parts 1b to 3.

Part 1a files: `scripts/lib/profile.js`, `scripts/story/route.js`, `scripts/lib/config-router.js`,
`scripts/ship/ci-merge.js` (the diff helper), `scripts/ship/merge.js` (`ready`), `scripts/ship/train.js:218` (its
"not ready" text), `scripts/lanes/check.js` and `scripts/ship/ship.js` (the line only), `docs/checks.md`,
`docs/specs/check-profiles.md` (value 9, D1). Done when: a PR on a story routed normal that touches
`scripts/hooks/**` is refused by `merge` and by the train with P6's text on both routes, merges once the
security-reviewer approved its head, and the three commands print P9's line. First real run: a scratch branch
that touches one hook file, `trickster merge` read up to the refusal, nothing merged.

### Decided, no longer open (D)

D1. Tests first stays in every profile; no gate reads the profile for it. check-profiles value 9 is amended in
    part 1a ("`quick` does not require it" goes). It changes only through `prGate.testsFirst`.
D2. `prGate.router: false` still forces `strict` on a risky file (P3): the switch turns routing off, not a gate.
D3. A shared helper change runs the importing lanes in full (the 06-12 words); narrowing to files is a later story.
D4. Load is not in a profile: it stays in `heavySlots` and the CPU cap.

### What each gate reads (G)

G1. Plain `check`, `check --lane`, `check --all` and `check --no-post` (the CI command) read no profile.

| Reader | Knob | `prGate.ci: "local"` | `prGate.ci: "github"` |
|--------|------|----------------------|-----------------------|
| `check --light` | `local` | `affected`: today's lanes in full; `full`: every lane | `none`: no lane; else A5 |
| `ship` | `local` | the same run, reused; posts the status | `none`: cheap gates; else the same run; no status |
| review gate | `review` | green `check --light` at the head; G3's verdicts | the PR's CI runs (#715); G3's verdicts |
| `merge`, train | `ci.required`, `review` | local gate in full; `strict`: every lane | the list; `strict`: plus C1 |

The list is the base's `prGate.requiredChecks`. The cheap gates and the audit run in every cell. `none` on the
local route is refused when chosen (b1). A fallback PR on the GitHub route takes the local column at `merge`.

G2. **Narrowing to test files happens on the GitHub route only**, where CI runs the lanes in full (owner 06-12).
    On the local route `affected` stays today's selected lanes in full, so every saved green and the posted
    status mean what they mean today. `strict` = every lane on the local route is the b1 table's value
    (check-profiles "Per route"), built in part 4, not new here. On the GitHub route `full` runs as `affected`.
G3. `review`: `none` puts no reviewer in the chain (`chainOf`); `one` is today's chain by route; `risky` is the
    risky chain plus P6. `merge <pr>` asks nothing new under `one`. The train keeps its rule in every profile: only
    the hook's `approved` fact merges unattended. The review gate reads no profile at the head: it asks for a
    green, and what that green ran is the `local` knob.

### Part 1b: strict on CI (C)

C1. Under `strict` on a GitHub-route merge that is not a fallback PR, the list is the base's
    `prGate.requiredChecks` plus the generated name of each system in `strict.ci.required` (`linux` is
    `check (ubuntu-latest)`, `windows` is `check (windows-latest)`). `requiredFor` returns it and every caller
    (`merge.js`, `dev-release.js`, `train.js`, `train-github.js`) passes it as both `required` and `list`; a GitHub
    train holding a `strict` member also requires those names for its train PR, and a split half works it out again from
    its own members (owner 08-12). So `kindOf` is
    unchanged. `quick` and `standard` keep the base's list (`required-ci-run.md` A9 stands for them and is
    amended for `strict`). The wait for the second run is the one wait: `ciWaitMinutes` (default 30), inside
    the workflow's own job limit.
C2. **How a project turns it on**: it stores both systems in `prGate.profiles.strict.ci.required`. Nothing
    rewrites a stored value. Where none is stored, the default is both systems **clamped to the stored `runs`**
    (`withDefaults`), so a config with only `strict.ci.runs: ["linux"]` still loads and requires Linux only. No
    config the format allows is refused, so no `REPAIRS` step.
C3. **No lockout.** The list only grows from the pick. A project whose second system is not green stores its
    one system; that PR changes `trickster.config.json`, so it is a fallback PR judged by the local gate with C1
    not applied. An empty `required` adds nothing. A second run that is red or never starts refuses with the
    usual text ending `(strict: prGate.profiles.strict.ci.required)`.
C4. `ci.runs` stays stored and printed; the generated workflow runs both systems whatever it says.
R1. **Order.** Part 1b lands only after the Windows run is green on this repository (#699, the red Windows
    run). Until then `strict` means the base's `requiredChecks` as stored, here and in every project: no risky
    PR is blocked by a CI system the project has not got green.

### Everything still runs somewhere (N) and never weakened (W)

N1. Nothing new. The generated workflow's nightly `schedule` runs `check --all --no-post` on both systems;
    `trickster check --all` is the release run (`releaseRunsAll`); CI's `check --no-post` and the local merge gate
    run the selected lanes in full on every PR.
W1. Protected branches, `--no-verify`, the secret scan, lint and audit, the pinned-copy SHA check, tests first
    (D1), one story = one branch = one PR.
W2. The merge gate on the local route runs its lanes in full; a narrowed run is never a lane green, never
    `complete: true` and never posts the status (A7).
W3. Risky is strict: P2 to P4 only raise, and no choice, flag or key lowers a forced `strict`.

## Touches

Grep 06-12 on origin/main 5a6217b; review 1's line numbers kept.

**Files and callers**: part 1a's list above; `ready` is called by `merge.js:127` and `train.js:218`. Part 1b:
`scripts/lib/config-profiles.js` `withDefaults`, `scripts/lib/config-ci.js`, `scripts/ship/ci-merge.js`
`requiredFor` (callers `merge.js:78`, `finalChecks`), `merge.js:139`, `dev-release.js:137`, `train.js:145`,
`scripts/ship/train-github.js` and `train-github-own.js` (`certify`, `stillOurs`, the merged proof). Later parts: the
parts file.
**Docs amended**: `docs/specs/check-profiles.md` value 9 (1a), value 4 and "One source per key" (1b);
`docs/specs/required-ci-run.md` A9 (1b); `docs/checks.md` (1a, 1b, 2b).
**Old tests**: `test/work-router.test.js` (the list, 1a); `test/check-profiles-effective.test.js` (expiry read
from `stories.json`, 1a); `test/check-profiles-config.test.js`, `check-profiles-migration.test.js` (the `strict` default, 1b);
`test/ci-route-merge.test.js` "ship on github: ... no lane run, no status" (true under `quick` only, part 3).
**Lanes**: lib, story, ship, merge, unit (the fallback: `scripts/lanes/**` has no lane), docs. A new test file
joins its lane's `command` and `files` in the same commit; that edits `trickster.config.json`, so each part's PR is
a fallback PR judged by the local gate.
**Build items**: seven parts, each a night or less.
**In flight**: PR #249 (#675, the design probe) changes rules and agents, not these files. #712 (router gap):
after P8 it adds a test per path. #699 gates part 1b (R1). #611 and #700 change `status.js` and `cache.js`:
they land after part 2b.

## Rollout

Each part is one PR on the risky route, tests first, merged before the next starts.

1. **1a** the diff decides the profile (P1 to P9, D1, D2). Depends on nothing.
2. **1b** strict's CI rule (C1 to C4). Waits for #699 (R1).
3. **2a** the import-map scan and the `affected:` print, running nothing narrower; the replay and its number.
4. **2b** run the subset, only if 2a's number says it pays.
5. **3** `ship` follows the profile. 6. **4** the review knob and the local route's `strict` (needs 1a only).
7. **5** the shared-file rule (#710), and the cache if the scan is slow.

**Migration**: none. No key is added or renamed, so no `MIGRATIONS` and no `REPAIRS` step (C2's clamp), and this
repo's `trickster.config.json` changes only by the lane lists of new test files. A migrated project stores
`strict.ci.required` already (step 9 wrote the defaults), so C2's default reaches only configs without a stored
value. `trickster update` prints, when the stored value names fewer systems than `runs`:
`strict requires only <names>; to require both, store them in prGate.profiles.strict.ci.required`.
Pin window: a pinned copy older than a part reads the same config and applies none of it. Undo: revert the
part's commit; `import-map.json` may be deleted.

## Contract

- Kept: every config key; `check`, `ship` and `merge` flags; `PR check ...` lines; `trickster profile` output.
- Changed (1a): a risky diff on a story routed normal, or with the router off, now needs the security APPROVED;
  a merge whose diff cannot be read is `strict`; an override no longer ends on `stories.json` alone; twelve
  paths join the core risky list; check-profiles value 9.
- Changed (1b): the `strict` default (C2); refusals under `strict` end with C3's words.
- Changed (2b, 3): on the GitHub route `check --light` and `ship` may run part of a lane; a narrowed run posts
  no status.
- New: the `profile:` line (P9), P6's two refusals, the update note (1b), the `affected:` block and A8's line
  (2a), a `narrowed` check entry (2b).

## Test plan

Fake gh, fake clock, temp projects with spaces and non-ASCII letters; no real `gh`, no server. (guard) passes today.

Part 1a, `test/gates-read-profile.test.js` (lane merge) and `test/gates-read-profile-rules.test.js` (lane unit):

1. `profileAt`: story over clone over default; a risky route and a risky file each give `strict`, source `forced`.
2. `riskyHit` and `routeOf` agree on every path of the list, P8's twelve included, one test per path.
3. A rename of a risky file to a plain path, and of a plain file to a risky path: both `strict`.
4. `prGate.router: false` and a risky file: `strict`; `routeOf` still says normal (guard).
5. The base's definitions decide: a branch that edits its own profiles is judged by the base's (guard for merge).
6. An unreadable base at `check --light` (the fetch fails or passes 5 seconds): `strict`, and it says so.
7. Merge, local route, a story routed normal, a diff under `scripts/hooks/`, `quick` chosen: refused with P6's
   first text; with the security APPROVED at the head it merges.
8. The same on the GitHub route, and on a fallback PR.
9. The train: that PR is "not ready" with the same text; the other PRs of the train merge.
10. No story and a risky file: P6's second text. No story and no risky file: merges as today (guard).
11. Diff unread (the head fetch fails; the fetched head differs from `headRefOid`): `strict`, why
    `forced: diff not read`, refused without the security APPROVED.
12. An override whose story is marked merged only in `stories.json` still applies; a `merged` fact ends it.
13. Race: `trickster profile quick` run at the fake clock's first sleep of the merge's wait: this merge keeps
    the profile it printed.
14. `check --light`, `ship` and `merge` print P9's line; `check --no-post` prints none.
15. Tests first: under `quick` a feature story without its tests-written fact is still refused (guard, D1).

Parts 1b to 5: `docs/specs/gates-read-profile-tests.md`. Failure modes, known limits, alternatives and the Design
probe: `docs/specs/gates-read-profile-parts.md`.
Test files: `test/gates-read-profile.test.js`, `test/gates-read-profile-rules.test.js`,
`test/gates-read-profile-ci.test.js`, `test/import-map.test.js`, `test/journeys/affected-check.test.js`,
`test/gates-read-profile-ship.test.js`, `test/gates-read-profile-review.test.js`, `test/import-map-shared.test.js`.

## Open questions

Q1. C2's default for a config that stores nothing: both systems (the 06-12 words, written here) or one, so the
    second is always an explicit choice? Recommended: both, clamped to `runs`; R1 keeps it from blocking anyone.
Q2. Part 2a's number: build 2b only if at least 5 of the 10 replayed PRs narrow a lane and the planned files are
    at most 60 % of the selected lanes' files over the ten. Recommended: yes; below it, stop at 2a and decide.

## Status

06-12: specced from the owner's Q&A of 06-12 (#677 log). 06-12, spec review 1 applied (8 findings): parts 1a, 1b,
2a, 2b; the diff read in `ready()`; C2's clamp; narrowing on the GitHub route only; D1 to D4 decided at night, to
confirm. Nothing built. Next: part 1a's failing tests. Open: Q1, Q2.

07-12: part 1a tests first: commit "Tests first: #677 part 1a, the gates read the profile (failing)" (the first commit after the spec); next: part 1a code.

07-12: part 1a built (profileAt, riskyHit, the profile: line, merge and the train read the diff and ask the security review under strict, expiry on the merged fact, twelve gate paths risky). Next: part 1b (waits for #699, R1). Open: Q1, Q2.

08-12: part 1b tests first: `test/gates-read-profile-ci.test.js` and rows in `test/check-profiles-config.test.js`
(commit "Tests first: #677 part 1b (failing)"); Q1 decided as written (both systems). Next: part 1b's code.

08-12: part 1b built (C1 to C4). Next: part 3 (`ship` follows the profile).
