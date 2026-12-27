---
name: where
description: "Use when the user asks \"where\", what they can do here, where things live (stories, dashboard, logs, worktrees) or what a workflow word means."
user-invocable: false
---

# Where

Answer from this list; a question about one word or place: its one line. "How does it work here?" or a new user:
print the Walkthrough below as it is (/trickster:setup shows it too). The onboarding guide:
https://github.com/chedlychihi/trickster/blob/main/docs/onboarding.md

## Walkthrough

Daily loop: tell Claude the idea in your own words. It is saved as an idea or becomes a story; a feature gets a spec Q&A, a small fix ships without one.
`trickster:test-writer` commits the failing tests first, then `trickster:builder` (or Codex when it is on) writes the code, a
reviewer checks it, the local check runs only the lanes the change touches, and the PR merges once its commit status
is green and every line of the checklist is ticked, moved or dropped (and, for a screen, after your Look OK, or your standing yes: "auto look on"). The watcher records the merge.
Where to look: `trickster story list` (the stories and what needs you), `trickster doctor` (this clone's state),
`trickster doctor --setup` (what a new clone still needs), the playbooks (the config's `playbook` keys), the retro
(skill `retro`).
Modes, one per session: Light, Normal (the default), Turbo or Away (skill `orchestrate`). Light: one topic, built by
the main conversation; Normal: 2 `trickster:builder` agents; Turbo: 3; Away: a plan with a length agreed after the block of what needs you, before you leave. A mode changes
parallelism, never the checks. Codex jobs run in their own worktree and sandbox; their changes wait in the Codex inbox.
Commands you type (the `/` menu): /orchestrate, /questions, /recap, /session-end, /hotfix, /setup, /settings, /update.
Everything else, ask in your own words ("give me a checkup", "where is the dashboard?"). Next step of one story:
`trickster next`.

## Where things live

- The config: `trickster.config.json` at the project's root (committed); /trickster:setup writes it.
- How trickster works for you (the settings profile): /trickster:settings.
- The state: `.trickster/` in the main checkout (gitignored, shared by every worktree): `stories.json`,
  `facts.jsonl` (every change of state, append only), `cards/`, `handoffs/`, `agents-active.json`, `memory.json`,
  `pkg/v<pin>/` (the pinned copy the hooks run), `backups/` (the last update's backup).
- The stories: `trickster story list`; one story: `trickster story show <id>`; the left-out ones: `trickster story orchestrate`.
- The rules a session uses: `trickster rule <kind>:<name>` (the project's override first); every override:
  `trickster doctor`.
- The playbooks: the config's `playbook.team` (everyone) and `playbook.owner` (the owner's clone only).
- The audit ratchets: `.trickster-baselines/` (committed).
- Audit: `trickster audit` picks what is left over (rows you declined: `.trickster-baselines/audit.json`); before a take
  over it reads how the project works today (`takeover.json`). `trickster doctor --audit` measures docs and code.
- Worktrees: the scratchpad of the agent that made them, or `devEnv.worktreeRoot`.
- A new version: update the plugin, then /trickster:update.
- The dashboard: `trickster dashboard` prints its address.

## Glossary

- **Story**: one piece of work on the list, with a stage (Inbox, To do, Spec, Tests, Building, Checks, Your look,
  Waiting merge, Done, On hold).
- **Idea**: a wish that is no story yet. **Track**: stories with one goal. **Checklist**: the lines of one story.
- **Fact**: what happened (an agent started, tests written, built, shipped, merged); the facts move the stages.
- **Round**: related stories on one branch and one PR.
- **Job card**: the brief `trickster:builder` gets; refused without the story's `tests-written` fact.
- **Batch**: the stories a session works on, with its goal.
- **Work profile and away**: light, normal, turbo or night, and away off or on until a time (`trickster show`, which never asks).
- **Override**: the project's own file in place of a core agent, skill or rule (never a safety gate).
- **Lane**: one test command trickster may run, with the files that trigger it.
- **Pinned copy**: the saved, SHA-checked copy of trickster in `.trickster/pkg/` that the hooks run.
- **Pin**: the trickster version this clone runs (`.trickster/pkg/current.json`; a config can fix one with `pin`); after an update the plugin follows with `/reload-plugins`.
