# Onboarding: a teammate, a second clone, your own git hooks

Install, first story, update and removal are in the [README](../README.md#get-started). This page holds only what it
leaves out.

## A teammate on a repository that is already set up

1. Clone the repository, start Claude Code in it and trust the folder.
2. In your own terminal, in the project's folder:

   ```sh
   claude plugin install trickster@trickster --scope project
   ```

   The committed `.claude/settings.json` names the marketplace; it does not install the plugin.
3. Type `/trickster:setup`. It finds the committed config, saves the pinned copy, installs the git hooks and asks you
   to Allow each lane in this clone.
4. Ask Claude to run `trickster doctor --setup`: it names anything still missing, with its fix.

## A second clone of your own work

Optional. Set it up like a teammate's, then run `trickster story clone b` there so its story ids differ.

## A project with its own workflow

Own agents, hooks, plan files or broken tests: type `trickster audit` in Claude Code. It shows what is there and
changes nothing; then `/trickster:setup` proposes a home for each part in one table. After your yes Claude makes the
change on a branch, `trickster audit --check` proves it, and you merge the pull request on GitHub. The way back is
printed with the proof.

In a project that is already set up, `trickster audit` asks which topic, with its cost: dead weight (code files nothing
uses, and exported parts too), tests, screens (one you name, its problems worst first) or documentation (your working
rules, `skills/setup/audit.md`). Each gives one table; only the rows you
tick change, one pull request per topic. A row you decline stays declined (`skills/audit/SKILL.md`).

For the tests, type "test audit": a table of which tests to keep, merge, trim or drop and what has no test; nothing
changes without your yes (`skills/test-audit/SKILL.md`).

## Your own git hooks

| Case | What happens |
|---|---|
| The repository has its own git hooks at setup | Setup asks whether to run them after trickster's |
| You want to add the safety hooks by hand | `node .trickster/pkg/v<version>/bin/trickster.js doctor --git-hooks --chain` in your own terminal keeps yours |
| You remove trickster | [README, "Stop or remove"](../README.md#stop-or-remove) sets your hooks folder back |
