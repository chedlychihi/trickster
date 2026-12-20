<!-- template: spec v4 -->
# Agents cannot close stories or edit story files (#1113, part of #689)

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
- a multi-line commit message, `echo` or `grep` that holds the words passes. → test: story-agent-guard
Another person or machine:
- each clone gets the block with its update, nothing stored changes. → test: story-agent-guard
Leaving and off:
- an unattended run closes stories from the main conversation as today, with no prompt. → test: story-agent-guard

## Behaviour
| Rule | What |
|---|---|
| R1 | A subagent (`agent_id`) is refused, each as the full command: `story done`, `story drop`, `story delete`, `story merge`, `story resolve <id>` (a whole story; a step `<id>.<n>` passes), `story main merge`, `story main retire`, `story sweep apply`, `story triage <id> decline` or `duplicate`, `story release-import`, `trickster import`, `trickster doctor --restore`. `trickster merge <pr>` passes |
| R2 | A subagent's Write or Edit of `stories.json`, `facts.jsonl`, `view.json`, `sync.json`, `check-snapshot.json`, `hook-calls.jsonl`, `runs.jsonl`, `checks.json`, `backups/list/manifest.jsonl`, or anything under `cards/` or `pkg/`, in the state folder only; the path is resolved first (8.3, `..`) |
| R3 | A subagent's shell redirect or writing command naming one of those files under the state folder is refused. The same names elsewhere in a project pass; running the pinned CLI from `pkg/` passes. `runs.jsonl` and `checks.json` stay as today |
| R4 | For R1 a command part counts when it begins with the launcher: `trickster`, `trickster.cmd`, `trickster.exe` or `node <a path holding trickster>`, also after `&` or `VAR=x`. Parts are split outside quotes: a line inside a quoted commit message never counts |
| R5 | The main conversation and the owner's terminal are unchanged: no new refusal, no prompt |
| R6 | The message: `Blocked: <why>.` naming whose the command or file is, and to report it in the hand-off |
| R7 | A Codex job runs with `TRICKSTER_AGENT=codex`, so the CLI treats it as an agent (Codex has no hook) |

## Spec values
1. A subagent cannot end a story.
2. A subagent cannot write the story files.
3. No new prompt and no new stop for the owner or a night run.

## Touches
| What | Files |
|---|---|
| Guard | `scripts/hooks/fact-guard.js` with a new `scripts/hooks/agent-verbs.js` (each under 260 lines) |
| Codex | `scripts/codex/jobs.js` |
| Tests | `test/journeys/story-agent-guard.test.js` and its lane's `files` and `command` in `trickster.config.json` |
| Docs | `docs/changes/1113-agent-guard.md`, `docs/specs/trust-model.md` (its #689 part 0b line), `docs/specs/story-truth-part0b.md` marked replaced |
| Old tests | none change |
| In flight | none touches these files |

## Alternatives and non-goals
Not chosen by the owner: Allow prompts on each command; dropping the part. Not done: the config's state and pin keys; a shell that builds the words at run time or a script file (a known limit, as today).

## Design probe
Threat model: a sloppy subagent typing a plain command or writing a state file, not a hostile one. Test each verb in both shells and each launcher form, 8.3 and `..` paths, quoted text, look-alike project files, main-conversation passes.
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
Journey story-agent-guard (`test/journeys/story-agent-guard.test.js`): the hook run with a subagent input for each R1 verb and each R2 and R3 file, the passes of R1, R3 and R4; the same inputs without `agent_id` pass; the Codex job environment holds `TRICKSTER_AGENT=codex`.

## Critique
- 1 taken: R3, only under the state folder, `pkg/` only as a write target
- 2 taken: R1, full commands
- 3 taken: R4, launcher forms
- 4 taken: R4, split outside quotes
- 5 taken: R7
- 6 taken: R2
- 7 taken: Touches, story number
- 8 taken: Threat model

## Status
Agreed, 20-12, critic done. Owner 20-12: block agents only. Not built. Tests first: 33d02c34.
