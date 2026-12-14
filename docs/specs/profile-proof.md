<!-- template: spec v3 -->
# A profile chooses how a PR is proven: ci, local or train; parallel CI is a profile setting (#870)

Goal: one proof per PR, chosen by the profile the user works in, and the user changes it during a session with
`trickster profile`, no PR. Today a PR is proven twice (a local run, then Ubuntu CI), and the parallel-CI switch
(`prGate.ciParallel`, #705) is repo-wide, so a person cannot choose how their own PR runs.
Who: every project; the merge gate, `merge --train`, `ship` and the generated CI workflow read the result.
Reuse: `prGate.profiles` (`config-profiles.js`: `local`, `ci.runs`, `ci.required`, `review`), `profileAt` and the
clone/story state of `scripts/lib/profile.js`, `trickster profile` (`scripts/profile/cli.js`), the merge gate
(`merge-gate.js`, `ci-merge.js`), `merge --train` (`train.js`), `generate` and the workflow compare
(`install/ci-workflow.js`, `ship/ci-workflow.js`), the parallel plan (`check --plan`, `plan-line.js`), the `merged` fact's
extra fields (as `behind`, #866), migration steps (`migrations.js`).
Extends: `check-profiles.md` (#641), `gates-read-profile.md` (#677), `parallel-ci-jobs.md` (#705).
Not included: skipping CI runs when the proof is local (Alternatives); macOS; user-defined profiles (still three).

## Spec values

Owner decisions 10-12 (recorded verbatim, all owner-decided):

- **D1** "parallel CI lives IN THE PROFILE: prGate.profiles.<name>.ci.parallel, default on for standard and strict, off
  for quick; the merged repo-wide switch prGate.ciParallel (story 705) becomes the profile default or is removed with a
  config migration step in scripts/lib/migrations.js; users change it with `trickster profile` (clone or story) during a
  session, no PR needed; the owner's rule: workflow parts are settings users change during a session, not literals and not
  stricter than the user's setting."
- **D2** "proof modes ci, local, train; defaults quick=local, standard=ci, strict=ci; one proof per PR."
- **D2 refinement** (owner-decided, 10-12; owner words: "quick profile ci ubuntu for me"): quick proves a PR by CI on Ubuntu
  only, not by a local run. Defaults are now quick=ci, standard=ci, strict=ci. This replaces "quick=local" of D2.
- **D3** "A safety rule may force stricter than the user's setting ONLY on the existing forced-strict paths (hooks, merge
  gate, CI workflow, config: as `trickster` already forces strict for risky paths today); everything else follows the
  user's setting and can change during a session."

Owner answers, refinement round 1 (10-12, owner-decided): (O1) a `local` or `train` proof is accepted only when the repo's
`requiredChecks` is empty (any named check, generated or not, keeps `ci`); otherwise the merge names the mismatch and the PR stays on `ci`.
(O2) the shape reaches CI by a PR label set by `ship`. (O4, O5) accept for v1: CI runs unread under `local` and `train`;
a train of one PR is accepted. (O6) forced strict raises `proof` only, never `parallel`.

Values (built from D1 to D3 and O1 to O6; a value not in them is marked "builder's choice, open" in Status):

1. **New keys, exactly two** (optional, in each profile; every other key is reused unchanged):
   - `prGate.profiles.<name>.proof`: `"ci"`, `"local"` or `"train"`. Defaults: quick `ci`, standard `ci`, strict `ci`. Quick
     keeps today's shape: `local: none`, `ci.runs: ["linux"]`, `ci.required: ["linux"]` (`check (ubuntu-latest)`).
   - `prGate.profiles.<name>.ci.parallel`: boolean. Defaults: quick `false`, standard `true`, strict `true` (D1).
   `local`, `ci.runs`, `ci.required`, `ci.minutes`, `review` keep their meaning and defaults.
2. **Proof modes** (one per PR; the merge reads exactly one):
   - `ci`: the proof is the required runs, read as today on the GitHub route: the pick of `prGate.requiredChecks`, plus
     strict's `ci.required` (`strictAdds`). The merge gate runs no local lane run of its own, except for a config or workflow edit or an unread diff (below); `local` still says what `ship`
     runs before the push. A profile's `ci.runs` and `ci.required` only add names to what `requiredChecks` already requires.
   - `local`: the proof is one local run of every lane (the local gate over the final tree, a full run whatever the `local`
     knob says), green at the head being merged. It reuses the existing `route.fallback` path of `merge.js` (lines 175-205),
     including the moved-base re-check (`merge.js:208`): the verdict holds for the base it judged only. The merge does not
     wait for, and does not read, CI.
   - `train`: the PR merges only through `merge --train`; the proof is the train's one gate run on the group's tip (every
     lane), after the PR's own ship ran its `local` knob once. A train of one PR is accepted (O5). `merge <pr>` by hand
     refuses a PR whose proof is `train`, naming `trickster merge --train`; the check sits in `scripts/ship/proof.js`, called
     by `mergePr` and NOT in `ready()`, which the train shares.
   Never both: a profile has one `proof`; the other source is not read, so a red CI run under `local` or `train`, or a
   missing local run under `ci`, never blocks. An opt-in for both is not built (Alternatives).
3. **Which key wins (O1).** `prGate.requiredChecks` is the repo-wide GitHub protection; the profile's `proof` applies only
   when that protection names no check. If `requiredChecks` names any check (`check (ubuntu-latest)`, Windows, a custom
   name such as codeql), a `local`/`train` proof is NOT accepted: the effective proof stays `ci`, printed
   `proof: ci (requiredChecks names check (ubuntu-latest))`, and `trickster profile --proof local` prints the same mismatch.
   `config-ci.js errors` (it refuses `prGate.ci: "github"` without a generated name in `requiredChecks`) is relaxed only
   for a config whose every profile has proof `local` or `train`; any profile with proof `ci` keeps the refusal. The default
   config is all `ci`, so it never meets this. With `prGate.ci: "local"` (no GitHub route) the effective proof is `local`
   whatever the profile says (printed `proof: local (route local)`); `merge --train` there still reads `train` as written. That route keeps its local gate as before #870 (green status, lanes by diff, green lanes reused; no CI read unless `requiredChecks` is named): the full run with no reuse is for a local or train proof on the GitHub route (`proof.byProfile`).
4. **Effective settings** = the chosen profile's table (story, else clone, else the base's default; the base's config
   defines it, never the branch's), overlaid by the knob overrides of the same story or clone (value 5), then value 3. Forced
   strict (D3, O6): only on the existing forced paths (`riskyHit`: hooks, the merge gate, the CI workflow,
   `trickster.config.json`, `runtime.protected`, the router's risky paths, an unread base or diff) the profile becomes
   `strict` and `proof` becomes the stricter of the user's effective proof and strict's (order `local` < `train` < `ci`).
   `ci.parallel` is shape, not safety: never forced, always the user's effective value. A code path that forces anything
   else is a bug (test rows 9a to 9e). A PR editing the workflow gets proof `ci` (strict), whatever the user set. Owner 10-12: a PR that edits its own gate files
   (`trickster.config.json`, `.github/`) or has an unread diff is ALSO run by the base's local lanes on the PR head (one rule, `proof.prepare`,
   from `route.fallback`), beside its proof and strict's whole CI list, so a branch never judges its own gate alone; the `localGate`
   switch off skips it. Later a profile setting, default on (#884).
5. **`trickster profile` verbs** (one entry; every call asks, as today):
   - `trickster profile [<name> | --clear] [--story <id>]` unchanged: a name chooses all its knobs.
   - New: `--proof ci|local|train` and `--ci-parallel on|off`, with or without a name and `--story`; `trickster profile --proof
     local` alone is valid. They override one knob for this clone or story; `--clear` removes the name and the overrides,
     `--clear --proof` / `--clear --ci-parallel` remove one override. A later name keeps the overrides; the output says so.
   - Print: the profile line gains `proof <mode> · parallel on|off` and each one's source (profile, override, forced, route).
   - An agent may print or choose `strict` only; both new options are refused for an agent whatever the value, in the CLI
     before `change()` runs. `change()` takes a name-less call (today it ranks the name first and writes the `profile-set`
     fact only when the name changes): it writes the fact when the name OR a knob changes.
   State (the clone's profile file in the trust folder): `{ clone, knobs: { proof?, parallel? }, stories: { <id>: { profile,
   knobs?, at, by } } }`; a story's overrides end with its `merged` fact. The fact carries `data.knobs`. An unknown mode or
   key is refused; a hand-edited unknown value counts as unset and is reported.
6. **Owner proof (Allow tap).** No new rule: setup and update write `ask` rules on the verb `trickster profile` (Bash and
   PowerShell forms) and a `deny` for editing the profile file; the new options are arguments, so the rule covers them. The
   tap is the only proof that the owner loosened a proof or the shape. State is outside every branch, so a PR cannot loosen
   its own proof (check-profiles value 7). The dashboard switch is not extended.
7. **Config check** (`config-profiles.js errors`; restates check-profiles value 5): some proof run must be real. `ci.parallel`
   must be boolean, `proof` one of the three, unknown keys are refused naming the key. `ci.parallel: true` is refused when
   the config has a custom `prGate.localCheck` or `ui.screenshotLane` (a lane job never runs them, `plan-line.js:17-19`).
   No stored config is refused for an empty `ci.required`: a REPAIRS step (value 10) fills `ci.runs` and `ci.required`
   from the profile's defaults for a `proof: ci` profile that stored them empty, so the check can then require them. With
   `ci.runs: []` and `local: none` the config is accepted only when `proof` is `local` or `train` (the proof is a full run).
   The old refusal "default profile local none with `prGate.ci: "local"`" falls with value 3; `trickster profile` no
   longer refuses a `local: none` profile on the local route.
8. **`prGate.ciParallel` is removed** (D1) by format step 16 (value 10): the schema and `DEFAULTS` lose the key; a config
   that still stores it is refused, naming `prGate.profiles.<name>.ci.parallel`.
9. **One workflow text, shape chosen at run time** (smallest design that keeps "the merge gate refuses a workflow that
   differs from the generated one": a repo-level file cannot hold a per-clone choice, and two texts chosen by a repo-level
   setting would put the choice back in a PR). `generate(undefined, limits)` returns ONE fixed text: the parallel form of
   #705. The plan job picks the shape, ONE channel: the env variable `TRICKSTER_SERIAL=1`, read in `plan-line.js` (no flag:
   `check.js` is at its 260-line cap). The workflow sets it from `contains(github.event.pull_request.labels.*.name,
   'trickster-serial')` as a step `env:`, never spliced into a shell.
   - Serial: the plan prints `lanes=["_all"]`; the one job `lane _all (<system>)` runs `approve --all`, then per event: a
     pull request or by-hand run `check --no-post`; push to main and nightly `check --all --no-post` (today's one-job
     bodies). On push and nightly the Windows `_all` job runs too, as the Windows lane jobs do. Parallel: the lane list of #705.
   - The guard: `TRICKSTER_SERIAL` does NOT bypass the `plan-line.js` refusal; `check --plan` always refuses a project with a custom
     `localCheck` or `ui.screenshotLane`, whatever `ci.parallel`, event or variable. Such a project's workflow is the
     one-job form (value 7; step 16 writes `ci.parallel` false), which never calls `--plan`.
   - Push, nightly and by-hand runs read the base default profile's `ci.parallel` (a plan step reads it from the checkout's
     config). `ship` sets the label from the effective `ci.parallel` (forced or not).
   - Label mechanics: the workflow's `pull_request` types add `labeled` and `unlabeled`, and no job skips on a label
     event (a skipped required result counts as Success on GitHub), so every label edit re-runs CI. `ship` pushes first (`ship.js:135`) and opens the PR after, so it creates the label if missing and adds
     or removes it AFTER the PR exists: the first run of a head may have the other shape, and a `labeled` re-run follows.
     The merge treats a cancelled run (the first, cancelled by the concurrency group) as pending, never red.
   - A forged or removed label is harmless: both shapes run every lane the plan selects; the result jobs keep their names and
     `ci-verdict`; the merge gate compares the file, not the label. The lane name `_all` is reserved (plan red).
   - Compare (`ship/ci-workflow.js`): BASE accepted = the new text, the one-job text, a FROZEN copy of the #705 parallel text
     (`scripts/install/trickster-ci-parallel-705.template.yml`, so a repo on the old parallel file is not "hand-edited") and the
     saved legacy pins; HEAD must equal the new text. One workflow PR moves a repo (value 11).
10. **Migration, format 16**, in the new module `scripts/lib/migrations-16.js` (`migrations.js` is at 249 lines and gets a
    two-line entry; `config.js` FORMAT 15 to 16 is a one-line edit). Per profile where absent: `proof` (all `ci`) and
    `ci.parallel`: the stored `prGate.ciParallel` (true or false for all three), else the defaults; `false` for a config with a
    custom `localCheck` or `ui.screenshotLane`; then `ciParallel` is deleted. A `profiles` block is written when `ciParallel`
    was stored even if none existed (so its value is not lost); a project with neither gets no block (as step 9). The REPAIRS
    step (every update) fills empty `ci.runs`/`ci.required` of a `proof: ci` profile from the defaults. The notice: "every
    profile now names its proof (ci, as before); standard and strict now run CI as parallel lane jobs (restore:
    prGate.profiles.<name>.ci.parallel false, or trickster profile --ci-parallel off for you); prGate.ciParallel is gone".
11. **Generated-file transition.** Step 16 does not write the workflow; `trickster update` prints the one command
    (`trickster update --workflow`) and the PR it makes is the one workflow PR. It touches `.github/` (a forced-strict path),
    so it runs strict; the merge gate judges the base's old text (accepted) against the new text.
12. **Shown and recorded.** `profile-gate.js lineOf` gains `· proof <mode> · parallel on|off`. The `merged` fact gets
    `proof: "<mode>"` (as `behind: true`; `facts.js` accepts extra fields, no change); under `local` it carries the sha of
    the full run.

## Touches

**Changed (build), never growing a file at its cap (`merge.js` 260, `check.js` 260, `migrations.js` 249, `config.js` 251):**
`scripts/lib/config-profiles.js` (SCHEMA, DEFAULTS, `errors`, `words`), `scripts/lib/config-ci.js` (drop `ciParallel`;
`errors` relaxed per value 3), `scripts/lib/config.js` (FORMAT only), `scripts/lib/migrations.js` (one entry),
`scripts/lib/profile.js` (`knobs`, `profileAt` returns `proof`/`parallel` with sources, `change` name-less),
`scripts/profile/cli.js` (options, agent refusal before `change`, print), `scripts/ship/profile-gate.js` (`lineOf`),
`scripts/ship/ci-merge.js` (one reader per proof), `scripts/ship/merge-gate.js`, `scripts/ship/train.js` (`reuseFrom`
at line 101: members of each proof gated as stated in value 2; the `merged` fact's `proof`), `scripts/ship/ship.js` (label,
after the PR exists), `scripts/ship/ci-workflow.js` (compare list, `headText`), `scripts/ship/pr-checks.js` (a cancelled run
is pending), `scripts/install/ci-file.js`, `scripts/install/update.js` (the `--workflow` line), `scripts/story/watcher.js`
(one line), `scripts/install/ci-workflow.js` (`generate` without the form argument; env,
label `if`), `scripts/install/trickster-ci-parallel.template.yml` (the one template), `scripts/lanes/plan-line.js`
(`TRICKSTER_SERIAL`, `_all`), `docs/specs/check-profiles.md`, `parallel-ci-jobs.md`, `gates-read-profile.md` (a pointer line
each), `docs/checks.md`, `CHANGELOG.md`, `trickster.config.json` (the lane `files` entries of the new tests: lanes `unit`,
`install` and the lane holding the merge journeys; a lane-guard needs each test file in a lane). `merge.js` gets only a
one-line call into `proof.js` if it fits by moving a line out; else the call sits in `ci-merge.js`.
**New:** `scripts/ship/proof.js` (the one proof switch and the hand-merge refusal), `scripts/lib/migrations-16.js`,
`scripts/install/trickster-ci-parallel-705.template.yml` (frozen); `trickster-ci.template.yml` stays as the frozen one-job
text; tests `test/unit/profile-proof-config.test.js`, `test/unit/profile-proof-state.test.js`,
`test/journeys/profile-proof-merge.test.js`, `test/journeys/profile-proof-workflow.test.js`.
**Old tests to re-check** (rewritten only where they read the removed key or the two-text form; a miss is named a spec
miss): `test/install/parallel-ci-jobs-config.test.js`, `...-workflow.test.js`, `test/check-profiles-*.test.js`,
`test/gates-read-profile*.test.js`, `test/required-ci-run.test.js`, `test/dev-config-format.test.js`, `test/ci-route*.test.js`.
**Later, not in this build:** this repository's own `trickster.config.json` (format 16, new workflow): it moves in the pin
chore after the dev tag, because the pinned copy cannot read the new format before (the #846 window, `test/dev-config-format.test.js`).
**Lanes:** unit, journeys, install, merge, docs. Risky route (merge gate, CI workflow, config format).

## Alternatives and non-goals

- **Two workflow texts, the file chosen by the base default's `ci.parallel`:** the clone's choice never reaches CI and
  changing it needs a PR: refused (D1).
- **Per-profile files or a matrix over profiles:** one file per repo is the generator's contract; refused.
- **Plan reads the choice from the head's config:** a branch could loosen its own gate (check-profiles value 7); refused.
- **Both proofs by an opt-in key (`proofBoth`):** D2 says one proof; build it only when a project asks.
- **Skipping the CI run under `local` or `train`:** needs an empty plan and a green result job with no lane, against #705's
  fail-closed rule. Not built (O4); CI runs unread. First follow-up.
- **A repo-wide `proof` key:** D1 and D2 put it in the profile. Not changed: protected branches, secret scan, pinned-copy
  SHA check, tests-first, `prGate.testsFirst`.

## Design probe

Gates per proof: `ci` reads the required runs (unchanged); `local` the merge gate's local gate (every lane); `train` the train's tip run.
Uncovered: a forged label (shape only); GitHub protection requiring the CI name under proof local (value 3); unread CI minutes.
General form: a proof is a name with a reader; a fourth mode (remote runner, #674) adds a reader and one enum value.
Wins: a user switches between waiting on CI and running locally, or serial and parallel, in a session, no PR.
Cost: two profile knobs, a state field, one frozen template; a `local` proof costs a full local run (about 17 min here).
Changeability: the modes live in `scripts/ship/proof.js`; the shape in `plan-line.js`; defaults in `config-profiles.js`.

## Rollout

Optional keys plus format step 16 (value 10), so `trickster update` migrates a config and prints the notice. The workflow
text changes once (value 9): every repo on `prGate.ci: "github"` gets one workflow PR from `trickster update --workflow`; the
merge gate refuses that first PR (the installed generator is older, as #705), so the owner merges it on GitHub once
`check (ubuntu-latest)` is green. Old files stay valid until then (frozen texts). Order: this PR, then the pin chore of this
repository, then the real run (a quick PR on Ubuntu CI, a standard PR serial by `trickster profile --ci-parallel off`, a train).
Rollback is by settings only: an older package refuses format 16 (`config.js:76`, "config format newer than this package
knows"), so there is no downgrade. Each setting works at once: `proof: "ci"` in every profile restores today's reading;
`ci.parallel` on or off per profile (or `trickster profile --ci-parallel`) restores either shape; the workflow needs no
change for either. The old `ciParallel` value is kept in the notice, never lost.

## Contract

Check names `check (ubuntu-latest)` and `check (windows-latest)` and their meaning stay: a green result job never covers
fewer lanes than today. New config keys `prGate.profiles.<name>.proof`, `.ci.parallel`; removed `prGate.ciParallel`. New CLI
`trickster profile --proof <mode>`, `--ci-parallel on|off`; env `TRICKSTER_SERIAL`; label `trickster-serial`; lane name `_all`;
`merged` fact field `proof`; the profile state's `knobs` field. Threat model: a sloppy agent or a PR that edits files. Classes: a
branch loosening its own proof (base table, choice outside every branch); an agent loosening a proof or the shape (owner-only,
Allow tap); a proof read from the wrong source (one mode, one reader); a forged label; a changed workflow passing the compare;
a forced path keeping a loose proof (value 4); a stricter-than-user rule outside D3; a `local` proof where GitHub protection
requires CI (value 3); a moved base under `local` (re-check).

## Test plan

Marks: L = lasting (keeps proving the rule), T = transitional (proves the migration only; deleted after the pin chore).
`test/unit/profile-proof-config.test.js`:
  1. L defaults: quick `ci`/off (`local: none`, linux runs and required), standard `ci`/on, strict `ci`/on; non-boolean `parallel`, unknown `proof` refused naming the key.
  2. L `errors`: `ci.parallel: true` with a custom `localCheck` or `ui.screenshotLane` refused; `local`/`train` with `ci.runs: []`, `local: none` accepted.
  3. L route rule: `prGate.ci: "local"` makes the effective proof `local`; the GitHub route keeps the profile's.
  3b. L `requiredChecks` naming the generated check keeps a `local`/`train` profile on `ci` and prints the mismatch; `config-ci.js errors` stays for any `ci` profile.
`test/unit/profile-proof-state.test.js`:
  4. L overrides: story over clone over the table; `--clear --proof` removes one; a name change keeps them; `--proof` alone (no name) works and writes the `profile-set` fact with knobs.
  5. L an agent's `--proof` and `--ci-parallel` are refused for any value before `change()`; the owner's are kept.
  9a-9d. L one row per forced path (a hook file, the merge gate, the CI workflow, `trickster.config.json`): proof becomes strict's stricter value, `parallel` stays the user's; 9e: an unforced path raises nothing.
`test/journeys/profile-proof-merge.test.js` (fake `gh` and git):
  6. L one reader: under `local` a red CI run does not block and no CI wait happens; under `ci` a missing local run does not block; `merge <pr>` refuses a `train` PR, naming `merge --train`.
  7. L a PR under `--proof local` merges after one local full run; the `merged` fact says `proof: "local"` with the sha.
  8. L a moved base under `local`: the merge refuses "base moved during the wait".
  8b. L `local` proof on the GitHub route with a workflow edit in the diff: forced strict, proof `ci`, the CI wait runs.
  11. L a train of two `train` PRs: one tip run, each fact `proof: "train"`; a train of one PR is accepted.
`test/journeys/profile-proof-workflow.test.js` (through `trickster setup`, `check --plan`, the merge gate):
  12. L the generated file is one text (plan, matrices, result jobs, label `if`, `TRICKSTER_SERIAL` env); `generate` has no form argument.
  13. L `TRICKSTER_SERIAL=1 check --plan` prints `["_all"]`, without it the lane list; a lane named `_all` exits 1; a custom `localCheck` stays refused with it set.
  13b. L the serial `_all` body per event: PR `check --no-post`, push and nightly `check --all --no-post`, Windows `_all` on push and nightly.
  14. L the merge gate refuses a changed HEAD (written first: only this half fails before the build).
  14b. L the gate accepts a BASE of the one-job text, of the frozen #705 parallel text, and of the new text.
  15. L `ship` adds the label after the PR exists for effective parallel off and removes it for on; a forged or removed label leaves every lane covered.
  16. T format step 16: stored `ciParallel` true/false lands in all three profiles and the key is gone; absent uses defaults; custom `localCheck` gets `false`; a stored `ciParallel` with NO profiles block writes the block; the notice names both restores; a second run changes nothing.
  17. T the REPAIRS step fills empty `ci.runs`/`ci.required` of a `proof: ci` profile; a second run changes nothing.
Not tested by a fixture (the pin chore's real run): the label on a real PR run, `labeled` re-runs, billed minutes.

## Status

10-12: specced from the owner's decisions D1 to D3, the refinement of D2 and the owner answers O1 to O6 (all recorded in Spec
values); spec review round 1 applied (10 findings). Built 10-12 (Codex run 1, then run 2): the 6 test files pass (57 of 57), the old tests listed in the card pass; the merge journeys showed no hang alone (about 100 s for 10 tests; 3 files in parallel under load took 7 min). The unknown-key hint under prGate now names prGate.profiles.<name>.ci.parallel for any key (no code file names the removed key). Tests narrowed for the spec (values 2, 4, 9): the workflow-edit merge tests assert no local lane run; the stored-profiles deepEqual adds proof and parallel.
Open (owner), each with the default the build uses unless told otherwise:
1. **The label may leave the first run in the other shape** (value 9: `ship` pushes before the PR exists). Recommended: accept;
   the `labeled` re-run follows and the merge waits for the last head's run.
2. **`--proof local` on a repo whose `requiredChecks` names the CI check** stays on `ci` (O1); should the command also offer
   the one-line config change? Recommended: only print the mismatch, never edit the config.
Closed 10-12: "quick under local proof costs a full local run" (the owner refined D2: quick is `ci` on Ubuntu, `local: none`;
`ci.parallel` for quick stays off, one Ubuntu job); branch protection, label, CI unread, train of one and forced strict
(answered, O1 to O6).
