<!-- template: spec v4 -->
# Faster changes: one proof, a ready spec, parts and a short route (parts A and B of story 973)

Replaced: value 7 (lane balance, never built) by [even-test-groups](even-test-groups.md) (#1269).

Feature: a story reaches main sooner with fewer interruptions and tokens, because each test runs once where it counts, everything that can stop a build is settled when the spec is agreed, and small changes take a shorter route. For every project that installs trickster.
Today (observed on #965, part A): `trickster codex collect` re-ran the lanes CI runs again and hit a lane limit; a missing `Targets` line, lane approvals and Codex eligibility each stopped the build separately; the story had seven parts nobody had agreed sizes for; a title change took the full route; the Windows lanes ran from under 1 to 21 minutes.

## Use cases

- The owner agrees a spec and sees its parts, sizes, edge cases, design and screens on one sheet, settled in one Q&A round → Spec value 3
- A builder or Codex finishes a part and it goes to CI after running only its new tests → Spec value 1
- A wording or colour change is built, checked against the target and reviewed once → Spec value 5
- A project owner picks a faster or stricter way per profile without a config PR → Spec value 6
- The owner sees which CI lanes are slow and how to split them → Spec value 7

## User journeys

First and daily:
- 1. the owner agrees a spec 2. the sheet lists parts within the limit 3. the ready check prints each thing that would stop a build 4. the owner fixes them in the same round → test: ready-check
- 1. a part is built 2. only its new tests run on the PC 3. it is pushed and CI runs the lanes 4. review and merge → test: one-proof
Failure and recovery:
- 1. CI is red after a push that ran only new tests 2. the fix goes to the same branch 3. the next push is checked the same way → test: one-proof
- 1. a change marked short touches logic 2. the route is refused with the file named 3. it continues on the normal route → test: short-route
Another person or machine:
- 1. a project with no CI 2. `new` and `none` act as `touched`, and the output says why → test: one-proof
- 1. a clone with its own profile settings 2. the knobs apply to that clone only → test: short-route
Leaving and off:
- 1. a profile sets the old values (`touched`, short route `off`, part limit 0) 2. behaviour is as before this spec → test: short-route

## Safety rules

From the security and isolation reviews (16-12); each gets a refusal test.

- Short route: merge never trusts the stored route. When tests-first is skipped, merge and the train re-prove it from the PR head with the base config: refused for a link, submodule or executable named like a style file, a rename or delete, a risky path, a local config widening the globs or the line limit. `small` counts real changed lines, binary as over; "outside tests" means real test files.
- Every short PR needs a card-reviewer approval at its head. A `looks` change also needs the screenshot check, and Look OK where `ui.lookStep` is on; a project with no screen check has no `looks` route.
- `ask` is picked by the owner only. `off` also refuses the tiny route from an agent.
- Screenshots: a free port per run; a result counts only from the PR head on a clean tree.
- Overrides live in the clone's `.git/trickster/profile.json`, never git config; agents are refused; an invalid value means the committed one; a Codex job clone is never read.
- Collect saves only lanes that ran in full. Unless the base `prGate.ci` reads `github`, `new` and `none` act as `touched`. An unapproved lane is "not run", never green.
- Version commit without lanes: proved by the commit's parent, not its subject; the parent's green is the workflow's own check run for all required systems, not a draft, same base; cheap gates still run; an unreadable answer runs the lanes.
- The nightly run skips only a commit with a successful run of all lanes on the same systems.
- An unparsable `## Parts` table fails the ready check.
- A spec whose `Owner:` line matches its values is not checked again: one agreed before part B passes, also with a prose `## Parts` list.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | One proof, one place (values 1, 2) | 4 |
| B | The sheet and the ready check (values 3, 4) | 3 |
| C | The short route and the knobs (values 5, 6) | 4 |
| D | Lane balance (value 7) | 3 |

Part C is replaced by `short-route.md` (22-12).

## Spec values

Owner decisions (16-12, not asked again): all four parts are in; a part is one concern of at most 4 build items; one fixed spec sheet; a style-only change is proved by screenshot and review; "looks" means style files only; before a push the knob offers `new` and `none`; per-clone settings are owner-only.

Threat model: a sloppy agent never forges. A faster route must not let an unchecked change reach main: the required CI check, one independent review and the merge gate stay. Safety-gate, `runtime.protected` and risky paths never take the short route. Only the owner loosens a knob.

1. Before a push. `builderCheck` gains `new` (only the test files the branch added or changed, plus their built fact) and `none` (no run; the built fact needs only the commit), next to `related`, `touched`, `all`. Unless the base's `prGate.ci` is `github`, both act as `touched` and the output says why. Recommended: light `new`, normal `new`, turbo `new`, night `related`. Accepted cost: unchanged affected tests get no Windows run before merge.
2. One run per tree. On GitHub, after review `codex collect` runs only the tests-failed-first stage and what `builderCheck` says, then commits. A Version commit that changes only the version files, on a parent whose check is green, gets a run whose plan job passes the required check without running lanes (`one-check-per-merge.md`). Each run records the base it tested in a plan step named `base <ref> <sha>` (the merge ref's first parent), because GitHub reads a run's pull request live. Lanes are skipped only when the parent's successful job has that exact step, with a 40-hex sha, equal to this run's; missing, other or push-event form runs the lanes, so a workflow without the step runs them until `trickster update --workflow`.
3. The sheet. A spec gets `## Parts`, a table `| Part | One concern | Build items |` with a whole number of items. It is shown in the agreeing Q&A round with the edge cases (`## User journeys`), design and reuse (`## Design probe`, a `**Reuse:**` line) and screens (`Targets:` or "no screens").
4. Ready check. `trickster story spec-ready <id>` lists all failures at once: a part over `partItems` (the count and limit of the night plan's `buildItems`); a screen spec without a confirmed `Targets:` line; no `## Parts`. Specs agreed before this ships pass. Lane approval and Codex eligibility are reported as warnings from the spec's file list, not stops: neither is certain before the card (#970 keeps the card-save checks). The knob `specReady` says whether the failures stop.
5. Short route. It extends the `tiny` route (already no test-writer, no critic). `shortRoute`: `looks` (every changed file matches the style globs, `ui.styleFiles`, default `**/*.{css,scss}`), `small` (also tiny's own limit, `tinyMaxLines` changed lines outside tests), `ask` (the owner picks per story at spec-ready) or `off`. A looks change needs no "Tests first" commit: merge checks the diff against the globs with the base branch's config, requires the screenshot check for a screen and one card review. A diff outside them is refused naming the file, and needs tests-first and the normal route.
6. Knobs. `builderCheck`, `shortRoute` (light `looks`, normal `looks`, turbo `small`, night `off`), `partItems` (4; 0 off), `laneMinutes` (6). Committed per profile; the owner may override them for one clone with `trickster work set <knob> <value>`, kept beside the clone's profile and refused to agents like `trickster work`.
7. Lane balance. `trickster tests balance` reads the job times of the last green main run of the required system through `gh`, and of the last finished run for other systems, and prints one line per lane over or far under `laneMinutes` ("split `ship` into 4", "join `docs` and `codex`"). It changes no file. Lanes may name their tests by folder, so a new test changes no command and needs no new approval; the nightly run skips a commit that already has a finished run.

## Touches

- A: `scripts/lib/config-work.js`, `scripts/hooks/built-gate.js`, `scripts/lanes/end-check.js`, `scripts/story/builder-check.js`, `scripts/codex/collect.js`, the CI workflow and `ci-workflow.js`.
- B: `scripts/story/spec-ready.js`, the spec template, rule `feature-spec`.
- C: `scripts/story/route.js`, `scripts/story/cards.js`, `scripts/checks/feature-tests.js`, `scripts/ship/merge.js`, `scripts/lib/workflow-mode.js`, `scripts/hooks/fact-guard.js`, `skills/orchestrate/job-card.md`.
- D: a new `tests balance` command, lane file globs, the workflow's nightly trigger.
- **Reuse:** the `builderCheck` knob, the `tiny` route, `buildItems`, the clone profile store.
- Old tests to update: those of builder check, route, spec-ready and the workflow. New journey files need lane entries.
- In flight: #970 (card-save checks) and #972 (chat approval) share files.

## Alternatives and non-goals

Not included: skipping the review; splitting lanes automatically; chat approval of lanes (#972); fixing the Windows test failures; merging without a command.

## Design probe

Uncovered: a project without CI; a story with no screens; a lane with no recorded time
General form: every speed choice is a profile knob with a recommended value; a check runs in one place, and whatever can stop a build is asked when the spec is agreed
Wins: fewer minutes and questions per story; one place to tune a project's pace
Cost: a red CI run costs a push cycle where a local run would have caught it
Changeability: a new stop condition is one entry in the ready check; a new pace is a knob value

## Rollout

Parts merge in order A to D, each alone. Defaults apply on `trickster update`; a project's own values stay. No migration: every knob is optional. A teammate on an older pin gets a config refusal once a new knob is committed; updating that pin, or removing the knob, undoes it.

## Contract

Config: `work.profiles.<name>` gains `shortRoute`, `partItems`, `laneMinutes`; `builderCheck` gains `new`, `none`; `ui.styleFiles`. Clone state: the owner's knob overrides. Story state: no new field.

## Test plan

Journey one-proof (`test/journeys/one-proof.test.js`): each `builderCheck` value runs exactly its files; without base `prGate.ci: github`, `new` and `none` act as `touched`; collect runs no extra lane; a version-only commit passes the required check without lanes only with its parent's own workflow green on the same base. Cheap gates still run. Main moved after the parent run, while the API shows the new base: the lanes run.
Journey ready-check (`test/journeys/ready-check.test.js`): all failures listed together, an old agreed spec passes, `warn` passes them.
Journey short-route (`test/journeys/short-route.test.js`): each `shortRoute` value, a non-style file refused at merge, the base's globs judge, gate and risky paths never short, clone overrides refused to agents, the old values.
Rule tests: the knob schema and defaults; `tests balance` on recorded job times.

## Status

Part A implemented 16-12 on `feature/a-973-faster-changes`, after failing tests in 14cdc5cc5, with the card and security review's fix round after them: the tested base is the plan step (value 2), the #957 workflow text stays accepted, the built gate refuses a row of another `builderCheck` and asks the After picture in every profile but light, collect diffs from the main checkout's base, and `new` takes a heavy slot and acts as `touched` where no `node --test` lane can take the changed test files. The first real GitHub merge proving a Version run with no lanes remains unverified. Parts C and D remain open.

Part C continues in `short-route.md`, which replaces values 5 and 6; part D is not built and has no story yet.

Part B (#987) implemented 17-12 after failing tests in 0ff71911; the ready check is `scripts/story/ready-check.js`.

## Critique

- 1. A short change could not merge or get a card: taken, value 5 (screenshot and review, owner).
- 2. "Looks" could not be decided: taken, style files only (owner).
- 3. `new` and `none` would run the full check: taken, value 1 and Touches; `none` kept (owner).
- 4. Version commit and collect: taken, value 2.
- 5. No per-clone override existed: taken, value 6, owner-only (owner).
- 6. Ready check not computable: taken, value 4.
- 7. Lane balance had no source and lost items: taken, value 7.
- 8. Touches too thin: taken, Touches and Rollout rewritten.
- 9. The tested base can be newer than the event's base: taken, value 2 (a plan step records the merge ref's first parent).
- 10. No matching rule for the recorded base: taken, value 2.
- 11. Code and tests still trust the live base: taken, Test plan (main moved).
- 12. The no-CI journey contradicted value 1: taken, User journeys.
Owner: agreed 16-12, values c67344b1, main dc70b6024
