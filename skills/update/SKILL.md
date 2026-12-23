---
name: update
description: "Use when the user types /trickster:update, asks to update or upgrade trickster, or a hook refuses work because the pinned copy is missing or differs from the plugin."
---

# Update

The whole update runs from this chat, with no terminal step. One command moves the plugin and then the pinned copy.

Inspect `CLAUDE.md` for working rules. If present, show a table of its actual lines grouped by the proposed split:

| Split | Destination | What belongs there |
| --- | --- | --- |
| stays | CLAUDE.md | Project facts and hard rules |
| team | Team playbook (`playbook.team`) | Shared working rules |
| owner | Owner playbook (`playbook.owner`) | The owner's own workflow |

Ask through the question tool and move lines only on the owner's explicit yes. Without that yes, keep every line in
place. The update code never edits CLAUDE.md for this; missing playbooks are created from their template outlines,
and existing ones are left byte for byte. New corrections go to their home under `playbook-loop`.

1. **Which version.** Run `trickster --version` (the plugin's version) and read `.trickster/pkg/current.json` (this
   clone's version; `pin` in `trickster.config.json` when the project sets one). The target is the newest release tag
   (`git ls-remote --tags` of the plugin's repository, or the version the owner named); a project with `channel:
   "dev"` takes the newest tag, dev tags (`v<next>-dev.<N>`) included, and `trickster update` refuses a dev version in
   a `stable` project. The config holds only `channel` and `minVersion` (the floor): no update needs a PR. A tag is
   never moved. `trickster update --rollback` puts the previous saved copy back.
   - Same version as the pin and the plugin: the update re-saves this clone's pinned copy (a new clone, or a missing
     copy). Skip the plugin step: run `trickster update` and go to step 4.
   - The plugin is installed and updated in the main checkout, never for a worktree's path. The command does this
     itself, also when you are in a worktree session. It removes a stale install record of a worktree first, because
     `claude plugin update --scope project` updates the first project record it finds.
   - The Claude desktop app starts a worktree session with `--project-config-root <main checkout>`: a project-scope
     install made inside a worktree never loads there. If the main checkout's `.claude/settings.json` lacks
     `trickster@trickster` in `enabledPlugins`, the plugin is not installed for the project: the command's install
     step is `claude plugin install trickster@trickster --scope project`, run in the main checkout, never in a worktree.
2. **Confirm** with the question tool (AskUserQuestion), naming the move: "Update trickster from <pin> to <version>?
   It moves the plugin, backs up the state and the config first, and saves the new pinned copy."
3. **Run** `trickster update --from-chat <version>`. It does the following, one line per step:
   - First checks, with nothing changed: the fetch, the main checkout's own unsaved files, a diverged branch, a merge in
     progress and the version tags. Trickster's own lines in `.claude/settings.json` never block; the user's do.
     A refusal ends with `The plugin was not touched`: solve what it names, then run it again. A new major is out: it
     names the `--from-chat` line to run on the owner's yes.
   - Keeps the marketplace ref in `.claude/settings.json` on the branch `stable` (dev channel: `main`), never a version, with the package's folders as `sparsePaths`.
   - Runs `claude plugin marketplace update trickster` and `claude plugin update trickster@trickster` in the main
     checkout.
   - Only when the plugin is still on the old version: removes the marketplace at project scope (always
     `--scope project`), adds it again at `#stable`, and installs the plugin at project scope. On the dev channel
     these three use `--scope local` and the add has no `#ref` (the settings keep `ref: main`). The two commands to finish by hand
     are printed before the remove, and a failed add or install is tried once more.
   - After the `claude` calls `.claude/settings.json` gets back the bytes it had before them. A newer version of the same
     major that landed is taken and named.
   - Runs `trickster update` from the new plugin: it checks the plugin's files against the tag's commit (a moved tag or
     a plugin that differs is refused, nothing changes), backs up the state and the config, saves the pinned copy,
     migrates the config and the state, and refreshes the git hooks. A failure restores the backup, so the clone
     stays on the old version.
   Report its lines, notices and override warnings as they are. A `FAIL` line in the update steps is not the end: the
   re-register fallback runs when the plugin is still on the old version. When the command exits 1, name its last
   `FAIL` line, and run it again (it starts from the first step and repeats nothing already done).
4. **Then:**
   - Include any newly created playbooks in the project's PR; the command names each one it creates.
   - Pass on the update's reload line only when printed (`type /reload-plugins (<area> changed)`), or its
     `no reload needed for this update` line. You cannot run slash commands for them.
   - When the update prints `commit trickster.config.json and .claude/settings.json in a PR`, say what to commit:
     those two files, in one PR. The other clones run /trickster:update after it merges. A dev-channel project prints
     it once (the move to `"dev"`); later dev moves change only the clone's `current.json`.
   - When the update prints an `offer:` line, ask with the question tool (AskUserQuestion): "Allow trickster's own
     commands without a prompt?", listing every rule the line names. On yes, run the `trickster setup --allow` the
     line names (Claude Code asks the owner once more); on no, change nothing. The update itself never writes them.
   - Run `trickster doctor --setup` and report it.
   - A lane whose command changed in the new config needs `trickster approve <lane>` again. The owner answers
     Claude Code's Allow prompt; for several lanes run `trickster lanes --unapproved` and the owner replies `approve lanes` in chat.
