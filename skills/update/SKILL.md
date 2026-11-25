---
name: update
description: "Use when the user types /trickster:update, asks to update or upgrade trickster, or a hook refuses work because the pinned copy is missing or differs from the plugin."
---

# Update

The plugin is updated first. `trickster update`, run from the updated plugin, then moves this clone to it.

1. **Which version.** Run `trickster --version` (the plugin's version) and read `trickster` in `trickster.config.json`
   (the pin).
   - If the owner wants a newer version than the plugin has, tell them to update the plugin first:
     - `/plugin marketplace update trickster`, then `/plugin update trickster@trickster`;
     - or change the marketplace ref to the new tag (`#v<new>`);
     - then `/reload-plugins`.
     You cannot run slash commands for them.
   - The plugin is installed and updated from the main checkout, never from a worktree session. The Claude desktop
     app starts a worktree session with `--project-config-root <main checkout>`. A project-scope install made inside
     a worktree never loads there. An update from a worktree can uninstall the main checkout's install, and then
     trickster's agents and `/trickster:*` commands vanish in every session. If the main checkout's
     `.claude/settings.json` lacks `trickster@trickster` in `enabledPlugins`, tell the owner to run
     `claude plugin install trickster@trickster --scope project` in the main checkout.
   - If the plugin and the pin are the same version, the update re-saves this clone's pinned copy (a new clone, or
     a missing copy).
2. **Confirm** with the question tool (AskUserQuestion), naming the move: "Update trickster from <pin> to <plugin
   version>? It backs up the state and the config first."
3. **Run** `trickster update`. It does the following:
   - Checks the plugin's own files against the tag's commit. A moved tag or a plugin that differs is refused, and
     nothing changes.
   - Backs up the state and the config.
   - Saves the pinned copy.
   - Migrates the config and the state.
   - Moves the marketplace ref in `.claude/settings.json`.
   - Refreshes the git hooks.
   A failure restores the backup, so the clone stays on the old version. Report its lines, notices and override
   warnings as they are.
4. **Then:**
   - When the pin moved, say what to commit: `trickster.config.json` and `.claude/settings.json`, in one PR. The other
     clones run /trickster:update after it merges.
   - Run `trickster doctor --setup` and report it.
   - A lane whose command changed in the new config needs `trickster approve <lane>` again. The owner answers
     Claude Code's Allow prompt.
