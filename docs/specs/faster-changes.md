<!-- template: spec v4 -->
# Faster changes: one proof, a ready spec, parts and a short route (#973)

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
- 1. a project with no CI 2. the local check stays as today whatever the knob says, and says why → test: one-proof
- 1. a clone with its own profile settings 2. the knobs apply to that clone only → test: short-route
Leaving and off:
- 1. a profile sets the old values (`touched`, short route `off`, part limit 0) 2. behaviour is as before this spec → test: short-route

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | One proof, one place (values 1, 2) | 3 |
| B | The sheet and the ready check (values 3, 4) | 4 |
| C | The short route and the profile knobs (values 5, 6) | 3 |
| D | Lane balance (value 7) | 2 |

## Spec values

Owner decisions (16-12, not asked again): all four parts are in; before a push only the story's new tests run, as a profile knob with a recommended value per profile; one fixed spec sheet; a part is one concern of at most 4 build items; the short route's reach is a profile knob.

Threat model: a sloppy agent never forges. A faster route must not let an unchecked change reach main: the required CI check, the independent review, the tests-first gate and the merge gate stay. Safety-gate, `runtime.protected` and risky paths never take the short route.

1. Before a push. The existing knob `builderCheck` gains `new` (only the test files the branch added or changed) and `none`, next to `related`, `touched`, `all`. `new` and `none` apply only where the project's proof is `ci`; elsewhere the local check runs as `related` and the output says why. Recommended: light `new`, normal `new`, turbo `new`, night `related`.
2. One run per tree. On proof `ci`, `trickster codex collect` applies and commits the reviewed job, runs what `builderCheck` says and no lane beyond it; `trickster ship` runs no light check that CI repeats. The dev channel's Version commit starts no CI run when it changes only the version files and the merge already carries the parent's result (`one-check-per-merge.md`, #953).
3. The sheet. A spec gets `## Parts` (table above): each part one concern, build items. With it the existing sections cover the rest of the sheet: edge cases (`## User journeys`), design and reuse (`## Design probe` and a `**Reuse:**` line), screens (`Targets:` or "no screens"). The Q&A round that agrees the spec shows these four together.
4. Ready check. `trickster story spec-ready <id>` also checks, and lists all failures at once: a part over the limit; a screen story without a confirmed `Targets:` line; a test file named in the Test plan whose lane needs a new approval; a part the chosen builder may not take (`codexNever`). The knob `specReady` (`block` or `warn`) says whether they stop.
5. Short route. A change takes it when its profile's `shortRoute` allows: `looks` (only styles and on-screen text), `small` (also the tiny route's line limit), `ask` (chosen per story at spec-ready) or `off`. Short means: no critic, no test-writer, one builder, a screenshot against the target for a screen change, one card review, CI, merge. A change that turns out to hold more is refused with the file and goes the normal route.
6. Knobs, per profile and per clone, no PR: `builderCheck` (value 1), `shortRoute` (light `looks`, normal `looks`, turbo `small`, night `off`), `partItems` (4 in every profile; 0 off).
7. Lane balance. `trickster tests balance` reads the lanes' last CI times per system and prints which to split or join for a target of `laneMinutes` (profile knob, 6). It changes no file; the owner or a story applies it.

## Touches

A: `scripts/lib/config-work.js`, `scripts/codex/collect.js`, `scripts/ship/dev-release.js` or the CI workflow template. B: `scripts/story` spec-ready, the spec template, rule `feature-spec`. C: `scripts/lib/config-work.js`, the route picker (`card save`), rules `modes` and `job-card`. D: a new `scripts/tests` command. Each part: its tests, `docs/specs/trickster.md` Status and a `docs/changes/` fragment.

## Alternatives and non-goals

- Skipping review on short changes: rejected, the review found a real defect on #965.
- Splitting lanes automatically in CI: not now; value 7 only prints.
- Chat approval of lanes (#972), Windows test failures, merge without a command: separate stories.

## Design probe

Uncovered: a project without CI; a story with no screens; a lane with no recorded time
General form: every speed choice is a profile knob with a recommended value; a check runs in one place, and whatever can stop a build is asked when the spec is agreed
Wins: fewer minutes and questions per story; one place to tune a project's pace
Cost: a red CI run costs a push cycle where a local run would have caught it
Changeability: a new stop condition is one entry in the ready check; a new pace is a knob value

## Rollout

Parts merge in order A to D, each alone. Defaults apply on `trickster update`; `builderCheck` values set by a project stay. No migration: every knob is optional.

## Contract

Config: `work.profiles.<name>` gains `shortRoute`, `partItems`, `laneMinutes`; `builderCheck` gains `new` and `none`. Story state: no new field. An older pinned copy ignores none of these silently: it refuses an unknown knob as today, so a project updates first.

## Test plan

Journey one-proof (`test/journeys/one-proof.test.js`): each `builderCheck` value runs exactly its files, `new` without proof `ci` falls back and says why, collect runs no extra lane, a Version commit starts no run.
Journey ready-check (`test/journeys/ready-check.test.js`): each failure of value 4 is listed together; `warn` passes them.
Journey short-route (`test/journeys/short-route.test.js`): each `shortRoute` value, logic refused from `looks`, gate and risky paths never short, clone settings, the old values.
Rule tests: the knob schema and recommended defaults; `tests balance` on recorded times, a lane without one.

## Status

Drafted 16-12 from two Q&A rounds (notes on #973). Next: critic, then the owner agrees. Route: risky (gates), so the security-reviewer reads the spec before tests.

## Critique

None yet.
