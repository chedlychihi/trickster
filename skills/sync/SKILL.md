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
5. `trickster doctor`: a new pin (`trickster` in the config) says to run /trickster:update (after the plugin moved to
   the new pin: it saves the copy and migrates the state); the overrides it lists are the project's.
   A project whose config sets `channel` to `"dev"` (its pin is `"dev"`; the version is the clone's
   `.trickster/pkg/current.json`): run `trickster update --latest` without asking. It takes the newest tag
   (`v<next>-dev.<N>` or a release, semver order: `0.1.3-dev.2` < `0.1.3`), or says `On trickster <version>, the
   newest.`; after a move its last line is `Updated to <version>: type /reload-plugins`: pass it on. No PR: nothing
   committed changes. `Update skipped: …` means another update runs in this clone. A `release` project (the default)
   is offered releases only, never a dev tag; its pin moves in a PR as always.
6. `git config trickster.lastSync <origin/<base> sha>`.
7. CLAUDE.md or a skill changed: say "/clear, then continue" (they load at session start).
