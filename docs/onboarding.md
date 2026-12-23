# Onboarding: trickster on your repository

For a developer (or the second person of a two-person team) starting with trickster. Windows first; Node 22 or later,
git, and the GitHub CLI (`gh auth login`; for the private repository also `gh auth setup-git`).

## Install

trickster installs like other Claude Code plugins: everything happens in the chat, and Claude guides each step. Use the
repository owner from the installed plugin's `repository` for `<owner>` (currently `chedlychihi`) and the release your
project pins for `<version>` (this release: `0.1.3`).

1. For the private repository, once per PC, in your own terminal:

   ```sh
   gh auth login
   gh auth setup-git
   ```

   Claude Code fetches the private repository through your git credentials.
2. In Claude Code, at your project's root, add the marketplace pinned to that release, install the plugin (project
   scope), then reload:

   ```text
   !claude plugin marketplace add <owner>/trickster#v<version> --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
   !claude plugin install trickster@trickster --scope project
   /reload-plugins
   ```

   `--sparse` fetches the package without its tests and docs; a Claude Code that refuses it: leave it out.

3. Type `/trickster:setup`. Claude reads the repository and shows you one summary to confirm or change:
   - the project, the branches, the test lanes (command and files), a UI, Codex;
   - your one-paragraph brief;
   - when the repository has its own git hooks, whether to run them after trickster's.
   Nothing is written before your OK. Then Claude runs one `trickster` command per step:
   - `trickster setup --answers <file>`: writes `trickster.config.json`, adds `.trickster/` to `.gitignore` once,
     pins the plugin in `.claude/settings.json` and records the clone letter.
   - `trickster update`: saves the SHA-verified pinned copy the hooks run.
   - `trickster doctor --git-hooks` (`--chain` keeps your own hooks): the git safety hooks.
   - `trickster approve <lane>` per lane: Claude Code asks you to Allow each one. That prompt is your approval of the
     lane's exact command in this clone. Claude can never approve its own lane commands.
   - `trickster doctor --setup`: the setup check.
   No lane runs at setup; the first `trickster check` runs them and names each lane as it starts.

The plugin's `bin/` supplies `trickster` to Claude's shell, including on Windows. In your own PowerShell, `npx` may be
blocked ("running scripts is disabled"): use `npx.cmd`.

Setup creates or merges `.claude/settings.json`, keeping every other key and permission:

```json
{
  "extraKnownMarketplaces": {
    "trickster": {
      "source": { "source": "github", "repo": "<owner>/trickster", "ref": "stable",
                  "sparsePaths": [".claude-plugin", "agents", "bin", "hooks", "rules", "scripts", "skills"] }
    }
  },
  "enabledPlugins": { "trickster@trickster": true },
  "permissions": {
    "ask": ["Bash(trickster approve:*)", "Bash(trickster.cmd approve:*)", "PowerShell(trickster approve:*)", "PowerShell(trickster.cmd approve:*)",
            "Bash(node *trickster* approve*)", "PowerShell(node *trickster* approve*)"],
    "deny": ["Edit(**/trickster/approvals.json)", "Bash(*approvals.json*)", "PowerShell(*approvals.json*)"]
  }
}
```

The `ask` rule makes Claude Code ask you before every `trickster approve`, also in auto mode or with an allowlist; the
`deny` rules keep Claude from writing the approvals file itself (a script it writes is not covered). An
invalid `.claude/settings.json` is named before anything is written; fix it and run the command again.

Commit `trickster.config.json`, `.gitignore` and `.claude/settings.json` in one PR. Merge that first PR on GitHub:
`trickster merge` reads the base's config, which this PR adds. These declarations apply only after each teammate
trusts the project folder; they do not install the plugin. Each teammate runs this once in their own terminal:

```sh
claude plugin install trickster@trickster --scope project
```

Run `/trickster:setup` again on a configured repository: it proposes the current config, and your stories and state
stay.

## Another clone

Every clone is set up the same way. Clone the repository, trust the folder, install the plugin as above, then type
`/trickster:setup`. It finds the committed config, saves the pinned copy, installs the git hooks, and asks you to Allow
each lane's approval in this clone. There are no extra steps. A second clone of your own work is optional: run
`trickster story clone b` there so its story ids differ. `trickster doctor --setup` names anything still missing, with
its fix.

## The daily loop

The walkthrough lives in skill `where` (type `/where` in a session; `/skills` lists the commands you type). In short: a
story, a spec, failing tests first, the build, a review, the local check, a green commit status, the merge.

## Updating

Update the plugin first: `/plugin marketplace update trickster` and `/plugin update trickster@trickster` (or add the
marketplace pinned to the new tag, `#v<new>`), then `/reload-plugins`. Then type `/trickster:update`. Claude confirms
the move and runs `trickster update` from the updated plugin:
- It checks the plugin's own files against the tag's commit. A tag that moved since your last update, or a plugin that
  differs from its tag, is refused and nothing changes. Line endings do not count.
- It backs up `.trickster/` and the config.
- It saves and verifies the new copy.
- It migrates the config and the state; a renamed key is named in a notice.
- It refreshes the git hooks.
- It warns about each of your overrides whose core file changed; your file is never edited.

A migration that fails restores the backup, so you stay on the old version. The pin moves in `trickster.config.json`
and the marketplace `ref` in `.claude/settings.json`: commit both in a PR. After it merges, the other clone runs
/trickster:update. Going back means reverting that PR and updating from the old version's plugin; it restores the
state from the backup it left. The repository owner always comes from the installed plugin, never from the config.

At each session start the plugin, the package and the pin must be one version, and the config and the state must not
be newer than the package reads: otherwise the session is told it is refused, and every commit and push is refused
until `update` runs.
