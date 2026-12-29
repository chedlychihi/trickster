<!-- template: spec v4 -->
# Reviews get simpler: one spec reader, one small-change rule (#1490)

Feature: Reviews get simpler (#1490)
Goal: Reviews and building have too many ways and switches to follow.
Done when: every agreed removal is out, each step, refusal and fixed rule has one home, and "What you can still do" is green.
Concepts: problem accidental complexity; design one way to do it; implementation feature removal, config migration; code step list, risky list, review gate
What it is: You get one spec reader and one rule for small changes, with fewer switches.
Why: One job has several ways, switches and copies.
How it works for you: A small change is built and read once; another needs a spec, your yes and a review.
What changes: Fewer runs and switches; one home per step and rule.
Who: everyone who builds, on every story.

Flow:
  1. You ask for a change → small: built, read once; else spec, one reader, your yes, review.

Who can do what: unchanged: the main conversation writes your yes, a reviewer agent a verdict.
Created / changed: an update step removes dead keys from the project file and the clone's settings.
Ends / cleanup: nothing new is created; old facts stay readable.
Settings: in Contract.
Notifications: `trickster update` prints a notice per removed key.
Reuse: `config-work.js:dropOld`, `REPAIR_SHIP`; `workflow-map-steps.js:MOMENTS`; `route.js:riskyList`; `gap-place.js`; `old-parts.js:list`.
Not included: judging risk by what a change does; changing the risky files; merge, check levels, Away; moving a verdict.
Open questions:
- 1. A fix with no story (#1467): does the 20-line limit ask it for a spec? Recommended: no, test first and one reader, as today.
- 2. A project that set `warn`, `designProbe.kinds: false`, `codexPromptPaths` or `review.fixRounds` gets the fixed behaviour. Recommended: yes, with a notice per key.
- 3. A round-cap question closes by itself when every role that said CHANGES approved one later head (step 17). Recommended: yes.

## Use cases

- You want a small fix or text change built with no spec and read once → Spec value 2
- You want a spec attacked before the build → Spec value 3
- You want risky work to get a security review → Spec value 4
- You type `/hotfix` and get the steps → Spec value 5
- A project with old settings keys updates and keeps working → Spec value 6
- You want a module review on request → Not included

## User journeys

First and daily:
- 1. Ask for a change. 2. Small: build, one reader. 3. Big: spec, yes, build, review. → test: small
Failure and recovery:
- 1. Two fix rounds fail. 2. Answer `more` or `accept`; to drop: `more`, then end the story. → test: cap
Another person or machine:
- 1. A clone with old keys updates. 2. Nothing is refused. → test: old-settings
Leaving and off: none: nothing new runs or waits after the change

## Spec values

1. "Every line under Agreed to go in docs/features/reviews-and-building.md is out", except the risky lines (value 4).
2. Small or text-only and not risky: no spec, one reader. Small is at most 20 changed lines of code; text only at most 150 (`shortLines`).
3. One spec reader, who also lists the attacks. The security review of the built code stays. Every verdict keeps `--classes`.
4. "The risky list stays with the same files and moves to one place; the code reviewer may still call the security reviewer."
5. Steps stand only in the one step list, refusals only in code, always-true rules in one short text; every other copy goes or points there. The hotfix steps join the list.
6. Other projects' settings files keep loading.
7. The five main rules of the area page stay.

- Two limits: 150 for code skips too many specs; 20 for text asks too many.

## The agreed removals

| Goes | Instead | Key to repair | Part |
|---|---|---|---|
| Second spec read: `Pass: builder`, `readRefusal`, `refinement` and its ready question; security spec pass | the one reader lists attacks, isolation and uncovered cases | `refinement` | B, G |
| Tiny route, direct path, short path as three ways | the one rule; stored word `tiny` stays | none | D, G |
| Risky by folder or file name | not removed (value 4) | none | none |
| Lens reviews, `Lens:` brief line, `worktree --lens` | card and security review | none | A, G |
| `module-reviewer`, rules `lens-*` | `assess` in conversation | `agents.module-reviewer` | G |
| `tests-written` as a gate (card, brief, start) | commit order (`checks/feature-tests.js`); fact still recorded | none | C |
| Round-cap `split`, `drop`; `review.fixRounds` | `more`, `accept`; fixed at 2 | `review.fixRounds` | C |
| `probe:` report lines, `--probe`, `probe-missing`; `designProbe.kinds` | the spec's `## Design probe` stays | `designProbe` | C, G |
| `specReady`, `staleSpecs`, `specCases` | always block | the three | B |
| `codexPromptPaths` | the default paths; `codexNever` stays | `codexPromptPaths` | B |

- Profile keys are under `work.profiles.*`. One `REPAIRS` entry and one key table; `dropOld` also drops them at every read. No format number changes.
- The `ux-reviewer`'s `verdict --lens` stays.

## The one small-change rule

Not risky and:

| Change | Spec | Built by | Reader |
|---|---|---|---|
| code, at most 20 lines | none | builder, test first for a feature or fix | card |
| text only, at most 150 lines | none | main conversation, no card | card; security if the text steers agents |
| a fix with no story (#1467) | none | `fix/` branch, test first, `ship` makes the story | from the diff |

- Anything else: spec, one reader, your yes, builder.
- D: `routeOf` also answers `tiny` for a card of only texts with at most `shortLines` declared lines; a `tinyPaths` docs-only card stays small at any length.
- Before the build the card's lines decide; after it the diff says who reads.
- G: the `no-spec` step states the rule; first questions name the concept in plain words.
- G: `MOMENTS` gets `hotfix`, opened by `/hotfix` or `/trickster:hotfix`; skill `hotfix` keeps one line: run `trickster next hotfix`.

| Step id | Printed line |
|---|---|
| `report` | Record the report as the first round, ask the assess question; a spec only if the change is not small. |
| `branch` | `git fetch`, then a `fix/` branch from `origin/<live>` in its own worktree. |
| `test` | Commit the failing regression test ("Tests first: …"), then fix the cause. |
| `ship` | `trickster ship --base <live>`; the full local check, never a light one. |
| `back` | After the user's merge, merge live into the base by a PR. |
| `live` | Give the user the steps to go live and roll back; never deploy yourself. |

## What you can still do

| You can | Test that stays, or new |
|---|---|
| Stop a build until a spec was read and you said yes; be asked first questions | `test/story/spec-ready-agreed.test.js`, `start-list.test.js` |
| Get risky work read by card and security; add risky paths | `test/ship/short-path.test.js`, `test/story/work-router.test.js` |
| Add your own stopping reviewer | `test/story/own-agents-verdict.test.js` |
| Fix something small with no spec | `test/story/phase4-tiny-route.test.js`, `test/ship/one-hotfix-way.test.js` |
| Ship a text change with one reader | `test/ship/short-path.test.js` |
| Prove the test came first | `test/unit/tests-first-test-only.test.js` |
| After two failed rounds: more, accept, or end the story | `test/story/guardrails-answers.test.js` (new: end after `more`; PR closed by hand) |
| Keep Codex off texts that steer agents | `test/codex/codex-job-kinds.test.js` |
| Record causes with a verdict | `test/ship/cause-records-writers.test.js` |
| Get a moment's steps | `test/story/moments.test.js` (new: hotfix) |
| Hotfix a live branch that is not the base | new: ship `--base <live>`, then merge |
| Update with old keys set | new: `test/unit/removed-review-keys.test.js` |

## The open steps of the story

| Step | On current main | Do, part |
|---|---|---|
| 1 record a result (#1480) | no reproduction; lens refusals go | A; rest to Inbox |
| 2 report asks only its job (#1479) | known cases: probe line, step 13 | C, G |
| 3 open questions stay open (#1419) | not verified, title only | reproduce and fix, else Inbox; F |
| 4 `answered()` takes any answer (#1449) | within the stated limit of #1406 | drop |
| 5 unread time passes (#1450) | true: `spec-agree.js` passes NaN | `at >= read`; F |
| 8 approval before green (#1229) | per its note; `merge.js` passes `green: true` | only with no required run pending; F |
| 10 security reading list (#1459) | true: `SECOND` lacks `steps*.js` | it takes in `GATE_FILES`; F |
| 11 wrong story number (#1486) | moving a verdict is new | Inbox |
| 12 hand-off in review copy (#1500) | true: both reviewer texts ask it | drop it, the hook saves the report; G |
| 13 green check for a part (#1509) | true: later parts' tests are red | commit a part's tests when it starts; G |
| 14 risky by what it does (#1428) | reversed by you 29-12 | drop |
| 16 half instructions (#1238) | hotfix says `gh pr create`, "phase 5"; `PARTIAL`, `NEEDS_CONTEXT` unrouted | hotfix steps, a line per status; G |
| 17 cap after approval | true: only a merge closes it | open question 3; F |
| 18 finding keeps its file | true: `verdict-lows.js` passes none | `files`, `gap` to `Inbox.idea`; F |

| Note | Root cause | Smallest fix (part E) |
|---|---|---|
| Approval before the builder's report is lost | `sinceBuilt` cuts by line order | keep yes facts at the built commit or later |
| Approval before the PR fact stays held | `ship.js` writes the fact, settles nothing | settle the head after it |
| One build of several parts ticks one | built line takes one part | `part=A,B`, one approval ticks each |
| Numbered parts are refused | two readers: `old-parts.js` letters, `spec-parts.js` any word | one reader in `spec-parts.js` |

## Feedback issues (read 29-12)

| Issue | Concern | Settled |
|---|---|---|
| #750, #671 point 3 | a small finding loses its place, has no date | step 18 (the date partly) |
| #648 item 11 | the cap question outlives its answer | step 17 |
| the other 11 | none here (openings read) | no |

## Parts

| Part | One concern | Build items | Who |
|---|---|---|---|
| A | lens code out: hooks, `verdict`, `worktree`, `steps-*`; old `role/lens` facts still never count | 3 | Codex |
| B | second read and four knobs, update step, map settings, ready questions | 4 | Codex |
| C | two cap answers, no `tests-written` refusal, `--probe`, `designProbe` | 4 | Codex |
| D | `LIGHT_EXCLUDED` and core `riskyPaths` into `lib/risky-list.js` (lists itself); small rule | 2 | Codex |
| E | approvals and parts count by commit | 4 | Codex |
| F | the other folded fixes | 6 | Codex |
| G | every text, step list, `module-reviewer` role and map row, area page | 4 | Claude builder |

- Codex refuses agents, rules, skills and `docs/features`, so those are all in G.
- A to F first: a text ordering a removed step only costs work; a removed text with a live gate would lock. One branch, one PR: main sees neither.

## Touches

**Files and callers**: from `git grep`, under `scripts/` (`map touches` not run).

- A: `hooks/agent*.js`, `review-notes.js`, `story/verdict*.js` (not `verdict-lens`), `handoffs.js`, `worktrees.js`, `ship/accept.js`
- B: `story/spec-ready.js`, `steps-*.js`, `design-probe.js`, `codex/kinds.js`, `audit/*`, `lib/config-work.js`, `migrations.js`
- C, D: `story/round-cap.js`, `cards.js`, `route.js`, `lib/config-router.js`, `ship/ci-merge.js`, new `lib/risky-list.js`
- E, F: `story/steps-ship.js`, `spec-parts.js`, `spec-agree.js`, `verdict-lows.js`, `ship/ship.js`, `merge.js`, `approval-*.js`
- G: `agents/*`, rules and skills naming a removed part, the area page, `docs/parity.md`, `story/workflow-*.js`

**Gone or changed**: gone `Pass: builder`, `Lens:`, `module-reviewer`, `--probe`, `split`, `drop`, the removed keys (A, B, C, G)

**Old tests** (builders run `trickster tests old 1490`)

| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/refinement-round.test.js`, `design-probe-config.test.js` | drop | subject goes | B, C |
| `codex-job-kinds`, `stale-specs*`, `spec-use-cases*` tests | update | removed keys, no `warn` | B |
| `guardrails-*`, `phase4-tests-first`, `phase4-tiny-route` tests | update | two answers, no card refusal; commit order stays | C |
| `phase4b-docs*`, `switch-part-f`, `workflow-map`, `agents-per-profile` tests | update | removed texts and role | G |
| `test/story/design-polish.test.js` | keep | UX lenses | A |

**Lanes**: not tried.
**Build items**: 27.
**In flight**: `gh pr list` showed no open PR (29-12).

## Alternatives and non-goals

- Chosen: parts, most removed first.
- Rejected: renaming the stored route `tiny` (a state migration for a word).

## Design probe

Uncovered: a verdict on the wrong story: Not included
General form: one removed-keys table and one update step; a later removal adds a row
Wins: fewer agent runs and settings at once; later stories edit one list
Cost: seven builds, one CI run
Changeability: risky files in `lib/risky-list.js`, steps in `workflow-map-steps.js`, both data
Loop: none: a one-time removal; every update runs the key repair

## Rollout

- An old pinned copy reads a repaired file: removed keys have defaults there.
- A new copy reads an unrepaired file or branch: `dropOld` drops the keys.
- One branch, one merge.
- Then another project updates and uses it; tokens, fix rounds and time are compared with the note of 28-12. Worse: the removed part comes back first.
- Undo: revert the merge.

## Contract

- Removed config keys: as in "The agreed removals". Kept: `prGate.router.*`, `runtime.protected`, `shortLines`, `codexNever`.
- CLI: `story answer` takes `more`, `accept`; `story idea --probe` and `worktree --lens` go; the built line takes `part=A,B`.
- Old data: `split`, `drop` answers still reset the round count; `pass=builder` facts never count as the critic.
- Output: `next hotfix` prints steps; update prints a notice per key.

## Test plan

Journey small (`test/story/work-router.test.js`):
  1. a feature card of one skill text, 30 declared lines → `tiny`, no spec asked
  2. Refused: 21 code lines, 151 text lines or a risky file → spec asked
Journey cap (`test/story/guardrails-answers.test.js`):
  1. `more`, then `story end <id> dropped` → ended
  2. Refused: `split`, `drop` → usage naming `more`, `accept`
  3. every CHANGES role approves a later head → question closed; one of two → open
Journey old-settings (`test/unit/removed-review-keys.test.js`):
  1. every removed key in config and clone settings → loads; update removes each with a notice; a second run none
Rules (unit tests):
- verdict before built or before the PR fact → one approval; `part=A,B` and numbered parts tick
- unread critic time gives no yes; a pending required run gives no approval
- a low's gap keeps its file; `/hotfix` prints six steps; every former risky entry stays risky

Test files: `test/unit/removed-review-keys.test.js`, `test/story/work-router.test.js`, `test/story/guardrails-answers.test.js`, `test/story/review-release.test.js`, `test/story/big-story-parts.test.js`, `test/story/spec-ready-agreed.test.js`, `test/merge/review-release-merge.test.js`, `test/story/verdict-lows.test.js`, `test/story/moments.test.js`, `test/unit/risk-names.test.js`

## Status

- Draft; no test run, `map touches` and `tests old` not run.
- Next: critic, then the three open questions.
