<!-- template: spec v4 -->
# Five workflow gaps met on 20-12 (#1121)

Goal: the pipeline stops needing hand repairs that a night run cannot do.

**Build items:** 1 builders follow the checks switch · 2 the story's own spec · 3 a part's tests-first fact · 4 hand-offs that arrive (verdict caller, Codex collect)

## Root cause
| Gap | Cause (read in the code, 20-12) | Where |
|---|---|---|
| builders ran on the PC after `work --checks github` | `checksSetting` already ranks clone, then profile, then pc, and `work` prints `checks: github (clone)`; the profile key staying `pc` is by design. Not yet proven which reader still takes the profile key: the builder brief, the card text or an agent text (`agents/builder.md`, `job-card.md`, `feature-spec.md` name the key) | `scripts/lib/workflow-mode.js:74-90`, `scripts/story/builder-check.js:16-22`, `scripts/work/cli.js` |
| `spec-ready` agreed the parent's old spec | `assess` returns the first spec in Map order that passes; `findSpecs` fills the Map for the chain, so the wrong pick may come from the heading's `(#id)` link | `scripts/story/spec-ready.js` `assess`, `findSpecs`; `scripts/story/spec-agree.js` takes `done.spec` from it |
| part B's tests got no fact | `refact.js:17-18` filters evidence rows by `row.story === id` and none matched story 1117; the merge gate (`feature-tests.js:45-49`, `fact-check.js:21-23`) counts a Tests-first commit only before the branch's first code commit, which a part's tests on a shared branch are not | `scripts/story/refact.js`, `scripts/checks/feature-tests.js`, `scripts/story/fact-check.js` |
| a reviewer's verdict was refused as "main conversation" | a call is matched to its agent by a call-log line, kept for a window and cleaned after 10 minutes; a first or resumed call may have no line | `scripts/story/verdict.js:36-46`, `scripts/story/call-log.js:117-135` |
| Codex's commits sat only in the job clone | `collect` does `update-ref` on the job clone's branch and `reset --mixed`, and never touches the story's branch | `scripts/codex/collect.js:207-209` |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | builders follow the checks switch, the story's own spec | 2 |
| B | a part's tests-first fact | 1 |
| C | hand-offs that arrive (verdict caller, Codex collect) | 1 |

## Use cases
- The owner sets builders to CI once and every builder card and brief follows → Spec value 1
- A part's spec is agreed on its own file, never on its parent's → Spec value 2
- A part's tests-first commit counts on a shared branch → Spec value 3
- A reviewer's verdict and a collected Codex job reach the story without a hand step → Spec value 4

## User journeys
First and daily:
- `trickster work --checks github` (base `prGate.ci: github`): the next builder card and brief say GitHub. → test: workflow-gaps
- a branch holds the parent's agreed spec and the story's own draft: `spec-ready --agreed` agrees the draft; a draft with no critic fact is still chosen. → test: workflow-gaps
- a part's tests-first commit made after its sibling's code on one branch records a tests-written fact, and the merge gate accepts it. → test: workflow-gaps
- `codex collect` leaves the commits on the story's branch in its checkout. → test: workflow-gaps
Failure and recovery:
- a verdict call with no call-log line says which piece is missing and what to run; nothing is recorded. → test: workflow-gaps
- the story's branch moved on in a file the job changed: collect refuses and names both heads; the job clone is kept. → test: workflow-gaps
Another person or machine:
- another clone with its own `--checks` value on a shared branch reads its own value. → test: workflow-gaps
Leaving and off:
- an unattended run with a reviewer, a resumed reviewer and a Codex job needs no owner step. → test: workflow-gaps

## Behaviour
| Rule | What |
|---|---|
| R1 | One reader, `checksOf`, decides where builders check: the builder brief, the card text and `trickster work` all use it; a text names no profile key. First build step: reproduce which reader took the profile key, and say it in the change note |
| R2 | `spec-ready` and `spec-agree` try the specs whose `source.ids[0]` is the story's own id first, then the chain; the parent's agreed spec is used only when the story has no spec of its own |
| R3 | A tests-written fact is accepted for a Tests-first commit that comes after a sibling's code on the shared branch when that commit changes tests only and the story's own tests fail at it; the merge gate counts it for that story; `story refact` finds evidence rows of the story's parts too |
| R4 | A verdict call with no call-log line is refused as today; the refusal names the missing piece; the call-log line is written for a first and a resumed reviewer call and kept as long as the agent runs |
| R5 | `codex collect` fast-forwards the story's branch in the checkout that holds it (`merge --ff-only`); a dirty tree, a branch in use, a rewritten branch or a file both changed refuses with both heads named, exit 1; a branch that moved on with other files is collected on top (#1283); nothing is pushed |

## Spec values
1. One switch decides where builders check; the card, the brief and `trickster work` agree.
2. An agreement is written on the story's own spec.
3. Every part's tests-first commit is recorded and accepted by the gate.
4. A verdict and a collected job arrive without a hand step.

## Touches
| What | Files |
|---|---|
| Switch | `scripts/lib/workflow-mode.js`, `scripts/story/builder-check.js`, `scripts/work/cli.js`, `agents/builder.md`, `skills/orchestrate/job-card.md` |
| Spec choice | `scripts/story/spec-ready.js`, `scripts/story/spec-agree.js` |
| Facts | `scripts/story/refact.js`, `scripts/story/fact-check.js`, `scripts/checks/feature-tests.js` |
| Verdict | `scripts/story/verdict.js`, `scripts/story/call-log.js` |
| Codex | `scripts/codex/collect.js` |
| Tests | `test/journeys/workflow-gaps.test.js` and its lane `workflow-gaps` in `trickster.config.json` |
| Docs | `docs/changes/1121-workflow-gaps.md` |

## Alternatives and non-goals
Not done: a new gate; any change to who may record a verdict (only a reviewer agent, never the main conversation by a start fact alone); Codex reviewing its own code; pushing a collected branch.

## Threat model
- A forged `TRICKSTER_AGENT` or caller never lifts an agent's own role; the main conversation never inherits another agent's call-log line (R4).
- Two reviewers at one sha each record their own verdict.
- A tests-written fact on a later commit is accepted only when the commit changes tests only and fails (R3): no way to skip tests-first.
- Collect never force-moves a branch (R5).
Bug classes to test: forged caller, two reviewers, a code commit passed off as tests, a diverged or dirty branch.

## Design probe
Test: a branch with two specs, a part's tests after a sibling's code, a resumed reviewer's verdict call, a diverged branch at collect.
Uncovered: two stories on one branch with the same spec file.
General form: any project with parts of a main story and agents that resume.
Wins: no hand repair in a night run.
Cost: refact and verdict lookups read more of the facts log.
Changeability: each rule sits in one function.

## Rollout
One PR; no settings change; the config format is unchanged, so no migration. Risky route (verdict gate, publishing a Codex job): security review, and a first real run in the PR.

## Contract
No file or API shape changes. `trickster work` prints the value in use and its source.

## Test plan
Journey workflow-gaps (`test/journeys/workflow-gaps.test.js`): one test per rule R1-R5 with its failure path, on temp projects and fake agents; ids: story 11, part 12, parent 10, branch `feature/a-gaps`; R1 sets `prGate.ci: github`.

## Critique
- 1 taken: R1 rewritten around the readers, reproduce first; Touches fixed to `scripts/work/cli.js`
- 2 taken: R3 covers gate and refact; tests-only commit that fails
- 3 taken: R4 no start-fact fallback; fix the call-log line; Threat model added
- 4 taken: R2 ordering by `source.ids[0]`, a draft with no critic fact included
- 5 taken: R5 `merge --ff-only`, refusals, no push
- 6 taken: one journey per gap and the failure paths, ids given, `prGate.ci` set
- 7 taken: Threat model line
Owner: agreed 20-12, values a4647ce7, main 8814d23a0

## Status
Agreed 20-12; tests first: 41c6d024 (12 failing, `test/journeys/workflow-gaps.test.js`). Next: build.
