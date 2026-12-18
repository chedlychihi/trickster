<!-- template: spec -->
# One proof per tree: inventory of the gate's runs and a sketch of one rule (story #611)

Prepared 06-12 for the owner's spec round. No code, no tests. Facts are read from origin/main at 11f1812e; line numbers
are of that commit. The marker above is there because the cheap gate `lintFile` demands it for every file in
`docs/specs/` (`scripts/checks/cheap-gates.js:48`); the sections `Spec values`, `Test plan` and `Status` are empty
until the owner has decided.

Owner goal 06-12: "tests that passed on exactly this content count everywhere (branch, merge, this PC or GitHub CI); a
merge computes the final content, looks it up, and runs only what is missing." One rule that replaces the reuse rules.

## Inventory: where lanes run, or are skipped

Key words: `laneKey` = hash of the lane entry (command, files, flags), the content of the lane's own files with the
version strings blanked, `env.pass`, node major, platform (`status.js:16-22`, `cache.js:12-17`). `findGreens` looks it up
across every retained sha in `checks.json` (`status.js:46-58`). Per-file layer: `lane-cache.json` (`cache.js:59-107`).

| # | Place | Trigger | Runs on | Proof written | Reuse key | Closed hole |
|---|-------|---------|---------|---------------|-----------|-------------|
| 1 | `trickster check` `check.js:85` | builder, owner, agent | the checkout (clean HEAD; dirty = no proof, `:149`) | `checks.json` entry per lane (`:138`) then the whole sha (`:169`); `prGate.status` status if pushed (`:179`); `built` fact (`:173`); settle (`:175`) | `findGreens` by laneKey (`:150`); whole-sha `reusable`/`reusableTree` (`:152`); per-file cache | #399 same content, #445 v10 per lane, #375 per file, #636 |
| 2 | `ship` `ship.js:85-113` | story done | local route: `runCheck` light, fail-fast (`:110`); GitHub route: no lane, only `cheapGates` (`:105`) | status via `post` (`:137`), local route only; `pr`, `shipped` facts | as 1 | #228 fail-fast; ci-route v3 |
| 3 | review gate, #715 settle `review-settle.js:43-98`, `review-reads.js:19` | reviewer stop, end of a green check, merge | nothing runs | `approved` fact | exact full sha in `checks.json` (local); open PR head plus required runs (GitHub) | #715 reviewers idle 30 min |
| 4 | merge gate, first run `merge.js:140` into `merge-gate.js:140` | `trickster merge <pr>`, local route or GitHub fallback | temp worktree of the PR head, or of the temp merge with the base when behind (`tempMerge :70`, `:153`) | partial per lane (`:199,:211`), whole commit (`:217`); no GitHub proof | `findGreens` (`:177`) only when `evidence` (`:142`); `behindPlan` (`:84-100`) reuses by diff from a green sha; per-file cache | #375 behind PR, #399, #278 red gate pushes nothing |
| 5 | Version commit run `merge.js:143` into `dev-release.js:128` | dev channel, every merge | the unpushed Version commit (private ref, `merge-gate.js:146`) | as 4, then `Status.post` (`dev-release.js:142`) | as 4; version blanked, so keys equal the PR head's; `versionParent` carries checks (`merge-gate.js:52-66`) | #278, #312, #445 part 2 |
| 6 | merge train `train.js:91-124` | `merge --train`, local route only (`:213`) | one tip of all PRs plus the Version commit inside it (`:107`), one `localGate` | as 4 | `behindPlan` per PR head (`reuseFrom`, `:115`) | #375, #312; the model of #733 |
| 7 | GitHub route `merge.js:137-139`, `ci-merge.js:57-84`, `pr-checks.js:68` | `prGate.ci: github`, PR touches neither `.github/` nor the config | nothing local except audit and lint (`auditHead`); CI runs `check --no-post` on GitHub | the PR's `trickster-ci` check runs (`pr-checks.js:14`) | none: `--no-post` skips cache and save (`check.js:69,:133`); the reuse artifact of `ci-route-reuse` v10 is only in docs (no code names `trickster-greens`) | #441 tests off this PC |
| 8 | GitHub fallback `ci-merge.js:43` | diff touches `.github/*` or `trickster.config.json`, or cannot be read | as 4 | as 4, but `evidence` is off (`merge-gate.js:142`): no `checks.json` is read or saved | none beyond the per-file cache | ci-route v4: CI runs the PR's own config, cannot certify it |
| 9 | `ready` `merge.js:63-93` | start of every merge, train's ready rule | nothing | none | head status (`:67`), tests-written, risky security verdict at head (`:87`) | #392, #84 |
| 10 | final checks `ci-merge.js:87-110`; local route `merge.js:151-157` | after gate and wait | nothing | none | head read before and after; `parentGreen` carries a pending name for a version-only head (`:153`, `pr-checks.js:53`) | #445 part 2, ci-route v6 |
| 11 | audit, lint, secret scan, tests-first `cheap-gates.js`, `merge-gate.js:132,:218-221` | check, ship, gate | the changed files | none | never reused (cheap) | #228, #438 |

Sources of the rules, by spec: `docs/specs/ci-route.md` (values 0, 3-6), `ci-route-reuse.md` (10-13),
`one-ci-loop.md` (#636, #445 part 2), `reviews-beside-check.md` (#715), `version-only-second-gate.md` on
`fix/a-733-version-only-second-gate` (specced, tests first not yet written; not in main), `gates-read-profile*.md` on
`feature/a-677-gates-read-profile` (not in main: narrows what a check runs by profile and import map).

## Count: one normal PR on this repository

Setting: a feature with a new test file, branch behind main by a few commits, dev channel, `prGate.ci: "github"`.
A new test file is a line in a lane's command in `trickster.config.json` (no lane here uses `testGlob`), so such a PR
always lands in row 8, the fallback. Of the last six merged PRs (#246, #249, #250, #254, #255, #253) every one
touched `trickster.config.json` or `.github/`: the fallback is the normal path here, row 7 is the exception.

| Run | When | Cost on this PC | Why no rule saved it |
|-----|------|-----------------|----------------------|
| R1 | builder's `check` on the branch head A | night 06-12: 1250-2580 s cold, 380-620 s warm | first run, nothing to reuse |
| R1b | GitHub CI on A (Ubuntu and Windows) | GitHub minutes, not this PC | `check --no-post` reads no cache; the artifact is unbuilt |
| R2 | after ship syncs main: head B. Local only if someone checks again | lanes whose files main touched rerun | `laneKey` covers a lane's whole globs (`scripts/ship/**`): any main change there is "new content". `reusableTree` needs equal trees |
| R2b | CI again on B | GitHub | same as R1b; also `upToDate` refuses a PR behind (`ci-merge.js:57`), so the sync is forced |
| R3 | merge gate, first run, on the temp merge M | about 25-35 min (PR #255) | fallback: `evidence=false` (`merge-gate.js:142`), so the green of R1/R2 is not read; `behindPlan` finds "no green check on <from>" and runs every planned lane |
| R4 | Version commit V gate | about 25 min (PR #255) | same `evidence=false`; V's plan holds the version files, which match no lane, so the fallback lane `unit` is selected again (`plan.js:193-196`); the PR head's green is not looked up |
| R4b | CI on V | GitHub | a fallback PR does not wait (`merge.js:148`) but `finalChecks` refuses a pending name (`ci-merge.js:114`): not verified end to end |

Real night, PR #255 (#715): `check` green at ab94a47 at 07:37 UTC (`runs.jsonl`, 619 s warm), ship green. The gate then
ran all 9 lanes at ab94a47 (a sha with a green check, ignored by row 8), then Version commit fd7a7be (08:13 UTC) ran
9 lanes again, merged 08:38 UTC (git dates). The same figure is in the #733 spec: "about 30 minutes lost". The gate's
green runs are not in `runs.jsonl` (only a red merge is appended, `merge.js:107`), so their seconds are not measured.
So this PC pays R1 (+ R2 if rechecked) + R3 + R4 = 3 to 4 runs, and GitHub pays 2 to 3 more. #733 removes R3 only.

## Sketch of one rule (at most one page)

**Key.** Per lane, not per commit: `proofKey = hash(lane entry as the BASE defines it, tool versions (node major,
platform, `env.pass`), git blob ids of the lane's input paths in the tree)`, version strings blanked. This is today's
`laneKey`, with one change: its content comes from `git ls-tree` of a tree object instead of a read of the working
directory. A whole-tree key is exact but never matches after main moves; the per-lane key matches exactly when main left
that lane's inputs alone.

**What is nearly this.** `laneKey` + `findGreens` already look up across shas and blank versions. They miss because
(a) row 8 turns evidence off, (b) the content is read from a checkout, so the merge cannot look up before it builds a
worktree, (c) `behindPlan` and `reusable*` are second, sha-based rules for the same question, (d) CI writes nothing,
(e) platform is in the key, so a CI Linux proof never equals a Windows run here (intended, see decision 2).

**One lookup.** `proofFor(tree, lanes)` returns the lanes with a proof; the caller runs the rest. At `check`: tree of
HEAD. At the merge: tree of the temp merge M (`merge-tree --write-tree`, no worktree); lanes with a proof are not run;
if all hit, no worktree is built. At the Version commit: tree of V; versions are blanked, so every lane the PR head
proved hits, the fallback lane `unit` included, because the "forced" exception only concerns non-version edits.

**Stays outside:** audit, lint, secret scan, tests-first, reviews and `approved`, `ready`, GitHub's required check and
the up-to-date rule. They are cheap or are authorisations, not test results.

**Where a proof comes from, and who may write it.** (1) This PC: `trickster check` and the gate write it, in the
clone's trust folder outside the repository (`cache.js:1-2`), only for a clean tree, only after a lane exits green,
content read again afterwards (`check.js:136-139`). A red removes every proof with that key (`status.js:111-127`).
(2) GitHub CI on the same tree: the pinned checker (not PR code) records `tree + lane keys` in the run, the merge reads it
through the API after checking workflow path, event and run repository (as `isRun`, `pr-checks.js:14`). A hostile PR
could fake it as it can fake the required check today; the stated threat is a sloppy agent, so it is the same trust.
The base's lane entries decide the key, so a PR that edits a lane's command gets no proof for that lane.

**Replaced outright:** `evidence` switch (`merge-gate.js:142` and 6 uses), `behindPlan` (`:84-100`), `reusable`,
`reusableTree`, exact-sha `greenLanes` (`status.js:37-44,59-68`), `versionParent` carry and `parentGreen`
(`merge-gate.js:51-66`, `dev-release.js:144-148`, `merge.js:153`, `pr-checks.js:53`), the fallback-lane forcing for
version files (`plan.js:193-196`). The per-file cache stays: it is the same rule one level down.

**Migration, each PR net negative:** P1 gate on the fallback reads and writes evidence (drop the switch; -15/+3).
P2 content from the tree object, `proofFor` shared by check and gate; delete `behindPlan`, `reusable*` (-45/+30).
P3 the merge looks up on M before the worktree; delete the `versionParent` carry for lanes (-30/+8). P4 CI records and
the merge reads a tree proof (adds more than it deletes, about +50/-10: only worth it with decision 2 = b).

**Risks.** Lane `files` globs miss a dependency (fixture, config, helper): a stale green passes; today's rule has the
same hole, and the nightly `check --all` run and the required CI check are the backstop. Blob ids vs working bytes
differ under `autocrlf` on Windows: key both sides from blob ids only. The base moves between lookup and merge: the
existing `upToDate` re-check stays. A gate-changing PR must never skip its own lanes (decision 5).

## Decisions for the owner

1. What counts as "the same content"? (a) the whole commit tree: exact, but main moves every hour, so it almost
   never matches; (b) per lane, the files the lane watches (what we have, made content-addressed); (c) per test file
   through the import map (#612, later). Recommend (b) now, (c) later.
2. May GitHub's result stand in for this PC's run? (a) no, each side runs its own; (b) the Linux CI result counts for
   the merge on the Linux lanes, Windows stays a local run (one-ci-loop); (c) interchangeable. Recommend (a) for the
   first three PRs, then (b): it saves the most but adds code and one trust path.
3. A PR that edits `trickster.config.json` or `.github/` (almost every PR here): (a) as now, a full local gate;
   (b) only the lanes whose definition changed, plus the lanes whose files changed, run; the rest reuse. Recommend (b);
   `.github/` and the workflow file stay a full gate.
4. The Version commit and GitHub's required check on it: (a) carry the parent's green as now (#445); (b) this PC posts
   the status for it; (c) wait for a fresh CI run (about the CI time again). Recommend (a): the content is the same
   apart from the version and it adds no trust.
5. Which PRs never reuse? (a) none; (b) a PR on a risky path (hooks, gates, ship, install) always runs all its lanes in
   full at merge, like profile `strict`. Recommend (b): it is the PR that could break the rule itself.

## Not determined

Whether R4b waits or refuses on a fallback PR (code read only); how the gate runs a new test file that only the head's
command lists (the gate runs the base's lanes); seconds of the gate's green runs (not recorded); whether #733 and #677
land first (both unmerged).

## Spec values

None yet. They follow the owner's answers to the decisions above.

## Test plan

None yet.

## Status

Inventory and sketch, 06-12. Next: the owner decides; then the spec, tests first.
