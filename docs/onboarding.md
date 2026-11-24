# Onboarding: trickster on your repository

For a developer (or the second person of a two-person team) starting with trickster. Windows first; Node 22 or later,
git, and the GitHub CLI (`gh auth login`, which also gives `npx` its git login: `gh auth setup-git`).

## Install

1. In Claude Code: `/plugin install trickster` (the agents, skills, rules and hooks), at the marketplace tag of the
   version your project pins.
2. In your own terminal, at the project's root: `npx github:<owner>/trickster#v<version> init`.

`init` reads the project first (languages, test scripts, branches, a UI, Codex, the personal tools on this PC), then
asks four rounds: the project, the branches, the test lanes, UI / Codex / skills. Every answer is saved as you go (in
`<git common dir>/trickster/`): Ctrl-C leaves no config, and the next run resumes. The summary shows every command;
each one runs only after you type `yes` for it in this clone, and a failing one is named and asked again. Then it adds
`.trickster/` to `.gitignore` once, writes `trickster.config.json` (commit it in a PR), saves the pinned copy the hooks
run, and sets `core.hooksPath` only after your typed OK. It never runs without an interactive terminal. It ends with
the suggested personal tools (never required), a story for a skill you said is missing, the Playwright browser command
for a UI project (`npx playwright install chromium`: you run it), the setup check and the walkthrough.

Run `init` again on a configured repository: it asks first, and your stories and state stay.

## The second clone

Clone the repository, install the plugin, run `npx github:<owner>/trickster#v<pin> update` (it saves the pinned copy),
`trickster story clone b` (your letter), and `trickster doctor --git-hooks` (the git safety hooks, after your OK). Each
command from the config asks once in your terminal before it first runs here. `trickster doctor --setup` names
anything still missing, with its fix.

## The daily loop

The walkthrough lives in skill `where` (type `/where` in a session; `/skills` lists the commands you type). In short: a
story, a spec, failing tests first, the build, a review, the local check, a green commit status, the merge.

## Updating

Run the new version's update in your own terminal: `npx github:<owner>/trickster#v<new> update`. It checks the tag (a
tag that moved since your last update is refused, naming both commits), backs up `.trickster/` and the config, saves
and verifies the new copy, migrates the config and the state (a renamed key is named in a notice), refreshes the git
hooks, and warns about each of your overrides whose core file changed (your file is never edited). A migration that
fails restores the backup: you stay on the old version. The pin moved in `trickster.config.json`: commit it in a PR;
after it merges, the other clone runs the same update. Going back is reverting that PR and running the old version's
update: it restores the state from the backup it left. The repository owner always comes from the installed plugin,
never from the config.

At each session start the plugin, the package and the pin must be one version, and the config and the state must not
be newer than the package reads: otherwise the session is told it is refused, and every commit and push is refused
until `update` runs.
