# Setup reference

## What `setup --detect` prints

- `answers`: project (name, owner, brief, clone letter), branches (base, live), lanes (name, command, files),
  extras (ui: `false` for no UI, else command, url, files, tokens, reference; codex, need; ci, profile and goals
  only when saved).
- `found`: languages, whether Codex is on PATH, the personal tools not installed, each check profile in words
  (`profiles`) and the `sweep`: recent commit subjects, TODO files, project MCP servers, plugins and skills (names
  only).
- `hooks`: the project's own git hooks (`path`, `names`), or `path: null`.
- `repo`: `{ status, base }`, the one repository check (also in `trickster doctor --setup`): no-git, no-commit, no-origin, unsupported-origin, unreadable-origin, empty-origin, other-branches, has-base.
- `configured`: true when `trickster.config.json` exists. `teammate`: configured, and this clone never ran setup.
- `allow`: trickster's own allow rules not yet in `.claude/settings.json` (its CLI, `npm test`, the git flow,
  read-only helpers; never an arbitrary-code pattern).

## What `setup --answers` writes

- `trickster.config.json`
- the `.trickster/` line in `.gitignore`
- the plugin pin, the `ask` rules for `trickster approve` and `trickster setup` and, with `extras.allow`, the allow rules in
  `.claude/settings.json` (on a dev version, a config with no `channel` gets `"channel": "dev"`; a `channel: "dev"` project
  keeps `"trickster": "dev"` and gets no marketplace ref: its version is the clone's `.trickster/pkg/current.json`)
- the `## Workflow` block in `CLAUDE.md` (added once, never changed after)
- missing team and owner playbooks, from the templates' title and headings; existing files are never changed
- the clone letter
- with `repo: { init, commit, create }` in the answers: `git init -b <base>`, the first commit `Set up trickster` of these files, `gh repo create` (never a push). The base is pushed only by the owner's `trickster first-push`.

## Fresh repository (#697)

Each step says one line; a failed step names its command and stops; a rerun continues. A `create` of anything but `"private"` or `"public"` is a no.
- `no-git` (asked with step 1's summary): "Start git here (`git init -b <repo.base>`)? The base is git's default branch name, you may type another"; set `branches.base` to it.
- Then the first commit of setup's own files (`trickster.config.json`, `.gitignore`, `.claude/settings.json`, `CLAUDE.md`, both playbooks; hooks run, a secret hit stops it), and, with no `origin`, the GitHub repository. Not logged in or the name taken: the commands are printed and setup goes on.
- `empty-origin` (no branch; tags do not count): the owner runs `trickster first-push`. Claude Code asks them to allow it; it creates the base only and never replaces one. The clone stays on the base and the first story branches off it.
- `has-base`: one setup branch and one PR, merged on GitHub (`trickster merge` needs a config on the base).
- `other-branches`: name them; offer `branches.base` set to one of them, or the base created on GitHub. `unreadable-origin`: print `git ls-remote --heads origin` to retry. `unsupported-origin`: trickster supports GitHub only; go on with the rest.

## No lane
Nothing merges without a lane. Ask for the test, build or lint command and write the answer as the first lane. Only documents? Offer
`git -c core.whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab diff --check 4b825dc642cb6eb9a060e54bf8d69288fbee4904 HEAD`
(only git needed: it finds merge conflict markers left in a file; a heading underlined with exactly seven `=` is flagged too).

## How trickster works for you

Questions, options and values come from `trickster settings --ready [<set>] --json`; keep no copy. Each question keeps the option order; add
"(Recommended)" to the `recommended` one, "(now)" to the `now` one.

1. **The set** (question tool, one choice): "How should trickster work for you? Only this copy of the project changes. You can change it at any
   time." Options: each of `sets`, its `line` under it;
   offer `balanced` as "Balanced (Recommended)".
2. **"Want to adjust something?"** (multi-select, none is fine): the `topics` labels. Then one round for each ticked topic, from
   `trickster settings --ready <set> --json`. After the pace round, one text, no question: `Only you can type these, at any time: "auto merge on"
   (approved work merges by itself), "night run until 08:00".`
3. **Show.** `trickster settings --ready [<set>] [<id>=<option> …]` writes nothing: show its lines.
4. **Write.** Run the same words with `trickster set --ready …`: Claude Code's permission prompt is the yes, one for all answers. Declined:
   nothing is written; say so and go on. Report its lines. `in effect`: a script enforces it. `saved; Claude follows it`: a rule you follow,
   never call it in effect. No git yet: say in one line that this was skipped, and that `/trickster:setup how` does it later.

**Later** ("/trickster:setup how", or plain words like "make trickster faster", "shorter messages"): go straight to the topic, else the first
question. A single wish is one answer (no set), then steps 3 and 4, not a round.
