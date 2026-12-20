<!-- template: spec v4 -->
# Agents cannot close stories or edit story files (#689)

Goal: the last part of `story-truth.md` part 0: a subagent never ends a story or writes trickster's own story files. No Allow prompts.

## Root cause
| Cause | Where |
|---|---|
| the agent guard refuses force, undo and batch, not close, delete or merge | `scripts/hooks/fact-guard.js` |
| a file tool or a redirect can rewrite the story list | the same hook guards only the run records and trust files |

## Use cases
- An agent tries to close or delete a story → Spec value 1
- An agent tries to edit the story list file → Spec value 2
- The owner or the main conversation closes a story, also at night → Spec value 3

## User journeys
First and daily:
- an agent types `trickster story done 5`: blocked, told to report it in its hand-off. → test: story-agent-guard
Failure and recovery:
- a commit message, `echo` or `grep` that holds the words passes. → test: story-agent-guard
Another person or machine:
- each clone gets the block with its update, nothing stored changes. → test: story-agent-guard
Leaving and off:
- an unattended run closes stories from the main conversation as today, with no prompt. → test: story-agent-guard

## Behaviour
| Rule | What |
|---|---|
| R1 | A subagent (`agent_id`) is refused: `story done`, `drop`, `delete`, `merge`, `resolve <id>` (a whole story, not a step `<id>.<n>`), `main merge`, `main retire`, `sweep apply`, `triage <id> decline` or `duplicate`, `import`, `release-import`, `doctor --restore` |
| R2 | A subagent's Write or Edit of `stories.json`, `facts.jsonl`, `view.json`, `sync.json`, `check-snapshot.json`, `runs.jsonl`, `checks.json`, `backups/list/manifest.jsonl` or anything under `pkg/` in the state folder is refused; the path is resolved first |
| R3 | A subagent's shell redirect or writing command naming one of those files is refused, as today for the run records |
| R4 | Only a command part that starts with the launcher counts for R1: quoted text never does |
| R5 | The main conversation and the owner's terminal are unchanged: no new refusal, no prompt |
| R6 | The message: `Blocked: <why>.` naming whose the command or file is, and to report it in the hand-off |

## Spec values
1. A subagent cannot end a story.
2. A subagent cannot write the story files.
3. No new prompt and no new stop for the owner or a night run.

## Touches
`scripts/hooks/fact-guard.js` (197 lines, stays under 260; the lists may go to `scripts/hooks/agent-verbs.js`), `docs/changes/689-agent-guard.md`, `docs/specs/story-truth-part0b.md` marked replaced.

## Alternatives and non-goals
Not chosen by the owner: Allow prompts on each command; dropping the part. Not done: the config's state and pin keys, a shell that builds the words at run time (a known limit, as today).

## Design probe
Uncovered: a script file or a built name passes, as for every text guard.
General form: the guard any project's agents get.
Wins: a sloppy agent cannot lose a story.
Cost: an agent reports, the main conversation closes.
Changeability: the two lists are constants.

## Rollout
One PR; no settings change, no migration.

## Contract
The hook exits 2 with the message on stderr; else 0.

## Test plan
Journey story-agent-guard (`test/journeys/story-agent-guard.test.js`): the hook run with a subagent input for each R1 verb and each R2 and R3 file, the quoted-text passes, and a step resolve passes; the same inputs without `agent_id` pass.

## Status
Draft, 20-12. Owner 20-12: block agents only.
