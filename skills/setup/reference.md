# Setup reference

## What `setup --detect` prints

- `answers`: project (name, owner, brief, clone letter), branches (base, live), lanes (name, command, files),
  extras (ui: `false` for no UI, else command, url, files, tokens, reference; codex, need; ci, profile and goals
  only when saved; linkDirs: the saved `devEnv.linkDirs`, then the ignored tool folders the gate's worktree needs).
- `found`: languages, whether Codex is on PATH, the personal tools not installed, each check profile in words
  (`profiles`) and the `sweep`: recent commit subjects, TODO files, project MCP servers, plugins and skills (names
  only).
- `hooks`: the project's own git hooks (`path`, `names`), or `path: null`.
- `configured`: true when `trickster.config.json` exists. `teammate`: configured, and this clone never ran setup.
- `allow`: trickster's own allow rules not yet in `.claude/settings.json` (its CLI, `npm test`, the git flow,
  read-only helpers; never an arbitrary-code pattern).

## What `setup --answers` writes

- `trickster.config.json` (`extras.linkDirs` becomes `devEnv.linkDirs`)
- the `.trickster/` line in `.gitignore`
- the plugin pin, the `ask` rules for `trickster approve` and `trickster setup` and, with `extras.allow`, the allow rules in
  `.claude/settings.json` (on a dev version, a config with no `channel` gets `"channel": "dev"`; a `channel: "dev"` project
  keeps `"trickster": "dev"` and gets no marketplace ref: its version is the clone's `.trickster/pkg/current.json`)
- the `## Workflow` block in `CLAUDE.md` (added once, never changed after)
- missing team and owner playbooks, from the templates' title and headings; existing files are never changed
- the clone letter
