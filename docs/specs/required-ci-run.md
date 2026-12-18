<!-- template: spec -->
# Feature spec: the one required CI run, the other never blocks (story #673)

Goal: on the GitHub route a project picks its one required run; the other run of the generated matrix never blocks.
Owner 05-12: "for the profiles only one ci is required any one of them the other is then non blocking", picked "One
fixed, picked in config"; "both should work in their best optimized form". Threat model: agents are sloppy, not
hostile. Risky route. Settings: none new. Notifications: one printed line per read, one story log note (Part B).
Two PRs: **Part A** (this file) is the reading rule; **Part B** (`docs/specs/required-ci-run-part-b.md`) is the
owner's line, the story log note, the time limit and the legacy text. B builds after A merges.
Reuse: `errors`, `NAMES` (`scripts/lib/config-ci.js:9`, `:6`); `isRed`, `isRun`, `report`, `refusal`, `waitChecks`
(`scripts/ship/pr-checks.js:12`, `:14`, `:35`, `:45`, `:64`); `finalChecks`, `requiredFor`
(`scripts/ship/ci-merge.js:76`, `:92`); `workflowCheck` (`scripts/ship/ci-workflow.js:130`); `configOf`
(`scripts/install/setup.js:50`); `baseGate` (`scripts/ship/context.js:50`). New: one function, `kindOf`
(none exists: searched `anyRed`, `isRed`, `not required`, `statusCheckRollup`).
Not included: a reader for the nightly run (its own small story); a general `prGate.optionalChecks` list (later,
under #674); an enforced local run when this PC is the non-required system; the profile gate (#641 b2).

## Spec values

A1. **The pick is `prGate.requiredChecks`** (no new key). With `prGate.ci: "github"`, `errors` reads it:
   - no generated name: refused, `prGate.requiredChecks: prGate.ci "github" needs one of "check (ubuntu-latest)",
     "check (windows-latest)"`;
   - exactly one generated name: accepted; that run is required, the other is the non-required run;
   - both: accepted (both are waited for, both block, no run is non-required);
   - a name outside the generated two: accepted by the config check, as today; on github the merge refuses it
     ("not a trickster-ci pull_request run"). Decided: no config refusal, so no repair step.
   On `local` the key is read as today. #641 b2 reads this list only (A9).
A2. **Setup** (`configOf`): on github it adds `check (ubuntu-latest)` only when the list holds no generated
   name; it never adds the second and never removes one. Setup and update print one of:
   `Required CI run: <name>; the other never blocks (prGate.requiredChecks)`, or
   `Required CI runs: both block; remove one name from prGate.requiredChecks to make it non-blocking`.
A3. **One function decides for every reader**: `kindOf(entry, list, repo)` in `scripts/lib/config-ci.js`, with
   `entry` = `{ name, workflow, link }`, `list` = the base's full `requiredChecks` (never the filtered list of
   `requiredFor`), `repo` = `<owner>/<repo>`. It returns:
   - `required`: the name is in `list`;
   - `non-required`: the name is a generated name not in `list`, `workflow` is exactly `trickster-ci`, and `link`
     starts with `https://github.com/<repo>/actions/runs/` (owner and repository compared without case), any event;
   - `other`: everything else. A `repo` that is not `<owner>/<name>` (`^[\w.-]+/[\w.-]+$`), or a `list` that is
     not an array: never `non-required` (fail closed).
A4. **A non-required entry never refuses** in `refusal` and `waitChecks` (the early red throw too), whatever its
   bucket: pending, `fail`, `cancel` (a time-out or a replaced run), `skipping`, unknown. On github, on a fallback
   PR, on the train and on the dev channel. `refusal`, `waitChecks` and `report` gain two options: `repo`, separate
   from `github` (`github` also demands that a required entry is a trickster-ci run), and `list`, the base's full
   `requiredChecks`. `kindOf` reads only `list`, never the `required` argument (`requiredFor` filters that one).
A5. **Still blocks, unchanged**: a required name missing, pending or not `pass`; on a non-fallback github merge a
   required entry that is not a `trickster-ci` `pull_request` run of the repository; a red or cancelled entry of
   kind `other` (another workflow, a project's own CI, a third runner, a generated name with another workflow or
   link, a name with a hidden character or a trailing space); unread checks.
A6. **Local route**, said plainly: on a `ci: "local"` base the local check is the gate, and neither generated
   name is in the list, so both generated runs never block there, for good and not only during the switch. A red
   check of another workflow blocks as today (`merge.js:149`). `ci-route.md` value 2 and `ci-route-reuse.md`
   value 13 say "a red non-required check does not refuse" on local: they are corrected to this rule.
A7. **The readers that do not merge use the same function**: ship's line reads the BASE's list through
   `baseGate`, never the branch's config (`ship.js:138`). The rollup readers (`dashboard/prs.js:21` `ciOf`,
   `story/needs-you.js:16` `mergeable`, and the `statusCheckRollup` reader fed by `story/orchestrate.js:95`) map
   a rollup entry to `{ name, workflow: workflowName, link: detailsUrl }` and leave a `non-required` entry out of
   failure, pending and "every check green". A PR that can merge never shows as red-blocked. They are displays,
   never a gate; they read the main checkout's list. The merge decides; a display may disagree until the checkout
   is current. A rollup entry without `workflowName` (a commit status) is `other`. When ship cannot read the
   base's list (`baseGate` throws: base not fetched, no config on the base yet), `report` prints today's text
   with no `(not required)` mark and ship goes on; it never falls back to the branch's config.
A8. **The switch needs no bypass, in two PRs.** PR 1 (base still `local`): the generated workflow plus a config
   whose list holds only generated names; the old workflow file stays. The base's list and local gate judge PR 1,
   the old run stays green, a red generated run does not block (A6). PR 2 (base now `github`, a fallback PR):
   deletes the old workflow. Between them every other PR merges: the old name is no longer required and the old
   workflow is green or, when red, blocks as kind `other`. When the list held a name outside the generated two,
   setup prints: `Remove <names> from prGate.requiredChecks in this PR and keep their workflow file; delete the
   file in the next PR`. This repo's PR #246 already has that shape.
A9. **Profiles keep "one fixed, picked in config".** `check-profiles.md` value 4 is amended: `strict` requires
   the picked run only (table cell `linux, windows` becomes "the picked run"), and the sentence adding the
   profile's `required` to the list goes. `strict` then means: every lane, the full local run and the risky review;
   the second system still never blocks. `config-profiles.js:7` default `strict.ci.required` becomes `["linux"]`.
   No repair step: a stored `required` with both names stays schema-valid, update leaves it, and no gate reads
   it (`trickster profile` still prints the stored value).
   Amended for `strict` by `gates-read-profile.md` C1 and C2 (#677 part 1b): on a GitHub-route merge `strict` also
   requires the systems of `strict.ci.required`, whose default is both again; `quick` and `standard` stand.
A10. **Label guard**: `workflowCheck` reads its labels from the list plus both generated names
   (`ci-workflow.js:139`): a PR cannot change another workflow to name a job like either run.
A11. **A PR that edits the pick** is a fallback PR judged by the base's list. Merge prints `note: this PR changes
   prGate.requiredChecks from <a> to <b>; the base's list judged this merge`. Both lists go through `clean`, each
   clipped to 200 characters. A head config that cannot be read: no note. The note never refuses.
A12. **No run started**: the 2 minute refusal reads `no CI run started for <name> (Actions may be disabled, or a
   fork run waits for approval)`. A private repository with Actions off stays on `ci: "local"`.
A13. `NAMES` is the exemption list: a comment says a new entry changes who blocks (a gate change), and a test
   holds it equal to the matrix names `generate` writes.

## Touches

Grep 05-12 on origin/main 58b712c (lines, added). Part A only; Part B's are in its file.

**Files and callers**
- A1, A3, A13 `scripts/lib/config-ci.js` (15, +15): `errors` (caller `scripts/lib/config.js`), `kindOf`.
- A4 `scripts/ship/pr-checks.js` (90, +8). Callers of `refusal`: `merge.js:77`, `:146`, `:149`; `ci-merge.js:87`;
  `dev-release.js:143`, `:147`; `train.js:146`, `:149`. Callers of `report`: `merge.js:76`, `:148`;
  `ci-merge.js:86`; `ship.js:138`; `dev-release.js:146`; `train.js:148`. Each passes `repo` and the full base list.
- A4, A11 `scripts/ship/merge.js` (187, +6), `ci-merge.js` (95, +3), `dev-release.js` (162, +2), `train.js`
  (236, +2). A7 `scripts/ship/ship.js` (166, +2), `scripts/dashboard/prs.js` (59, +4),
  `scripts/story/needs-you.js` (55, +3), `scripts/story/orchestrate.js` (160, +2: `workflowName`, `detailsUrl`
  come with `statusCheckRollup`). A12 the message in `pr-checks.js:84`.
- A2, A8 `scripts/install/setup.js` (202, +6). A9 `scripts/lib/config-profiles.js` (38, +0, one value).
  A10 `scripts/ship/ci-workflow.js` (155, +1).
- Docs: `docs/checks.md` lines 72, 94-95 ("Any failed or cancelled check blocks"), 100-102 (fallback), 104 (setup
  adds one name), plus the local rule of A6 and the Windows runner cost; `docs/specs/ci-route.md` values 1, 2, 4,
  6, 8; `docs/specs/ci-route-reuse.md` value 13 (lines 102-113) and its test lines 175-179;
  `docs/specs/check-profiles.md` value 4, lines 31-33 ("logged on the story" becomes "printed"), 61-63, 75;
  `skills/ci-failure/SKILL.md`, `skills/ship-a-branch/SKILL.md` line 28, `agents/ci-fixer.md` (a red
  non-required run is no failure to fix first); `CLAUDE.md` lines 59-60 and `README.md` lines 118-119 (in #672's
  PR, with B's honest wording).

**Old tests** (changed in A's tests-first commit)
- `test/ci-route.test.js`: "config: ci github refuses requiredChecks lacking the ubuntu check..."; "waitChecks: a
  red check that is not required refuses" (splits by kind); "waitChecks: a required check still missing after 2
  min..." (the longer message).
- `test/ci-route-setup.test.js`: "setup adds both check names to requiredChecks...".
- `test/ci-route-merge.test.js`: "a fallback PR is still blocked by any red check...".
- `test/check-profiles-config.test.js`: the `strict` default. `test/helpers/ci-clock.js`, `test/helpers/profile.js`:
  both names required (a helper edit selects every lane); `test/helpers/fake-gh.js` gains rollup fields.

**Lanes**: ship, lib, install, story, dashboard, docs. **Build items**: 3 (config, setup and profiles; `kindOf`
and the gate callers; the display readers and docs). **Size**: about 55 code, 280 test and 45 doc lines.
**In flight**: PR #246 (#672) waits for Part A; #641 b2 lands after.

Alternatives, non-goals and the Design probe, for both parts: `docs/specs/required-ci-run-part-b.md`.

## Rollout

- Risky route, both parts: the test-writer agent, then the security-reviewer's APPROVED at the PR head.
- Order: Part A merges through today's local gate, the dev tag, the pin update, PR #246 as A8's PR 1, Part B.
- No `MIGRATIONS` and no `REPAIRS` step: every config accepted today stays accepted; only "Windows alone" is new.
  A pinned copy older than Part A refuses "Windows alone": pick Windows only after the pin moved.
- Newly refused (a PR, never a config): a PR changing another workflow to name a job like either run (A10).
- Undo: revert the commit. Configs stay valid except "Windows alone".

## Contract

- Kept: the three `prGate` keys and every `PR check ...` and `PR checks ...` line of today.
- Changed: the config error (A1); `no CI run started for <name>` gains its cause (A12); `refusal`, `waitChecks`
  and `report` gain `repo` and `list`; setup no longer adds the second name.
- New: `kindOf`; the setup lines (A2, A8); the note of A11.

## Test plan

Fake gh, fake clock; no real `gh`, no server. (guard) = passes today, not counted as failing first.

A-1. Config, github: no generated name refused with A1's line; Windows alone accepted; Ubuntu alone, both (guard).
A-2. Setup: an empty list gains the Ubuntu name only; a list with the Windows name is left alone; both A2 lines.
A-3. Merge on github, Ubuntu required and green, the Windows run `fail`, `cancel`, `skipping`, unknown: merges.
     The same with Windows required and Ubuntu red.
A-4. The non-required run pending at the final read: merges (guard). Red only after the wait: merges.
A-5. (guard) Refused: the required run `fail`, `cancel` ("cancelled: run it again"), `skipping`, unknown, missing
     after 2 min (A12's text fails first), a second red entry of the required name.
A-6. Required and non-required both `cancel` (a replaced run): refused for the required one.
A-7. Attack, events: Windows required and red from `workflow_dispatch`: refused (guard); Windows required, Ubuntu
     red from `workflow_dispatch`: merges.
A-8. Attack, a PR renames a job of another workflow to `check`, `check (ubuntu-latest)` or
     `check (windows-latest)`: refused "has a job named like a required check", with either name required.
A-9. Attack, a red entry named like the non-required run from another workflow: refuses on github, on a fallback
     PR and on local.
A-10. Attack, link lookalikes on that entry: `https://github.com/<owner>/<repo>-x/actions/runs/1`, `http://...`,
     an empty link: each refuses; the owner in another letter case: non-required.
A-11. Attack, the name with a hidden character or a trailing space, red: still blocks.
A-12. `refusal`, `waitChecks` and `kindOf` without `repo`, or with a list that is not an array: a red generated run
     refuses.
A-13. Fallback PR whose required run GitHub has not created yet: the other generated run is still judged by the
     full base list.
A-14. (guard) A second workflow with a job of the required name on the base, green while the real run is red:
     refused. A red check of an unrelated workflow refuses on github, on a fallback PR and on local.
A-15. (guard) `trickster-ci.yml` edited on a github base (a job renamed, a matrix value changed, `timeout-minutes`
     raised, a leg added): each refused "differs"; a second workflow `name: "trickster-ci"` in the PR and on the
     base: refused.
A-16. A PR that drops Ubuntu and adds Windows in its config: the base's pick judges; A11's note is printed.
A-17. Local base, neither generated name listed: a red `trickster-ci` run merges; a red run of another workflow
     refuses (guard).
A-18. Switch: PR 1 on a `local` base (generated names only, old workflow kept, Windows run red) merges; the same
     PR without the old workflow file is refused "missing" (guard). Window: after PR 1 another PR merges with the
     old workflow green and is refused with it red. PR 2 (base `github`, deletes the old workflow) merges as a
     fallback PR.
A-19. Train on github and on local: a red non-required run does not leave a PR out; a red required one does.
A-20. Dev channel: `publish` on a local base and on github with a red non-required run on the version commit goes
     on; a red required one refuses.
A-21. Ship: the line is sorted by the base's list when the branch's config names another pick.
A-22. Displays: a PR whose only red is the non-required run reads `success` in `ciOf` and is in `mergeable`; a
     red `other` check keeps `failure` and keeps it out (guard).
A-23. `NAMES` equals the matrix names `generate` writes. Profiles: `strict` default requires one system; a config
     with a stored `strict.ci.required` of both names is valid and update leaves it unchanged (guard).
A-24. Ship with the base's list unreadable (an install PR, base not fetched): today's text, no "(not required)",
     exit 0.
A-25. Displays without the list or the repository: a red generated run stays `failure`. A commit status named
     like a generated run (no `workflowName`): `other`, stays `failure`.
A-26. Setup, a list holding a name outside the generated two: A8's line with that name.
A-27. A11's note: hidden characters in the head's list are stripped; an unreadable head config prints no note and
     the merge goes on.
A-28. `kindOf` with `repo` `"x"`, `"a/b/c"`, `""` and `undefined`: `other`.

### Test-writer notes

- Test files, new: `test/required-ci-run.test.js` (A-1, A-3 to A-20, A-27, A-28) and
  `test/required-ci-run-readers.test.js` (A-21, A-22, A-24, A-25); both stay under 260 lines. A-2, A-23, A-26 go
  in `test/ci-route-setup.test.js` and `test/check-profiles-config.test.js`.
- Lane: both new files join lane `merge` in `trickster.config.json` (`command` and `files`, beside
  `test/ci-route-merge.test.js`), in the tests-first commit.
- Copy from: `test/ci-route.test.js` (config and `waitChecks` rows), `test/ci-route-merge.test.js` (merge rows,
  the fake gh router at line 134), helpers `test/helpers/ci-clock.js` (`fastClock`, `NAMES`, `run`, `both`),
  `test/helpers/ci-flow.js`, `test/helpers/merge-gate.js`, `test/helpers/merge-train.js`, `test/helpers/fake-gh.js`.
- Exact strings: A1's error; both A2 lines; A8's line; A11's note; A12's message;
  `has a job named like a required check`; `PR checks red:`; `required PR checks not green:`;
  `cancelled: run it again`; `not a trickster-ci pull_request run of`.
- Existing tests that change: the six under "Old tests". Guards are written passing and are not in the failing
  count.
First real run (A): PR #246 after the pin move, merged with its Windows run red; the board shows it mergeable.

## Failure modes

- `gh pr checks` unread: refused, as today (fail closed); a non-required entry never changes that.
- A display reader without the list or the repository: the entry is `other`, the PR shows red (fail closed).

## Known limits

- Train on github: `train.js:212` refuses every github train (pinned by a test), so the train only passes `repo` and `list` on the local route (A-19 tests the local train).
- `trickster update` does not print A2's line yet; setup does.
- "Never blocks" covers only the two generated names (Open question 3).
- A non-required run is not waited for, and one that never starts is not reported. A regression only that system
  sees merges unblocked; a red result after the merge is seen by nobody in this story.
- On a `local` base nothing proves a PR's `trickster-ci` workflow is the generated one: a PR could hide the red of
  its own workflow of that name and those job names, never another check's. `.github/workflows/**` is a risky path.
- An existing github project has both names (the old setup wrote both): one run becomes non-blocking only after
  the owner removes a name; A2's line says so.

## Open questions

1. Both names in the list: accepted (recommended: stricter, no repair, an update never loosens a gate) or refused
   to match "only one is required" to the letter (then a `REPAIRS` step must drop the Windows name).
2. An enforced local run when this PC is the non-required system: none (recommended; about 17 minutes per PR here
   would undo the route) or a green local run at the head sha demanded at merge.
3. "Never blocks" covers only the generated matrix names; a project's own CI check or a third runner still blocks
   when red. Recommended: keep for now; a general `prGate.optionalChecks` list is a later story under #674.

## Status

05-12: drafted; review round 1 (split in Parts A and B, `kindOf` for every reader, no fact kind) and security
round 2 (N1-N7, seven test rows) folded in. Next: tests first.
05-12: Part A tests first: the commit "Tests first: #673 part A the one required CI run (failing)" (33 failing, guards listed in its hand-off).

05-12: Part A built (#673): `kindOf`, `refusal`/`waitChecks`/`report` with `{ repo, list }`, the readers, setup lines, `strict` default.
