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

Values (built from D1 to D3; a value not in D1 to D3 is marked "builder's choice, open" in Status):

1. **New keys, exactly two** (both optional, both in each profile; every other key is reused unchanged):
   - `prGate.profiles.<name>.proof`: `"ci"`, `"local"` or `"train"`. Defaults: quick `ci`, standard `ci`, strict `ci` (D2 refinement). Quick keeps today's shape: `local: none`, `ci.runs: ["linux"]`,
     `ci.required: ["linux"]` (the name `check (ubuntu-latest)`).
   - `prGate.profiles.<name>.ci.parallel`: boolean. Defaults: quick `false`, standard `true`, strict `true` (D1).
   `local` (`full|affected|none`), `ci.runs`, `ci.required`, `ci.minutes`, `review` keep their meaning and defaults.
2. **Proof modes** (one per PR; the merge reads exactly one):
   - `ci`: the proof is the required runs (the pick of `prGate.requiredChecks`, plus strict's `ci.required`, as today on the
     GitHub route). The merge gate runs no local lane run of its own; `local` still says what `ship` runs before the push.
   - `local`: the proof is one local run of every lane (the merge gate's local gate over the final tree, a full run whatever
     the `local` knob says) that is green at the head being merged. The merge does not wait for, and does not read, CI.
   - `train`: the PR merges only through `merge --train`; the proof is the train's one gate run on the tip of the group
     (every lane), after the PR's own ship ran its `local` knob once. `merge <pr>` by hand refuses a PR whose profile says
     `train`, naming `trickster merge --train`.
   Never both: a profile has one `proof`; the other source is not read, so a red CI run under `local` or a missing local run
   under `ci` never blocks. An opt-in for both is not built (Alternatives).
3. **The route wins over the mode.** With `prGate.ci: "local"` (no GitHub route) the effective proof is `local`, whatever
   the profile says; `merge --train` on that route still reads `train` as written. `trickster profile` and the merge
   print `proof: local (route local)`. With the GitHub route, `ci` needs a non-empty `ci.required` (value 7).
4. **Effective settings** = the chosen profile's table (story, else clone, else the base's default; the base's config
   defines the table, never the branch's), overlaid by the knob overrides of the same story or clone (value 5). Forced
   strict (D3): on the existing forced paths only (`riskyHit`: hooks, the merge gate, the CI workflow, `trickster.config.json`,
   `runtime.protected`, the router's risky paths, an unread base or diff) the profile becomes `strict`, and `proof` becomes
   the stricter of the user's effective proof and strict's table proof (order `local` < `train` < `ci`). `ci.parallel` is
   shape, not safety: it is never forced and always follows the user's effective value. No other rule may be stricter
   than the user's setting: a code path that reads a mode and forces anything outside D3 is a bug (test row 9).
5. **`trickster profile` verbs** (the command stays the one entry; every call asks, as today):
   - `trickster profile [<name> | --clear] [--story <id>]` unchanged: choosing a name chooses all its knobs.
   - New options on a choice or alone: `--proof ci|local|train` and `--ci-parallel on|off`, with or without `--story`.
     They are overrides of the one knob for this clone or story, kept beside the name; `--clear` removes the name and the
     overrides, `--clear --proof` or `--clear --ci-parallel` removes one override. Choosing a different profile name keeps
     the overrides (they follow the person); the output says so.
   - Print: the profile line gains `proof <mode> · parallel on|off` and the source of each (profile, override, forced, route).
   - An agent may print or choose `strict` only (as today); both new options are refused for an agent, whatever the value.
   State: `<trustDir>/profile.json` = `{ clone, knobs: { proof?, parallel? }, stories: { <id>: { profile, knobs?, at, by } } }`;
   a story's overrides end with its `merged` fact like its name. Every change writes the `profile-set` fact with the
   knobs (`data.knobs`), shown by check and merge. An unknown mode or key is refused; a hand-edited unknown value counts as
   not set and is reported (as an unknown name does today).
6. **Owner proof (Allow tap).** No new rule: setup and update already write `ask` rules on the verb `trickster profile`
   (Bash and PowerShell forms) and a `deny` for editing the profile file; the new options are arguments, so the same rule
   covers them. The tap is the only proof that the owner, not an agent, loosened a proof or the parallel setting. The
   dashboard switch writes the same fields from the server behind its start token. The per-story/clone state is outside
   every branch, so a PR cannot loosen its own proof (check-profiles value 7 holds).
7. **Config check** (`config-profiles.js errors`, restating check-profiles value 5): some proof run must be real. `proof: ci`
   with empty `ci.runs` or `ci.required` is refused ("proof ci needs a required run"; quick satisfies it: linux runs and is required); `local` and `train` need no CI run, so
   `ci.runs: []` with `local: none` is accepted only when `proof` is `local` or `train` (the proof is a full run). A
   profile with `proof: train` under `prGate.ci: "local"` is accepted. The old refusal "default profile local none with ci
   local" falls with value 3 (the route makes the proof `local`, a full run). `trickster profile` no longer refuses a
   `local: none` profile on the local route for the same reason. Unknown keys and non-boolean `parallel` are refused naming the key.
8. **`prGate.ciParallel` is removed** (D1) by format step 16 (value 10). The schema and `DEFAULTS` lose the key; a config
   that still stores it is refused after the step, naming `prGate.profiles.<name>.ci.parallel`.
9. **One workflow text, parallel and serial chosen at run time** (the smallest design that keeps "the merge gate refuses a
   workflow that differs from the generated one"; why: a repo-level file cannot hold a per-clone or per-story choice, and
   two texts chosen by a repo-level setting would put the choice back in a PR). `generate(undefined, limits)` returns
   ONE fixed text: the parallel form of #705 (plan, lane matrices, result jobs). The plan job picks the shape:
   - a pull request run reads the label `trickster-serial` on the PR (passed as an environment variable to
     `check --plan --serial`, never spliced into a shell); with the label the plan prints `lanes=["_all"]`, and the one lane
     job `lane _all (<system>)` runs `approve --all` then `check --no-post` (today's one-job body: cheap gates and every
     selected lane). Without the label the plan prints the lane list as in #705.
   - push to main, the nightly run and a by-hand run read the base config's default profile's `ci.parallel`
     (`--plan --all`; serial prints `["_all"]`).
   - `ship` sets or removes the label before its push from the effective `ci.parallel` (forced or not; parallel is never
     forced), so the first run of a head has the right shape; the workflow's `pull_request` types add `labeled` and
     `unlabeled`, and the concurrency group cancels the older run of a changed label.
   The label is forgeable by anyone with triage rights; that is harmless: both shapes run every lane the plan selects, the
   result jobs keep their names and the verdict rule (`ci-verdict`, a green never covers fewer lanes), and the merge gate
   compares the file, not the label. The lane name `_all` is reserved: a config lane of that name makes the plan red.
   `kindOf` already reads `lane <name> (<system>)` and needs no change. The workflow compare (`ship/ci-workflow.js`)
   accepts as the BASE file: the new text, either old fixed text (one-job, parallel of #705) and the saved legacy pins; the
   HEAD must equal the new text. So a repo moves once, in one workflow PR (value 11), and `ciParallel` no longer reaches the file.
10. **Migration, format 16** (`migrations.js`, `config.js` FORMAT 15 to 16, optional keys written to every existing profile):
    `proof` per profile where absent (quick `ci`, standard `ci`, strict `ci`) and `ci.parallel` per profile where absent:
    the old `prGate.ciParallel` when it was stored (true or false for all three), else the defaults (quick off, standard and
    strict on); then `prGate.ciParallel` is deleted. A project with no `profiles` block gets no block (defaults apply, as at
    step 9). Notice, in plain words, names what changed: "every profile now names its proof (all three: ci, as before); standard and strict now run CI as parallel lane jobs (restore:
    prGate.profiles.<name>.ci.parallel false, or trickster profile --ci-parallel off for you); prGate.ciParallel is gone".
    A project on `prGate.ci: "local"` gets the keys with the same defaults and the route rule (value 3).
11. **Generated-file transition.** Format step 16 does not write the workflow; `trickster update` prints the one command
    (`trickster update --workflow`, existing) and the PR it makes is the one workflow PR. That diff touches `.github/` (a
    forced-strict path), so the PR runs strict and the merge gate judges it with the base's text (old, accepted) against
    the new text.
12. **Shown and recorded.** The profile line (`profile-gate.js lineOf`) gains `· proof <mode> · parallel on|off`. The
    `merged` fact gets `proof: "<mode>"` (as `behind: true`): the record of how that PR was proven; a merge whose fact
    says `local` carries the head sha of the full run.

## Touches

**Changed (build):** `scripts/lib/config-profiles.js` (SCHEMA, DEFAULTS, `errors`, `words`), `scripts/lib/config-ci.js`
(drop `ciParallel` from SCHEMA and DEFAULTS), `scripts/lib/config.js` (FORMAT 16), `scripts/lib/migrations.js` (step 16),
`scripts/lib/profile.js` (`knobs` in state, `profileAt` returns `proof` and `parallel` and their sources, `change` takes
knobs), `scripts/profile/cli.js` (`--proof`, `--ci-parallel`, print), `scripts/ship/profile-gate.js` (`lineOf`),
`scripts/ship/merge.js`, `scripts/ship/merge-gate.js`, `scripts/ship/ci-merge.js` (read one proof; `train` refusal for
a hand merge), `scripts/ship/train.js` (merge only train-proof PRs from the proof side; the `merged` fact's `proof`),
`scripts/ship/ship.js` (the label), `scripts/ship/ci-workflow.js` (compare list, `headText`), `scripts/install/ci-file.js`
and `scripts/install/ci-workflow.js` (`generate` without the form argument; `plan` step with `--serial`),
`scripts/install/trickster-ci-parallel.template.yml` (becomes the one template; `pull_request` types; label env),
`scripts/install/trickster-ci.template.yml` (kept only for the BASE compare of old files), `scripts/lanes/plan-line.js`
(`--serial`, `_all`), `scripts/lanes/check.js` (flag pass-through, only if under 260 lines), `scripts/story/facts.js` (the
`proof` field of `merged`, only if the field list is fixed), `docs/specs/check-profiles.md`, `docs/specs/parallel-ci-jobs.md`,
`docs/specs/gates-read-profile.md` (each: a pointer line to this spec), `docs/checks.md`, `CHANGELOG.md`.
**New:** `docs/specs/profile-proof.md`; tests `test/unit/profile-proof-config.test.js`, `test/unit/profile-proof-state.test.js`,
`test/journeys/profile-proof-merge.test.js`, `test/journeys/profile-proof-workflow.test.js`.
**Old tests to re-check** (rewritten only where they read the removed key or the two-text form; a miss is named a spec
miss): `test/install/parallel-ci-jobs-config.test.js`, `test/install/parallel-ci-jobs-workflow.test.js`,
`test/check-profiles-config.test.js`, `test/check-profiles-effective.test.js`, `test/check-profiles-migration.test.js`,
`test/gates-read-profile*.test.js`, `test/required-ci-run.test.js`, `test/dev-config-format.test.js`, `test/ci-route*.test.js`.
**Later, not in this build:** this repository's own `trickster.config.json` (format 16 and the new workflow, one pin chore
after the dev tag, as check-profiles value 12) and `.github/workflows/trickster-ci.yml`.
**Lanes:** unit, journeys, install, merge, docs. The build is risky-route (merge gate, hooks of CI, config format).

## Alternatives and non-goals

- **Two workflow texts, the file chosen by the base default's `ci.parallel`:** keeps #705's shape, but then the clone's or
  story's choice never reaches CI and changing it needs a PR: refused (D1).
- **Per-profile files or a matrix over profiles:** one file per repo is the generator's contract; refused.
- **Plan reads the choice from the head's config:** forgeable by the branch and would let a PR loosen its own gate (check-profiles
  value 7): refused. The label is shape only.
- **Both proofs (`ci` and `local`) by an opt-in key (`proofBoth`):** D2 says one proof; build it only when a project asks.
- **Skipping the CI run when the proof is `local` or `train`:** saves minutes but needs the plan to print an empty plan
  and the result jobs to go green with no lane; a fail-closed rule of #705 (empty plan is red) says no. Not built; CI runs
  and is simply not read. Listed as the first follow-up.
- **Making `proof` a repo-wide key:** D1 and D2 put it in the profile.
- Not changed: protected branches, secret scan, pinned-copy SHA check, tests-first, `prGate.testsFirst`.

## Design probe

Gates per proof: `ci` reads the required runs (the GitHub route's wait, unchanged); `local` reads the merge gate's local
gate (every lane) at the merged head; `train` reads the tip run of the train. A PR is judged by exactly one.
Uncovered: a forged label (shape only); GitHub protection requiring the CI name under proof local (Open 1); unread CI minutes under local.
General form: a proof is a name with a reader; adding a fourth mode (a remote runner, #674) adds a reader and one enum value.
Wins: a user switches between waiting on CI and running locally in a session.
Cost: one more profile knob pair and a state field; a `local` proof costs a full local run (about 17 min on this repo).
Changeability: the modes live in one switch in `ci-merge.js`; the shape in the plan step; the defaults in `config-profiles.js`.

## Rollout

Optional keys plus format step 16, so `trickster update` migrates a config with the notice of value 10. The workflow text
changes once (value 9), so every repo on `prGate.ci: "github"` gets one workflow PR from `trickster update --workflow`;
the merge gate refuses that first PR with the older installed generator (as #705), so the owner merges it on GitHub once
`check (ubuntu-latest)` is green. Until it lands the old files stay valid (the compare accepts both old texts). Order: this
PR (product), then the pin chore of this repository (format 16, new workflow), then the real run (a quick PR proven
by Ubuntu CI, a standard PR in serial by `trickster profile --ci-parallel off`, a train of two PRs).
Rollback: `trickster update` is forward only, so rollback is by settings, each at once: `proof: "ci"` in every profile
restores today's reading; `ci.parallel` on or off per profile restores either shape; reverting the generator needs the old
tag and `trickster update --workflow`. The old `ciParallel` value is kept in the notice, never lost.

## Contract

Check names `check (ubuntu-latest)` and `check (windows-latest)` and their meaning stay: a green result job never covers
fewer lanes than today. New config keys: `prGate.profiles.<name>.proof`, `prGate.profiles.<name>.ci.parallel`; removed:
`prGate.ciParallel`. New CLI: `trickster profile --proof <mode>`, `--ci-parallel on|off`, `check --plan --serial`. New
label `trickster-serial`, lane name `_all`, `merged` fact field `proof`, `profile.json` field `knobs`.
Threat model: a sloppy agent or a PR that edits files. Classes: a branch loosening its own proof (the table is the base's,
the choice outside every branch); an agent loosening a proof or the shape (owner-only, Allow tap); a proof read from the wrong
source (one mode, one reader, test row 6); a forged label (shape only); a workflow that differs from the generated one
(compare unchanged in force); a forced-strict path keeping a loose proof (value 4); a stricter-than-user rule outside D3.

## Test plan

Marks: lasting = keeps proving the rule; transitional = proves the migration only (deleted after the pin chore).
`test/unit/profile-proof-config.test.js`:
  1. (lasting) defaults: quick `ci`/off (`local: none`, runs and required linux), standard `ci`/on, strict `ci`/on; a non-boolean `parallel` and an unknown `proof` are refused naming the key.
  2. (lasting) `errors`: `proof ci` with empty `ci.required` refused; `local` and `train` with `ci.runs: []` and `local: none` accepted.
  3. (lasting) the route rule: `prGate.ci: "local"` makes the effective proof `local`; GitHub route keeps the profile's.
`test/unit/profile-proof-state.test.js`:
  4. (lasting) overrides: story over clone over the table; `--clear --proof` removes one override; a name change keeps them.
  5. (lasting) an agent's `--proof` and `--ci-parallel` are refused for any value; the owner's are kept; the `profile-set` fact holds the knobs.
  6. (lasting) one reader: `proof local` ignores a red CI run, `proof ci` ignores a missing local run, `train` refuses `merge <pr>` by hand.
  7. (lasting) forced strict takes the stricter proof (a user `local` becomes strict's `ci`; a user stricter than strict stays) and never changes `parallel`.
  8. (lasting) `ci.parallel` off for the user stays off on a forced path.
  9. (lasting) no other force: a table-driven check that the only code paths producing a stricter-than-user value are the forced paths.
`test/journeys/profile-proof-merge.test.js` (fake `gh` and git, as the merge journeys):
  10. (lasting) a PR under a user-set `--proof local` merges after one local full run, CI unread; the `merged` fact says `proof: "local"` with the head sha.
  11. (lasting) a train of two `train` PRs: one tip run, both merged, each fact `proof: "train"`.
`test/journeys/profile-proof-workflow.test.js` (through `trickster setup` and `check --plan`):
  12. (lasting) the generated file is one text with the plan job, matrices and result jobs; no `parallel` argument exists.
  13. (lasting) `check --plan --serial` prints `["_all"]`; without it the lane list; a lane named `_all` exits 1.
  14. (lasting) the merge gate accepts a BASE file of either old text and a HEAD equal to the new text; refuses a changed head.
  15. (lasting) `ship` sets the label for an effective `ci.parallel` off and removes it for on, forced or not.
  16. (transitional) format step 16: a stored `ciParallel` true/false lands in all three profiles and the key is gone; absent uses the defaults; the notice names both restores; a second run changes nothing.
Not tested by a fixture (the pin chore's real run): the label on a real PR run, `labeled` re-runs, billed minutes.

## Status

10-12: specced from the owner's decisions D1 to D3 (recorded in Spec values). Nothing built; next: the tests-first commit.
Open (owner), each with the recommended default the build uses unless told otherwise:
1. **Branch protection vs a non-CI proof.** On GitHub a protected base that requires `check (ubuntu-latest)` refuses a merge
   proven by `local` or `train`. Recommended: `proof local` and `train` are accepted only when the base's required names
   the gate reads do not include the generated names for that profile's route; otherwise `trickster profile` and the config
   check name the mismatch and the merge says so. Needs the owner's call on whether a project drops the protection.
2. **How a per-clone or per-story `ci.parallel` reaches CI.** Recommended: the PR label `trickster-serial` set by `ship`
   (value 9); alternatives (a commit trailer, a workflow-dispatch input) cost more. Pushes to main use the base default.
3. **CI still runs under `local` and `train`** (unread, minutes spent). Recommended: accept for v1; first follow-up is a
   label-driven empty plan.
4. **Train proof for a single ready PR** (a train of one). Recommended: `merge --train` accepts it; `merge <pr>` still refuses.
5. **Forced strict raising `proof` only, never `parallel`** (value 4, from D3's "everything else follows the user's setting").
   Recommended: as written.
Closed 10-12: the old open item "quick under local proof costs a full local run" is gone: the owner refined D2, quick is `ci` on Ubuntu
(`local: none`), so no 17-minute local run and nothing to decide. `ci.parallel` for quick stays off (one Ubuntu job).
