<!-- template: spec v4 -->
# Five workflow gaps met on 20-12 (#1121)

Goal: the pipeline stops needing hand repairs that a night run cannot do.

**Build items:** 1 one checks switch · 2 the story's own spec · 3 a tests-written fact per story · 4 hand-offs that arrive (verdict caller, Codex collect)

## Root cause
| Gap | Cause | Where |
|---|---|---|
| builders ran on the PC after `work --checks github` | the switch and the profile key `builderCheckOn` are two values; the profile wins silently | `scripts/lib/workflow-mode.js`, the `work` command |
| `spec-ready` agreed the parent's old spec | it takes the first spec on the branch that passes; a part inherits its parent's agreed spec | `scripts/story/spec-ready.js` `assess` |
| part B's tests got no fact | the hook and `story refact` accept a tests-written fact only for the branch's first Tests-first commit | `scripts/story/fact-lines.js`, `scripts/story/refact.js` |
| a reviewer's verdict was refused as "main conversation" | the caller is found from a call-log line; a resumed or first call finds none | `scripts/story/verdict.js`, `scripts/story/call-log.js` |
| Codex's commits sat only in the job clone | `codex collect` commits in the job clone and leaves the story branch alone | `scripts/codex/collect.js` |

## Use cases
- The owner sets builders to CI once and every builder follows → Spec value 1
- A part's spec is agreed on its own file, never on its parent's → Spec value 2
- A part's tests-first commit counts, whatever the branch holds before it → Spec value 3
- A reviewer's verdict and a Codex job reach the story without a hand step → Spec value 4

## User journeys
First and daily:
- `trickster work --checks github` makes the next card say GitHub; `trickster work` prints the value in use. → test: workflow-gaps
- a story whose branch holds its parent's agreed spec and its own draft: `spec-ready --agreed` agrees the draft. → test: workflow-gaps
- a second Tests-first commit by a test-writer records its own tests-written fact. → test: workflow-gaps
- `codex collect` leaves the commits on the story's branch. → test: workflow-gaps
Failure and recovery:
- a verdict call whose caller cannot be found says why and what to run, and nothing is recorded. → test: workflow-gaps
Another person or machine:
- a project that never set `--checks` keeps its profile value, and `trickster work` shows it. → test: workflow-gaps
Leaving and off:
- an unattended run takes the same paths; none asks the owner for a hand step. → test: workflow-gaps

## Behaviour
| Rule | What |
|---|---|
| R1 | `work --checks github|pc|default` writes `builderCheckOn` of the active profile in this clone; `trickster work` prints that value and where it comes from |
| R2 | `spec-ready` and `spec-ready --agreed` take the spec of the story's own latest critic fact; with none, the spec file the story's own commits added; a parent's agreed spec is used only when the story added none |
| R3 | A tests-written fact is accepted for each Tests-first commit of the story, when its tests fail at that commit; `story refact` finds the commit by the story's tag, not only the first |
| R4 | A verdict from a reviewer's own call is matched to the agent by its start fact when no call-log line exists; a refusal names the missing piece |
| R5 | `codex collect` puts the commits on the story's branch in the story's own checkout, fast-forward only; a diverged branch refuses with both heads named |

## Spec values
1. One switch decides where builders check; `trickster work` shows it.
2. An agreement is written on the story's own spec.
3. Every tests-first commit of a story is recorded.
4. A verdict and a collected job arrive without a hand step.

## Touches
| What | Files |
|---|---|
| Switch | `scripts/lib/workflow-mode.js`, `scripts/story/cli.js` (work) |
| Spec choice | `scripts/story/spec-ready.js`, `scripts/story/spec-agree.js` |
| Facts | `scripts/story/fact-lines.js`, `scripts/story/refact.js` |
| Verdict | `scripts/story/verdict.js`, `scripts/story/call-log.js` |
| Codex | `scripts/codex/collect.js` |
| Tests | `test/journeys/workflow-gaps.test.js` and its lane in `trickster.config.json` |
| Docs | `docs/changes/1121-workflow-gaps.md` |

## Alternatives and non-goals
Not done: a new gate; any change to who may record a verdict (only a reviewer agent); Codex reviewing its own code.

## Design probe
Test: a branch with two specs, a second tests-first commit, a verdict call from a resumed reviewer, a diverged branch at collect.
Uncovered: two stories on one branch with the same spec file.
General form: any project with parts of a main story and agents that resume.
Wins: no hand repair in a night run.
Cost: refact and verdict lookups read more of the facts log.
Changeability: each rule sits in one function.

## Rollout
One PR; no settings change; the config format is unchanged, so no migration.

## Contract
No file or API shape changes. `trickster work` prints one more line.

## Test plan
Journey workflow-gaps (`test/journeys/workflow-gaps.test.js`), fake agents and a temp project, one test per rule R1-R5.

## Critique

## Status
Draft, 20-12. Next: critic, Q&A (unattended: recommended answers), tests first.
