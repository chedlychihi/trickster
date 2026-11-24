---
name: where
description: "Use when the user types /where, \"where\", or asks where things live (the stories, the dashboard, logs, worktrees) or what a workflow word means."
---

# Where

Answer from this list; a question about one word or place: its one line. The onboarding guide with the daily loop
comes in phase 8.

## Where things live

- The config: `trickster.config.json` at the project's root (committed).
- The state: `.trickster/` in the main checkout (gitignored, shared by every worktree): `stories.json`,
  `facts.jsonl` (every change of state, append only), `cards/`, `handoffs/`, `agents-active.json`, `memory.json`.
- The stories: `trickster story list`; one story: `trickster story show <id>`; the left-out ones: `trickster story orchestrate`.
- The rules a session uses: `trickster rule <kind>:<name>` (the project's override first); every override:
  `trickster doctor`.
- The playbooks: the config's `playbook.team` (everyone) and `playbook.owner` (the owner's clone only).
- The audit ratchets: `.trickster-baselines/` (committed).
- Worktrees: the scratchpad of the agent that made them, or `devEnv.worktreeRoot`.
- The dashboard: phase 6.

## Glossary

- **Story**: one piece of work on the list, with a stage (Inbox, To do, Spec, Tests, Building, Checks, Your look,
  Waiting merge, Done, On hold).
- **Fact**: what happened (an agent started, tests written, built, shipped, merged); the facts move the stages.
- **Round**: related stories on one branch and one PR.
- **Job card**: the brief a builder gets; refused without the story's `tests-written` fact.
- **Batch**: the stories a session works on, with its goal.
- **Mode**: Light, Normal, Turbo or Night (`git config trickster.mode`).
- **Override**: the project's own file in place of a core agent, skill or rule (never a safety gate).
