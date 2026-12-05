<!-- template: spec -->
# Feature spec: the one required CI run, the other never blocks (story #673)

Goal: on the GitHub route a project picks its one required run; the other run of the generated matrix never blocks.
Owner 05-12: "for the profiles only one ci is required any one of them the other is then non blocking", picked "One
fixed, picked in config"; "both should work in their best optimized form". Threat model: agents are sloppy, not
hostile. Owner away: no Q&A round, see Open questions. Risky route.
Reuse: `errors` and `NAMES` (`scripts/lib/config-ci.js:9`, `:6`), `isRed`, `isRun`, `report`, `refusal`, `waitChecks`
(`scripts/ship/pr-checks.js:12`, `:14`, `:35`, `:45`, `:64`), `finalChecks` and `requiredFor`
(`scripts/ship/ci-merge.js:76`, `:92`), `workflowCheck` (`scripts/ship/ci-workflow.js:130`), `generate`
(`scripts/install/ci-workflow.js:44`), `configOf` (`scripts/install/setup.js:50`). New: one helper, `optional`.

## Spec values

1. **The pick is `prGate.requiredChecks`** (no new key). With `prGate.ci: "github"`, `errors` reads it:
   - no generated name: refused, `prGate.requiredChecks: prGate.ci "github" needs one of "check (ubuntu-latest)",
     "check (windows-latest)"`;
   - exactly one generated name: accepted. That run is required, the other is the non-required run;
   - both: accepted (stricter: both are waited for and both block; no run is non-required);
   - names outside the generated two: unchanged (the schema allows them; on github a merge refuses them, "not a
     trickster-ci pull_request run").
   With `ci: "local"` the key is read as today.
2. **Setup** (`configOf`): on github it adds `check (ubuntu-latest)` only when the list holds no generated name.
   It never adds the second name and never removes one. It prints `Required CI run: <name>; the other never
   blocks (prGate.requiredChecks)`.
3. **A non-required run**: an entry of `gh pr checks` whose name is a generated name not in the base's
   `requiredChecks`, whose `workflow` is `trickster-ci` and whose `link` starts with
   `https://github.com/<repo>/actions/runs/` (any event). In `refusal` and `waitChecks` such an entry never
   refuses: pending, `fail`, `cancel` (a time-out or a replaced run reads `cancel`), `skipping`, unknown. This holds
   on both routes and on a github fallback PR, so every caller of `refusal` passes the repository.
4. **Still blocks, unchanged**: a required name that is missing, pending or not `pass`; a required entry that is
   not a `trickster-ci` `pull_request` run of the repository; a red or cancelled check of any other workflow or
   name; a red entry of a generated name that fails value 3 (another workflow, a link elsewhere); unread checks.
5. **The owner still sees it.** `report` prints, at ship and at each read of merge:
   `PR check <name>: <bucket> (not required: does not block) <link>` for a non-required run that is not `pass`.
   When the final read of a merge holds such an entry with bucket `fail` or `cancel` and the PR has a story, merge
   records one fact `optional-red`, by `merge`, data `{ pr, check, bucket, link }`, before `gh pr merge`. A fact
   that cannot be written prints `note: optional-red not recorded: <why>` and never stops the merge.
6. **Local route**: nothing changes in what decides. The one required run is the local gate on this PC
   (`prGate.status`); "the other system" is any CI the project runs itself, read through `requiredChecks` as
   today. Value 3 applies there too: it lets the switch PR merge (value 8).
7. **No enforced local cover.** When this PC is the non-required system, a merge does not demand a local lane run:
   that would run the full local check per PR and undo the route. The cover is the non-required run itself, seen
   through value 5, plus the nightly run (value 10).
8. **The switch PR** needs no bypass, in two PRs. PR 1 (base still `local`): the config change and the generated
   workflow; it keeps every workflow whose check the base still requires. The base's local gate certifies it, the
   old required run stays green, a red generated run does not block (value 3). PR 2 (base now `github`, a fallback
   PR): deletes the old workflow. Setup prints, when the list held a name outside the generated two before it ran:
   `Keep the workflow behind <names> in this PR; delete it in the next one, and remove <names> from
   prGate.requiredChecks`.
9. **Job time limit**: the generated line becomes
   `timeout-minutes: ${{ github.event_name == 'schedule' && 90 || 30 }}`: 30 for a PR run (the default
   `ciWaitMinutes`), 90 for the nightly `check --all`. No config key.
10. **The nightly run** is read by nothing in a gate, as today (`docs/checks.md`, "The release run"). Its reader
    stays the release refusal of `ci-route.md` value 8, a separate story. This story adds no reader.
11. **Old generated text stays valid.** `generate(commit, { legacy: true })` gives the text with
    `timeout-minutes: 15`. `workflowCheck` accepts a base file equal to either text for a saved pin; a PR that
    changes the file must give the new text for the current pin. `update` treats the old text as generated and
    rewrites it; `setup` refuses it as a differing file, as today.
12. **Label guard**: `workflowCheck` reads its labels from `requiredChecks` plus both generated names
    (`scripts/ship/ci-workflow.js:139`), so another workflow cannot name a job like either run.

## Touches

Grep 05-12 on origin/main 58b712c (lines, added).

**Files and callers**
- `scripts/lib/config-ci.js` (15, +5): `errors` (caller: `scripts/lib/config.js`).
- `scripts/ship/pr-checks.js` (90, +14): `report`, `refusal`, `waitChecks`, one new helper `optional(one, required,
  repo)`. Callers of `refusal`: `merge.js:77`, `:146`, `:149`; `ci-merge.js:87`; `dev-release.js:143`, `:147`;
  `train.js:146`, `:149`. Callers of `report`: `merge.js:76`, `:148`; `ci-merge.js:86`; `ship.js:138`.
- `scripts/ship/merge.js` (187, +6), `ci-merge.js` (95, +4), `dev-release.js` (162, +2), `train.js` (236, +2):
  pass the repository; the `optional-red` fact after the final read.
- `scripts/ship/ci-workflow.js` (155, +3): labels, the legacy base text. `scripts/install/ci-workflow.js` (111,
  +6): `generate`. `scripts/install/ci-file.js` (58, +2): `update` owned test. `scripts/install/setup.js` (202,
  +4): `configOf`, the two lines. `scripts/story/facts.js` (132, +1): kind `optional-red`.
- Docs: `docs/checks.md` "The GitHub route" (lines 72, 95, 104: one required name, a non-required red does not
  block, setup adds one name); `docs/specs/ci-route.md` value 1 ("one that finished red still blocks" goes),
  values 4, 6 and 8 (the exception to "no red check of any kind"; one name at setup; the time limit);
  `CLAUDE.md` lines 59-60 and `README.md` lines 118-119 (in #672's PR: "Windows is not a gate: a Windows-only
  regression can merge and shows as one line and a story fact"); `docs/specs/check-profiles.md` value 4.

**Old tests** (they change in the tests-first commit)
- `test/ci-route.test.js`: "config: ci github refuses requiredChecks lacking the ubuntu check..." (Windows alone
  is now accepted); "waitChecks: a red check that is not required refuses" (splits by workflow).
- `test/ci-route-setup.test.js`: "setup adds both check names to requiredChecks..."; line 32 reads
  `timeout-minutes: 15`. `test/ci-route-merge.test.js`: "a fallback PR is still blocked by any red check...".
- `test/helpers/ci-clock.js`, `test/helpers/profile.js`: both names required (a helper edit selects every lane).

**Lanes**: ship, lib, install, story, docs. **Build items**: 4 (config and setup; the reading rule and the fact;
the workflow text; docs). **In flight**: PR #246 (#672, this repo onto the route) waits for this story; #641 part
b2 (profiles at the gate) reads the same list and lands after.

## Alternatives and non-goals

- A new key `prGate.ciRequired`: a second source for one fact. Lost to the existing list.
- "Any red blocks, fix the Windows run instead": keeps the timing race. The owner chose non-blocking.
- Refusing both names: turns a config that setup wrote into a refused one and needs a repair that loosens a gate.
- Non-goals: the profile's `ci.required` at the gate (#641 b2), the release refusal on the nightly run, this
  repo's red Windows `dashboard` lane, branch protection on GitHub.

## Design probe

- Uncovered: both names required (no optional run); a project whose only CI is its own workflow; three or more
  systems; a non-required run that never starts.
- General form: "a named set of generated runs, a required subset, the rest reported". One helper `optional` beside
  `isRun`; a third system is one more entry in `NAMES`.
- Wins: now, a red or slow Windows run stops blocking and the switch PR merges without a bypass. Later, #641 b2 and
  the dashboard read one rule and one fact kind.
- Cost: about 50 added lines in 10 files, one new test file, 4 old tests changed, a risky-route review. No format
  step, no repair. Runner minutes rise (30 and 90 instead of 15).
- Changeability: the pick is one list entry, changed by a config PR (judged by the base). The limits are two
  numbers in one template line.

## Rollout

- Risky route: it changes a merge gate. Security and isolation spec reviews, then `trickster:test-writer`, then
  the security-reviewer's APPROVED at the PR head before the merge.
- Order: this story merges through today's local gate (the base is `local`), the dev tag, the pin update, then
  PR #246 is rebuilt as value 8's PR 1 with the new generated text.
- Pin window: no config or state format change, so no `MIGRATIONS` step. No `REPAIRS` step: every config accepted
  today stays accepted (a list with the Ubuntu name, with or without the Windows name); only "Windows alone" is new.
  A pinned copy older than this story refuses "Windows alone" (`needs "check (ubuntu-latest)"`): pick Windows only
  after the pin moved. This repo's config needs no change here; #672 sets `["check (ubuntu-latest)"]`.
- A repository with the 15 minute text keeps merging (value 11); its next update rewrites the file (a fallback PR).
- Undo: revert the commit. Configs stay valid except "Windows alone".

## Contract

- Kept: the three `prGate` keys; the lines `required PR checks not green: ...`, `PR checks red: ...`,
  `PR checks not done: ...`, `PR check <name>: pending (not required)`.
- Changed: the config error (value 1); the generated text (value 9); `refusal`'s options gain `repo`.
- New: the line and the fact of value 5; the two setup lines (values 2 and 8).

## Test plan

Failing first, in `test/required-ci-run.test.js` (fake gh, fake clock; no real `gh`, no server).

1. Config, github: no generated name refused with value 1's line; Ubuntu alone, Windows alone and both accepted.
2. Setup: an empty list gains the Ubuntu name only; a list with the Windows name is left alone; the value 2 line.
3. Merge on github, Ubuntu required and green, the Windows run `fail`: merges, prints value 5's line with the
   link, records `optional-red`. The same with `cancel`, and with Windows required and Ubuntu red.
4. The non-required run pending at the final read: merges, no fact. Red only after the wait: merges, one fact.
5. Refused: the required run `fail`; `cancel` ("cancelled: run it again"); missing after 2 min; a second red
   entry of the required name.
6. Attack, a required run from `workflow_dispatch`: refused "not a trickster-ci pull_request run".
7. Attack, a PR renames a job of another workflow to `check`, `check (ubuntu-latest)` or `check (windows-latest)`:
   refused "has a job named like a required check", whichever name is required.
8. Attack, a red entry named like the non-required run from another workflow, and one whose link is outside the
   repository's runs: each still refuses with `PR checks red`.
9. Attack, a second workflow with a job of the required name already on the base, green while the real run is
   red: refused.
10. Attack, a PR that changes the pick in its own config: a fallback PR, the base's pick decides.
11. A red check of an unrelated workflow still refuses on github, on a fallback PR and on local.
12. Switch, base `local` requiring `test (ubuntu-latest)`: PR 1 keeps the old workflow, its generated Windows run
    is red: merges through the local gate. The same PR without the old workflow: refused "missing".
13. Workflow text: `generate` holds value 9's line; a base file with the 15 minute text for a saved pin passes
    `workflowCheck`; a PR writing the 15 minute text is refused; `update` rewrites it.
14. The fact store failing: the note, and the merge goes on. A PR without a story: the line, no fact.
15. Train and dev channel on github: a red non-required run does not leave a PR out; a red required one does.
16. A hostile name or link in a non-required entry is printed through the HIDING strip.

Test files: `test/required-ci-run.test.js`, `test/ci-route.test.js`, `test/ci-route-setup.test.js`,
`test/ci-route-merge.test.js`.
One real run: PR #246 after the pin move, merged with its Windows run red and the line and the fact seen.

## Failure modes

- `gh pr checks` unread: refused, as today (fail closed); a non-required entry never changes that.
- A non-required run that is never green or never starts: nothing blocks. The fact per merged story and the
  nightly run are the only signals; a project that needs more lists both names.
- A clone without the new pin saved: `workflowCheck` refuses, as today (fail closed).

## Known limits

- A regression only the non-required system can see merges unblocked. It is detected, not prevented.
- On a `local` base nothing proves a PR's `trickster-ci` workflow is the generated one: a PR could hide the red of
  its own workflow of that name and those job names, never another check's. `.github/workflows/**` is a risky path.
- One time limit covers both systems; a project with `ciWaitMinutes` above 30 still has its PR run cut at 30.

## Open questions

1. Both names in the list: accepted (recommended: stricter, no repair, an update never loosens a gate) or refused
   to match "only one is required" to the letter (then a `REPAIRS` step must drop the Windows name).
2. The time limit: fixed 30 and 90 (recommended: no key, the workflow stays a pure function of the pin) or a key
   `prGate.ciTimeoutMinutes` (then `workflowCheck` must read the PR head's config: about 15 more lines).
3. An enforced local cover when this PC is the non-required system: none (recommended, value 7) or a green local
   run at the head sha demanded at merge (about 17 minutes per PR here).
4. A reader for the nightly run before the release refusal exists: one non-blocking line in `trickster doctor`
   from the last `schedule` run (recommended as its own small story) or nothing.
5. Names outside the generated two on github: left to the merge refusal (recommended) or refused by the config
   check (then a repair step that cannot fix it).
6. `check-profiles.md` value 4 makes `strict` require both systems and adds the profile's `required` to the list:
   it contradicts "one fixed, picked in config". Recommended: #641 b2 takes the pick from this list only.

## Status

05-12: drafted from the owner's decisions and the security review of PR #246 (#672). No review, tests or code yet.
Next: the owner's answers to the open questions, the two spec reviews, then the tests-first commit.
