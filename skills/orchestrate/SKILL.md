---
name: orchestrate
description: "Start or continue the work with agents. Use when the user says \"orchestrate\", hands over a batch of stories, asks to \"continue\" or \"finish the stories\" with agents, when a session resumes such a batch, and on every agent's completion notice."
---

# Orchestrate

The main conversation hands out work; it doesn't build (Light mode and the direct path in `notice.md`: it does). Agents can't start agents. Each detail
file of this folder is read only at the step that names it (`trickster rule skill:orchestrate/notice` prints
`notice.md`, and so on, the project's override first).

## Session start

Silent steps first, said only when one needs you: skill `sync` (this clone on the latest base branch; on the dev channel its
`trickster update --latest` moves the clone to the newest dev tag without asking), `trickster doctor` (fix any problem it names;
say the mode only when it is not Normal), and `trickster dashboard --ensure` (none running starts one, even in Away; Away keeps a
running one at any SHA; say its one address or reason line). Then `trickster story orchestrate`: it prints the view of `trickster story status`
(the saved hand-off under Notes); tell it in at most 12 lines, with no plan line of your own. Ask **one** question (question tool, at most 3 options):
"Continue the plan, move the line, or look at the Inbox?", then go on the answer (`list.md`, the sweep; `plan.md`). Issue intake, learn and lessons
run at a night's end (`batch.md`, "night's end"); a new idea goes to the Inbox at once.
**An idea or wish is discussed first** (`idea.md`): recording it is not agreeing.

## The state is the story list

A fresh session resumes from it. **Every change of state is a fact in the same turn, written by its tool or hook, never by hand** (an agent starts or stops, a
branch is built, a PR opens or merges; a wrong one is repaired with `story fact … --force "<reason>"`; a true fact line the hand-back refused: `trickster story refact <id>`, main conversation only): facts move stage, agent and PR; reports use the log, never steps. Nothing lives only in the
conversation; long output goes to files. Related stories are a round: one branch and one PR. Details: `list.md`.

## Leaving: the Away block

The same call prints the view, what waits under "Needs you:", and "Then Away for up to 5 h: #a, #b" (the stories that fit,
with specs done). Say both, then **one** question (question tool):
"Do the block now / later / skip". The same offer comes when the user says they are leaving (the hook adds it), unless they only ask
about Away. The block, one question-tool round each, in this order, nothing skipped silently: (a) merges: every green,
reviewed PR in one multi-select; (b) the `later` log entries (proposals waiting for you) and each UI story's Look OK (none under `autoLook`, skill `ship-a-branch`), (a) and (b) by skill `questions`; (c) the
sweep (`list.md`, "The sweep"): ideas to take in, stories to end and the path in one round; (d) spec and re-spec Q&A for every story the Away plan
needs. Then one question: "Night run until <clock> / Away for 1 h / 3 h / 5 h" (the config's `modes.awayLengths`; the clock time
defaults to `modes.morning`). A night is offered as its question round, not a finished plan; both: `modes.md`. A night run and an Away block open with its Preparation (`story orchestrate --ready`, every open question in one message). Only a whole-message "back", "stop away" or "normal mode" ends Away (any other message keeps it): at return (or when its time ran out) show the `story status --since …` the hook names and what it adds,
never the backlog. Idea and spec rounds: `list.md`. A look back answer: `ux-built.md`.

## Priorities

- The order is the list's own (`plan.md`); nothing below the line starts but a ship blocker, a hotfix or a story with its own open PR; work a foundation in flight would redo waits for it.
- Urgent work may stop a lower job at once: committed, its story says where it stopped, no process left.
- A step over 30 min: ask the agent what it waits on, then fix the cause or stop it.

## Every completion notice

`notice.md`: read the report and its hand-off, update the story, review the build, ship, fill the free slot with the
user's pick, then tell the user by rule `chat-messages` (only what changed for them, the question last).
After every agent's end, `trickster next #<id>` names the step that follows, who does it and the command.
When the owner asks "what now": `trickster next`, one line for each story in flight.

## Slots, modes, merging

Slots per mode: `notice.md`; the modes (Light, Normal, Turbo, Away): `modes.md`. Merging, improvements and the
line reached: `batch.md`. After each merge: `trickster story catch-up --merged <sha>`, then re-ship and a delta review (`notice.md`, step 3).

## The playbook loop

A result came back wrong, or the user corrected you: fix the rule it ran on, not the chat (`trickster rule
rule:playbook-loop`), and in the same turn tell them: `Playbook: <file> now says …`.
A problem that holds work up (a bug, a workflow problem, a redundant step) gets its root cause first: the story's first
goal is why it happened and improving that cause, then the fix of today's case (`Root cause:`, `Improve:`, `Fix:`).
The scope, the order, the lesson's home and the Q&A round: rule `playbook-loop`.

## Codex jobs

Skill `codex`: run a saved card with `trickster codex run <story>`, read its report and collect its patches with
`trickster codex collect <story>`. Review the inbox's Changes view before the normal local check and ship.
Offer Codex for a story only when `trickster codex kind <story>` prints `Codex: takes`; `never` (screens, prompts, risky
jobs by default, `work.profiles.<name>.codexNever`) goes to a builder.
