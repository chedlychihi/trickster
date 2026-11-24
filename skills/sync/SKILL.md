---
name: sync
description: "Use when the user types /sync, \"sync\", \"refresh\" or \"update the rules\"."
---

# Sync

Bring this clone up to date and tell the user what changed in the rules. Never force anything.

1. `git fetch origin`; `<base>` = the config's `branches.base`. Note `git config trickster.lastSync` (the last synced
   commit; empty on the first run: the merge base with `origin/<base>`).
2. On `<base>`: `git pull --ff-only`. On a branch: `git merge origin/<base>`; report conflicts, never resolve by
   force, never `--force`, never reset.
3. A lock file of the project's packages changed since the last sync: its install command, once.
4. What changed on `origin/<base>` since the last sync in the rules, one line each (what it now says):
   `git diff --name-only <lastSync>..origin/<base> -- CLAUDE.md AGENTS.md trickster.config.json .claude docs/rules`,
   plus the playbooks (`playbook.team`, `playbook.owner`).
5. `trickster doctor`: a new pin (`trickster` in the config) says "run trickster update in your own terminal" (the
   pinned version's `npx … update`: it saves the copy and migrates the state); the overrides it lists are the project's.
6. `git config trickster.lastSync <origin/<base> sha>`.
7. CLAUDE.md or a skill changed: say "/clear, then continue" (they load at session start).
