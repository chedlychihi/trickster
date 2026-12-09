<!-- template: spec v3 -->
# One proof per tree: approvals and lane proofs carry over a clean merge (#611, #860)

Owner QnA 09-12 (all decisions fixed). Draft, no tests, no code. Inventory and the first sketch:
`docs/specs/one-proof-per-tree-inventory.md` (row and R numbers below are its). It builds on `ci-route.md`,
`ci-route-reuse.md` (values 10-13), `one-ci-loop.md` (Part 2 of #445) and `reviews-beside-check.md` (#715).
Route: risky (a merge gate and the approval rule): needs the security-reviewer's APPROVED at the PR head, each part.

## Spec values

1. **One spec, two build parts, each its own PR.** Part 1, approval carry-over (builds first, no dependency on Part 2).
   Part 2, lane proofs keyed by tree (builds after Part 1 is merged). Each part is net negative where it can be.
2. **The carry rule (Part 1).** An approval, the `approved` fact built from a reviewer's APPROVED verdict at head H,
   carries to a new head H2 when ALL of these hold, every one computed from git by the merge gate:
   a. H is an ancestor of H2 (`git merge-base --is-ancestor H H2`) and H2 is the live PR head (`pr.headRefOid`, fetched
      from `refs/pull/<n>/head` and equal after the fetch).
   b. The commits `H..H2` (`rev-list --parents`) are all merge commits with two parents, in one chain: the first
      parent of each is the previous chain head (H for the first), the second is an ancestor of the fetched
      `origin/<base>` tip. A non-merge commit, a merge of anything else, or a chain that does not reach H: no carry
      ("no other commit of the PR was added since H").
   c. Each merge commit M of the chain has no conflict and no hand edit: `git merge-tree --write-tree P Q` (P, Q its
      parents) exits 0 and prints a tree equal to M's tree. Exit 1 (conflict), any other exit, or a different tree: no
      carry.
   d. The PR's own diff is unchanged. `P(x)` is the set of paths differing between `merge-base(x, origin/<base>)` and
      `x`, with mode and blob id read from the tree objects (`git diff-tree -r -z --no-renames`). `P(H)` equals `P(H2)`
      as a set, and every path in it has the same mode and blob id at H and H2 (a deleted path: absent at both).
      Blob ids, not patch-id: a patch-id ignores whitespace and mode; a blob id is exact and is what the lane proofs
      of Part 2 use, so the two parts share one reading. A change of main to a file the PR also changes changes that
      file's blob: no carry, a fresh review.
   e. The role is a required one for this story (card; card and security on the risky route) and its verdict at H is
      APPROVED (`verdictAt`), unchanged. Both the card and the security approval carry by this one rule. H is found by
      one helper `approvedShas(facts, refs, H2)` (in `approval-carry.js`): per role, the latest APPROVED `verdict` fact
      whose sha is an ancestor of H2; shape `verdictShas = { card: <sha|null>, security: <sha|null> }`; a null role is
      not carried (a fresh review).
   f. No later objection and no closed door (owner refinement 09-12). The role has NO non-APPROVED verdict (CHANGES or
      BLOCKED) at H2 or at any merge-in head of the chain between H and H2; no round-cap question is open for the
      story and the story is not Done (the checks `open()` makes today, `review-settle.js:51-53`; the carry path never
      skips them).
   g. A merge-tree result that differs from the local `git merge-tree --write-tree` (GitHub's Update branch with other
      rename or attribute settings, a git older than 2.38 that exits 129) is "no carry", never a guess (2c).
3. **Strict files (owner refinement 09-12).** The carry applies on strict files too (hooks, config, workflow, merge
   gates: the paths that make `profileAt` say `review: risky`) as long as 2d holds. One rule, fail closed: a PR path
   (strict or not) whose blob moved because of main's merge-in refuses the carry for BOTH roles, the security and the
   card approval alike (2d runs over all PR paths; there is no card exemption). The owner's "unless main touched it"
   holds for strict files only: a moved non-strict PR path also refuses by 2d, as it always did.
4. **Where the carry is decided and written.** Only by the merge gate (`merge.js` `ready()`, `securityAt`,
   `settleAtHead`, and the train's `ready`), after the PR's gates passed, never by the reviewer's stop hook, never by
   an argument or a fact an agent wrote. It writes ONE `approved` fact at H2 through `settle` (`by: "merge"`):
   `data: { sha: H2, carried: { from: H, roles: { card: H, security: H' }, base: <tip sha>, files: n, why } }`
   (`H'` may differ per role). `stands` still compares `data.sha`, so a carried fact stands for H2 only, and a further
   head needs its own carry or review. The verdict facts keep their own `sha` (H); nothing rewrites them.
   **The settle path.** `settle` calls `open()`, which today needs `verdictAt(role, sha) === "APPROVED"` at the very
   sha settled (H2); at H2 there is no verdict. With `opts.carry` (set by `merge` and `train` only, ignored for
   `by: "hook"`) `open()` skips the per-role verdict check for the carried roles, keeps the round-cap and Done checks
   (2f), and `greenAt`/`codeAt` still run at H2 as for any head. `authorProblem` (`facts.js:80`) accepts the `carried`
   data for `by: "merge"` only. `settleAtHead` (`merge.js`) reaches `settle` through `review-gate.js` (a re-export);
   the carry result is passed through it as `opts.carry`.
   **Which gates ask.** The security carry is asked in `securityAt` (synchronous, risky route only); it fetches the PR
   ref and the base the way `testsFirstAtHead` does (a ref `refs/trickster-merge/...` plus `fetch`, no carry-specific
   fetch code). The card carry matters on the train's `ready` and through `settle`: a manual `trickster merge` of a
   non-risky PR does not check the card verdict today, and this spec does not add that check.
   **Where the code lives.** `merge.js` is at 259 of 260 lines: the switch read, the `approval carry: on|off` line, the
   carried-role lines and the refusal line live in `approval-carry.js`; `merge.js`, `train.js` and `dev-release.js` (which
   hold their own `versionParent` logic) each make ONE call to the same function.
5. **Auditable.** The gate prints one line per carried role: `approval carried from <H9> to <H29>: clean merge of
   <base> <tip7>, <n> PR files unchanged`, and the story log gets the same line. A refused carry prints ONE line with
   the first failing condition (`not carried: <2a|2b|2c|2d|2e>: <reason>`) so the next step (a fresh review) is named.
6. **Fail closed.** A git fact that is missing or unreadable (an object not fetched, a ref that moved, a timeout of the
   8 s bound, a `merge-tree` exit other than 0 or 1, a path list cut short) means no carry, never a guess. A head the
   fetched PR ref does not reach, a forced push, a rebase and an added PR commit void it by 2a and 2b.
7. **Owner switch `approvalCarry`** in `scripts/lib/switches.js` (per clone, `trickster switch approvalCarry off`),
   onoff, default `on`. `off`: no carry, today's rule. No config key, no migration; the switch is owner-only and read by
   `merge.js` and `train.js`, which print `approval carry: on|off` as the other switch lines do. It is not a gate that
   may be removed: it is not added to `NOT_SWITCHABLE`, since turning it off only adds reviews.
8. **Part 2: lane proofs keyed by tree, THIS PC only first.** `proofKey(lane) = hash(lane entry as the BASE defines it,
   node major, platform, env.pass, the mode and blob id of every input path of the lane in the tree)`. Inputs are the
   lane's `files` expanded over the tree (`git ls-tree -r -z <tree>`, never the working directory), except that a lane
   with no `files`, and `local-check` and `screenshot`, key on the WHOLE tree id (today's `findGreens` rule,
   `status.js:53`), so their proof never hits on a changed tree; plus the manifests
   (`package.json`, lockfiles) as `laneKey`/`fingerprint` take today; a version file counts as its parsed JSON without
   `version` (blob ids cannot blank it). `proofFor(tree, lanes)` returns the lanes with a proof; the caller runs the rest.
9. **Where proofs are read and written (Part 2).** Written by `trickster check` and by the merge gate, in the clone's
   trust folder outside the repository (today's `checks.json` place), only for a clean tree and only after a lane
   exits green; a red removes every proof with that key (as `status.js` does). Read by: `check` (tree of HEAD), the
   merge gate (tree of the temp merge M from `merge-tree --write-tree`, before a worktree is built; all hit: none is
   built), the Version commit gate (version strings blanked, so the PR head's proofs hit), `greenAt` on the local route
   (green = every lane of the check has a proof at the tree of that sha). The fallback gate (row 8) reads and writes
   proofs too: `evidence` is dropped.
10. **Replaced by value 8 (Part 2):** the `evidence` switch, `behindPlan`, `reusable`, `reusableTree`, exact-sha
    `greenLanes`, the `versionParent` carry of lane greens and the fallback-lane forcing for version files
    (`plan.js:193-196`). Stays: the per-file cache, `parentGreen` (it carries a GitHub check, not a lane proof), the
    audit, lint, secret scan and tests-first, reviews, `ready`, the required check, `upToDate`.
11. **CI-written proofs are out of scope.** Nothing written by GitHub CI is read by the local gate until a trust review
    (non-goal, threat model). A CI run still runs `check --no-post` as today.
12. **Fail closed (Part 2).** An unreadable tree, a missing object, a glob that cannot be expanded, a proof file that is
    torn or has a bad key: the lane runs. A proof is never used for a lane whose definition in the base differs.

## Touches

**Part 1 (approval carry-over)**
- `scripts/ship/approval-carry.js` (new): `carryOf(ctx, { root, base, headSha, pr, role, verdictShas })` implements
  2a-2e and 3; returns `{ carried: true, from, files, why }` or `{ carried: false, rule, why }`; never throws; one `git`
  helper with an argument array and the 8 s bound.
- `scripts/ship/merge.js`: `securityAt` and `settleAtHead` ask the carry when `verdictAt` at the head is not APPROVED;
  prints the lines of value 5; reads the switch.
- `scripts/hooks/review-settle.js`: `open` and `settle` accept `opts.carry` (set by merge and train only, ignored for
  `by: "hook"`); the fact carries the `carried` data; `stands` unchanged.
- `scripts/ship/train.js`: `ready` of a member uses the same carry.
- `scripts/ship/dev-release.js`: a Version commit head asks the carry on its `versionParent` (value, edge cases).
- `scripts/lib/switches.js`: the row `approvalCarry`; `scripts/story/facts.js`: `approved` data may hold `carried`.
- Docs: `docs/specs/reviews-beside-check.md` (value 7 names the carry), `docs/specs/one-ci-loop.md` (Part 2 item 2),
  the review rules text that says "a new head needs fresh approvals" (`rules/` and `docs/rules/team-playbook.md`).

**Part 2 (lane proofs by tree)**
- `scripts/ship/status.js`: `laneKey` from a tree; `proofFor`; delete `greenLanes`, the `reusable`/`reusableTree` reads.
- `scripts/lanes/cache.js`: `fingerprint` from tree objects (`ls-tree`) instead of the working directory.
- `scripts/lanes/check.js`: `reusable`, `reusableTree`, `findGreens` replaced by `proofFor`; proof written per lane.
- `scripts/ship/merge-gate.js`: delete `behindPlan`, the `evidence` switch (6 uses) and the `versionParent` lane carry;
  look up on M before the worktree.
- `scripts/ship/dev-release.js`, `scripts/ship/train.js`: drop `reuseFrom`/`behindPlan`, use `proofFor` on V and the tip.
- `scripts/lanes/plan.js`: the fallback lane is no longer forced for version files.
- `scripts/hooks/review-reads.js`, `scripts/hooks/review-settle.js`: `greensOf`/`greenAt` read proofs by tree.
- `scripts/lib/retention.js`: retention by proof key. `docs/specs/ci-route-reuse.md`, `one-ci-loop.md`: values 10-13
  superseded for the local route.

## Alternatives and non-goals

- Carry by `git range-diff` or patch-id: rejected, they ignore mode and whitespace and are not what Part 2 keys on.
- Carry whenever the head is a descendant: rejected, it would pass any later commit (value 2b).
- A whole-tree proof key: exact, but main moves hourly, so it never matches after a sync (inventory decision 1a).
- Per test file by import map (#612) and GitHub's result standing for this PC's (inventory decision 2): later.
- Non-goals: CI-written proofs read by the local gate (value 11); a carry written by a hook or by the reviewer's stop;
  carrying a CHANGES or BLOCKED verdict; carrying across a rebase or a force push; reuse of the cheap gates (audit,
  lint, secret scan, tests-first); a carry for the owner's `Look OK` (it is the owner's own fact, never carried);
  shortening the required CI check; removing `upToDate`.
- Not settled here: inventory decisions 3 and 5 for Part 2 (config and `.github/` PRs, risky PRs never reuse): see open
  points 2 and 3 in the report; until the owner decides, a PR that touches `.github/`, a hook or a merge-gate file reads
  no proof (a full gate, as today), and a config-only PR reads proofs under the base's lane entries.

## Design probe

Uncovered: a semantic conflict (main changes a helper a PR file calls; both merge clean, PR files unchanged) carries the
  approval; the lane proof and the required CI check catch it, the review does not (it did not before either: a reviewer
  read the PR's diff). Also uncovered: a reviewer who read a file in the context of main's old content.
General form: a proof (a verdict, a green lane) is a statement about named inputs (the PR's paths; a lane's paths) in a
  tree, and it carries to any tree where those inputs are byte-identical and the rest came from git's own automatic
  merge. One reading of "inputs" (blob ids of a path set), two consumers (reviews, lanes).
Wins: R2/R3 rows of the inventory. Part 1: a PR whose base moved after the review (6 of the last 6 merged PRs synced
  main; #392 took 6 security rounds, #670/#672/#668 re-reviewed after each merge of another PR) needs no second review
  round: about 1 security + 1 card round avoided per sync. Part 2: R3 (the gate's first run, 25-35 min on PR #255) and R2
  hit for every lane whose inputs main left alone; R4 (about 25 min) hits for all lanes, the fallback lane included.
  Order of magnitude: 2 of the 3-4 runs per PR on this PC (about 50-60 minutes, minus what #733 already takes).
Cost: about +130/-0 in Part 1 (one module, one switch row, a few call sites); Part 2 net negative (about -150/+90).
  A new trust path: the carry (git facts only). The proof file already exists in the trust folder.
Changeability: the carry is one function behind one switch; Part 2 keeps the per-file cache and the reader API
  (`proofFor`), so CI-written proofs or the import map (#612) can be added as another writer or a finer input set.

**Metrics (owner's track criteria).** Goal: faster ship. Gain: re-review rounds avoided per PR (Part 1), CI minutes
avoided per PR on this PC (Part 2). The first number to collect before building, from `facts.jsonl` and git of the last
20 merged PRs: how many had a verdict APPROVED at a head that was later replaced only by merge-ins (the carry
candidates), and how many of those the rule 2a-2e would have carried. After Part 1: the count of `approved` facts with
`carried` against the count of fresh review rounds per PR. For Part 2 the gate's seconds must be recorded first (a green
gate writes none in `runs.jsonl`, `merge.js:107`): one `gate` line with seconds and lanes reused/run per merge.

## Rollout

- Part 1: owner switch `approvalCarry` (default `on`), table row, `trickster switch` prints it, the doctor lists it.
  No config key, no migration step (`scripts/lib/migrations.js` unchanged). A config file that names it is not needed.
- Part 2: no new config key. Proof files are new content in the trust folder; old `checks.json` greens are read for
  one release as the fallback of `proofFor` only for a full certificate at the exact sha, then dropped (a migration
  step is not needed: a missing proof means the lane runs).
- Order: Part 1 merged and one carry seen in a real merge (audit line) before Part 2 starts. The Part 1 PR is gated
  with the carry off for its own merge.

## Contract

Threat model: a sloppy agent (CLAUDE.md, trust model 05-12), not a hostile one. The carry and the proof never trust an
agent's word; each is derived from git objects and facts the tools wrote.

Edge cases, each settled:
- A PR adds a commit after approval: not a merge commit, 2b: no carry; the new head gets its review.
- A rebase or a forced push: H is not an ancestor of H2, 2a: no carry. A stale local ref: the gate fetches the PR ref
  and the base itself and compares the fetched sha to `headRefOid` before and after (as `testsFirstAtHead`); a fetch
  that fails means no carry; a verdict sha whose object is missing locally means no carry.
- A merge of main with conflicts resolved by hand: `merge-tree` exits 1 or the tree differs, 2c: no carry. A merge with
  no conflict but an extra hand edit ("evil merge"): the tree differs, 2c.
- The Version commit the merge adds (#733, #445 part 2; owner decision 09-12, option a): a carry chain may END in one
  `versionParent` commit V (a non-merge commit whose parsed JSON differs from its parent by `version` alone). 2b allows
  that single last commit; rule 2d drops the version files (`package.json`, the plugin manifest) whose parsed JSON
  without `version` equals the base's, so V's bump never counts as a PR path. A rerun at V after a failed wait needs no
  fresh review. Today no code reads a verdict through `versionParent` (only lane greens do, `merge.js:214`,
  `dev-release.js:161`); the carry is the first. Two steps back never count.
- A later objection (2f): CHANGES at an intermediate head H1, then a further merge-in: no carry.
- Two merge-ins in a row: the chain of 2b holds any number of clean merges; each is checked by 2c, and the whole set by
  2d against the final base tip.
- A docs-only change in main: no PR path moves, the carry holds. A docs change in main to a file the PR also edits:
  its blob moved, no carry.
- Windows paths: only repo-relative path strings as git prints them (`-z`), never compared to the file system; no
  `fs` read of the working tree (blob ids make `autocrlf` irrelevant); argument arrays; `fs.realpathSync.native`
  wherever a folder is compared. A case-only rename shows as a path change: no carry.
- `merge-tree` differs across git versions: a different result tree means no carry, never a wrong carry.
- The base moves between the carry and the merge: the carry is recomputed in `ready` at the merge; the `upToDate`
  re-check stays.

Bug classes to guard with a test each: a carry over a head the PR head does not descend from; a carry after an added
commit; a carry over a hand-resolved or "evil" merge; a carry that ignores a changed PR file; a carry that ignores a
second base-side parent outside the base; a carry written by the hook or from an agent's claim; a carry on a missing or
unreadable git fact; a carried fact standing for a third head; the security carry over a moved strict path; a proof
used after its lane's file, command, node major or platform changed; a proof written for a dirty tree or after a red;
a proof key that differs under `autocrlf`; a CI-written proof read by the local gate.

## Test plan

Tests first, per part, in `test/unit/` or `test/journeys/` (a lane runs them). Names are proposals.

**Part 1** (`test/unit/approval-carry.test.js` rule tests on a temp repo with spaces and non-ASCII letters;
`test/journeys/approval-carry-merge.test.js` the gate with a fake `gh`):
1. J1: a clean merge of main into an approved PR: the merge carries both approvals, prints "approval carried from",
   the `approved` fact holds `sha`, `carried.from` and `files`.
2. J2: two merge-ins in a row carry; a docs-only change in main carries.
3. J3: main changes a file the PR changes (clean merge): no carry, the refusal line names 2d; on a strict file BOTH
   the security and the card carry are refused (value 3: one rule, no card exemption).
4. R1 to R6, one per refusal: a commit added after approval; a rebase (H not an ancestor); a conflict resolved by hand;
   a clean merge plus a hand edit (tree differs); a merge whose second parent is not in the base; a PR path removed
   and re-added with the same blob (carries) versus a changed mode (no carry).
5. R7: a missing object, a failed fetch, a `merge-tree` error exit, a timeout: no carry, fail closed.
6. R8: the switch off: no carry; the reviewer's stop hook never writes a carried fact; an `approved` fact at H2 stands
   for H2 only.
7. R9: a chain ending in one Version commit carries (rerun at V, no fresh review); two steps back do not count; the
   Version commit adds no PR path (version files with the base's JSON apart from `version` are dropped from `P(x)`).
8. J4: the train's `ready` carries for a member behind the base.
9. R10: CHANGES at an intermediate head, then a further merge-in: no carry; an open round-cap question or a Done story:
   no carry; `approvedShas` returns the latest APPROVED ancestor per role and null when none.
10. R11: a `merge-tree` result that differs from a mimic of Update branch's parent order, or exits 129: no carry (local
   merges only are tested; GitHub's own merge is not).

**Part 2** (`test/unit/proof-key.test.js`, `test/journeys/proof-reuse.test.js`):
1. J1: main changes a file no lane watches: every lane hits, no worktree built, the line "proof <lanes>; running none".
2. J2: main changes one lane's file: only that lane runs, the others hit (R3).
3. J3: the Version commit gate hits for all lanes including the fallback lane (R4); `evidence` and `behindPlan` are gone.
4. R1: a lane's command, a node major, a platform or `env.pass` changes: the key changes, the lane runs.
5. R2: `autocrlf` true and false give one key; a version-only difference gives one key; a torn proof file runs the lane.
6. R3: a dirty tree writes no proof; a red lane removes the proofs of its key; a CI-shaped proof file is never read.
7. R4: the fallback gate (row 8) reads and writes proofs under the base's lane entries; a PR touching a hook or gate
   file reads none.
8. R5: a lane with no `files` (and `local-check`, `screenshot`) keys on the whole tree: change one source file and that
   lane runs again.
Part 1 must not touch `proofFor` or anything of Part 2.

## Status

Refinement round done, owner answers applied (09-12): the spec-reviewer and the builder-pass read found 7 must-fixes
(later CHANGES, strict card carry, Version commit, lane without files, merge-tree variability, how H is found, the
settle path); the owner took all, and chose the Version commit option a. Next: the first metric (one script run over the
last 20 merged PRs, a builder step before Part 1), then the test-writer's tests-first commit of Part 1.

Part 1 built (feature/a-611-part1): `scripts/ship/approval-carry.js`, the switch row, `settle`'s `opts.carry`, `merge.js`'s one
call (the train shares `ready`); `dev-release.js` needed no call of its own (nothing there reads a verdict; a rerun at the Version
commit asks the carry through `ready`). Part 2 not started.
