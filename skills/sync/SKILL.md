---
name: sync
description: "Use when the user says \"sync\", \"refresh\" or \"update the rules\"."
user-invocable: false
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
5. `trickster doctor`: a version below `minVersion` says to run /trickster:update; the overrides it lists are the
   project's. Every project (the config holds `channel` and `minVersion`; the clone's version is
   `.trickster/pkg/current.json`): run `trickster update --latest` without asking. A `stable` project takes the newest
   release of its major, a `dev` project the newest dev tag, or it says `On trickster <version>, the newest.`; after a
   move, pass on its last line: `Updated to <version>: type /reload-plugins (<area> changed)` or
   `Updated to <version>: no reload needed for this update`. Ask for a reload only when printed. No PR: nothing committed changes.
   `needs the owner: …` (a new major, or a config or state format migration): tell the owner, who runs
   /trickster:update. `Update skipped: …` means another update runs, or the source is unreachable. A project with a
   `pin` in its config stays on it (its update is a PR).
6. `git config trickster.lastSync <origin/<base> sha>`.
7. CLAUDE.md or a skill changed: say "/clear, then continue" (they load at session start).
