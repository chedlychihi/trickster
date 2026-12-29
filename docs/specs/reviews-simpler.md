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
Threat model: a careless agent, not an attacker; test for: a gate opened by a removed key, a small label on big work, an old yes on new work, a cap closed without the user.

Flow:
  1. You ask for a change → small: built, read once; else spec, one reader, your yes, review.

Who can do what: unchanged: the main conversation writes your yes, a reviewer agent a verdict.
Created / changed: an update step removes dead keys from the project file and the clone's settings.
Ends / cleanup: nothing new is created; old facts stay readable.
Settings: in Contract.
Notifications: `trickster update` prints a notice per removed key.
Reuse: `config-work.js:SHIP_GONE`, `GONE_AGENTS`, `dropOld`; `workflow-map-steps.js:MOMENTS`; `route.js:riskyList`; `gap-place.js`; `old-parts.js:list`.
Not included: judging risk by what a change does; changing the risky files; a new size rule for cards; merge, check levels, Away; moving a verdict.
Open questions:
- 1. May a round-cap question close by itself (step 17)? It softens "after two failed rounds of fixes, you decide". Recommended: yes, only when every role that said CHANGES approved one later head.
- Defaults, not asked: a fix with no story (#1467) gets no size limit; `warn` settings, `designProbe.kinds` and `codexPromptPaths` go, with a notice.

## Use cases

- You want a small fix built with no spec and read once → Spec value 2
- You want a text change in a docs or chore story read once → Spec value 2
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
2. Small or text-only and not risky: no spec, one reader. Small is a card of at most 20 changed lines; text only is a docs or chore story with no code change, at most 150 lines (`shortLines`).
3. One spec reader, who also lists the attacks. The security review of the built code stays. Every verdict keeps `--classes`.
4. "The risky list stays with the same files and moves to one place; the code reviewer may still call the security reviewer."
5. Steps stand only in the one step list, refusals only in code, always-true rules in one short text; every other copy goes or points there. The hotfix steps join the list.
6. Other projects' settings files keep loading.
7. The five main rules of the area page stay.

## The agreed removals

| Goes | Instead | Key to repair | Part |
|---|---|---|---|
| Second spec read: `Pass: builder`, `readRefusal`, `refinement` and its setup question; security spec pass | the one reader lists attacks, isolation and uncovered cases | `refinement` | B, G |
| Tiny route, direct path, short path as three ways | one written rule; code unchanged | none | G |
| Risky by folder or file name | not removed (value 4) | none | none |
| Lens reviews, `Lens:` brief line, `worktree --lens` | card and security review | none | A, G |
| `module-reviewer`, rules `lens-*` | `assess` in conversation | `agents.module-reviewer` | G |
| `tests-written` as a gate (card, brief, start) | commit order; fact still recorded | none | C |
| Round-cap `split`, `drop` (answers and dashboard buttons) | `more`, `accept` | none | C, G |
| `review.fixRounds` | fixed at 2 | none: the config refuses the key today; only `fixRoundsOf` goes | C |
| `probe:` report lines, `--probe`, `probe-missing` | the spec's `## Design probe` stays | none | C, G |
| `designProbe.kinds` | fixed: features and risky work | `designProbe` | C |
| `specReady`, `staleSpecs`, `specCases` | always block | the three | B |
| `codexPromptPaths` | the default paths; `codexNever` stays | `codexPromptPaths` | B |

- Keys are rows of `SHIP_GONE` (profile keys per profile name); `module-reviewer` joins `GONE_AGENTS` and the clone-settings pattern of `REPAIR_GONE`. No new mechanism, no format number change.
- A list like `["feature","fix"]` in `designProbe.kinds` loses probes on fixes.
- A project's override of `agent:module-reviewer` or `rule:lens-*` is then refused (`overrides.js`: no core file to replace); doctor names it.
- The `ux-reviewer`'s `verdict --lens` stays.

## The one small-change rule

No code changes for it; G writes it once, in the `no-spec` step line.

| Not risky and | Spec | Built by | Reader |
|---|---|---|---|
| a card of at most 20 changed lines (the `tiny` route) | none | builder, test first for a feature or fix | card |
| a docs or chore story, no code, at most 150 lines of text | none | main conversation, no card | card; security if the text steers agents |
| a fix with no story (#1467) | none | `fix/` branch, test first, `ship` makes the story | from the diff |

- Anything else: spec, one reader, your yes, builder.
- A docs-only card (`tinyPaths`) stays on the tiny route at any length, as today.
- G: the first questions step names the concept in plain words.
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
| Stop a build until a spec was read and you said yes | `test/story/spec-ready-facts.test.js` |
| Be asked first questions before a draft | `test/story/start-list.test.js` |
| Get risky work read by card and security | `test/ship/short-path.test.js` |
| Add your own risky paths | `test/story/work-router.test.js` |
| Add your own stopping reviewer | `test/story/own-agents-verdict.test.js` |
| Fix something small with no spec | `test/story/phase4-tiny-route.test.js`, `test/ship/one-hotfix-way.test.js` |
| Ship a text change with one reader | `test/ship/short-path.test.js` |
| Prove the test came first | `test/unit/tests-first-test-only.test.js` |
| After two failed rounds: more, accept, or end the story | `test/story/guardrails-answers.test.js` (new: end after `more`; PR closed by hand) |
| Keep Codex off texts that steer agents | `test/codex/codex-job-kinds.test.js` |
| Record causes with a verdict | `test/story/verdict-command.test.js`, `test/story/lessons-causes.test.js` |
| Get a moment's steps | `test/story/moments.test.js` (new: hotfix) |
| Hotfix a live branch that is not the base | new: ship `--base <live>`, then merge |
| Update with old keys set | new: `test/unit/removed-review-keys.test.js` |

Gone, agreed:
- Risky work is no longer forced to have its tests written by another agent: commit order proves order, not a second author.
- `drop` closed the PR by itself.
- `refinement: always`.
- Probes on kinds other than feature.

- The open steps of the story, the notes and the feedback issues, each judged: `reviews-simpler-data.md`.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | lens review code out; old `role/lens` facts still never count (Codex) | 3 |
| B | second read and four knobs, their repair rows (Codex) | 4 |
| C | two cap answers and buttons (Codex) | 3 |
| D | `LIGHT_EXCLUDED` and core `riskyPaths` into `lib/risky-list.js`, which lists itself (Codex) | 1 |
| E | approvals and parts count by commit (Codex) | 4 |
| F | folded fixes of steps 3, 5, 10 (Codex) | 3 |
| G | every text, the step list, `module-reviewer`, the area page (Claude builder) | 4 |
| H | no `tests-written` refusal, probe code and key (Codex) | 2 |
| I | folded fixes of steps 17, 18 (Codex) | 2 |

- Codex refuses agents, rules, skills and `docs/features`, so those are all in G.
- G last: a text ordering a removed step only costs work; a removed text with a live gate would lock. One branch, one PR.

## Touches

**Files and callers**: under `scripts/` unless named.

- A: `hooks/agent*.js`, `review-notes.js`, `story/verdict*.js` (not `verdict-lens`), `handoffs.js`, `worktrees.js`, `ship/accept.js`, `hooks/band/rows.mjs`
- B: `story/spec-ready.js`, `steps-*.js`, `ready-list.js`, `workflow-map-*.js`, `design-probe.js`, `card-spec-reasons.js`, `needs-you.js`, `orchestrate.js`, `codex/kinds.js`, `audit/*`, `checks/cheap-gates.js`, `staged-lint.js`, `lanes/end-check.js`, `ship/ci-merge.js`, `merge-gate.js`, `lib/config-work.js`, `settings.js`, `migrations.js`, `settings/ready-table.js`, `ready.js` (the second-reader question)
- C: `story/round-cap.js`, `steps.js`, `cards.js`, `card-list.js`, `cli-inbox.js`, `retro-log.js`, `hooks/agent-gates.js`, `agents-status.js`, `lib/config-workflow.js`, `dashboard/actions.js`, `needs.js`, `dashboard-src/board/needs/NeedRow.jsx`, built `dashboard/assets/app.js`
- D: `story/cards.js`, `route.js`, `lib/config-router.js`, `ship/ci-merge.js`, new `lib/risky-list.js`
- E: `story/steps-ship.js`, `spec-parts.js`, `fact-lines.js`, `checks/old-parts.js`, `ship/ship.js`
- F: `story/spec-agree.js`, `verdict-lows.js`, `ship/approval-*.js`, `hooks/review-settle.js`
- G: `agents/*`, rules and skills naming a removed part (with `skills/questions`), the area page, `docs/parity.md`, `story/workflow-*.js`

**Gone or changed**: gone `Pass: builder` (B, G); gone `Lens:` (A, G); gone `module-reviewer` (G); gone `--probe` (C, G); changed `more|accept|split|drop` (C, G); gone `specReady` (B); gone `staleSpecs` (B); gone `specCases` (B); gone `codexPromptPaths` (B); gone `fixRounds` (C); gone `refinement` (B); gone `designProbe.kinds` (H)

**Screen**: two buttons go; needs a confirmed `Targets:` picture, or your `Skip design check #1490`.

**Old tests**: the table is in `reviews-simpler-data.md`; builders run `trickster tests old 1490`.
**Lanes**: not tried.
**Build items**: 28.
**In flight**: `gh pr list` showed no open PR (29-12).

## Alternatives and non-goals

- Chosen: parts, most removed first.
- Rejected: a size rule for text cards (a feature with text still needs tests first, `checks/feature-tests.js`, so it would end in a refused merge).

## Design probe

Uncovered: a verdict on the wrong story: Not included
General form: the one removed-keys table and update step; a later removal adds a row
Wins: fewer agent runs and settings at once; later stories edit one list
Cost: nine parts, one CI run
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

Journey small (`test/ship/short-path.test.js`):
  1. a docs story of text under `shortLines` → `next` names the short path and its reader
  2. Refused: code in a docs story → ship names the file, nothing pushed
Journey cap (`test/story/guardrails-answers.test.js`):
  1. `more`, then `story end <id> dropped` → ended
  2. Refused: `split`, `drop` → usage naming `more`, `accept`
  3. every CHANGES role approves a later head → closed, round count kept; one of two → open
Journey old-settings (`test/unit/removed-review-keys.test.js`):
  1. every removed key in config and clone settings → loads; update removes each with a notice; a second run none
  2. unrepaired `specReady` or `staleSpecs` `warn` → the start is still refused
Rules (unit tests):
- a yes before its built line counts; one already used by an earlier built line of that commit does not
- an approved commit that holds the built one counts; one that does not, does not
- `part=A,B` and numbered parts tick; a `pass=builder` fact alone is no critique
- unread critic time gives no yes; a low's gap keeps its file; `/hotfix` prints six steps
- the risky list holds every entry of a literal copy of the old lists; a change of the list file after approval asks security again

Known limits, no new guard:
- A card's line count is not compared with the built size.
- Auto-ship passes no `--base` (`auto-ship.js:83-84`), so a hotfix writes no built line before its PR to a live branch.

Test files: `test/unit/removed-review-keys.test.js`, `test/ship/short-path.test.js`, `test/story/guardrails-answers.test.js`, `test/story/review-release.test.js`, `test/story/big-story-parts.test.js`, `test/story/spec-ready-agreed.test.js`, `test/story/verdict-lows.test.js`, `test/story/moments.test.js`, `test/unit/risk-names.test.js`

## Critique

Critic: spec-reviewer opus at 43b39e833, 8 findings
- 1: a text rule for cards would end in a refused merge → Spec value 2
- 2: step 8 would make `merge --auto` refuse → Spec value 1
- 3: the dashboard's two buttons were missing → Spec value 1
- 4: wrong key repair, unstated probe loss → Spec value 6
- 5: not buildable: Parts, Gone names, old tests, callers → Spec value 1
- 6: wrong cause proof, losses unnamed → Spec value 3
- 7: an old yes could count for new work → Spec value 5
- 8: no threat model or attacks → Spec value 4

## Status

- Draft after the critic; no test run.
