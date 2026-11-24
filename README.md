# trickster

A development workflow for [Claude Code](https://claude.com/claude-code) that works on any repository. Each change
moves through the same steps: a story, a spec, failing tests first, the build, a review, a local check, a GitHub
commit status, and a merge gate. Agents do the work, and a local dashboard shows where each story stands. You
configure it for your project instead of copying it in.

It comes in two parts. A Claude Code plugin brings the agents, skills, rules and hooks. An npm package brings the
`trickster` CLI. Your project keeps only its `trickster.config.json` and a gitignored `.trickster/` state folder.

**Status:** phase 6 of 9 (dashboard; phase 5's lanes are on their own branches). The plugin manifest and the CLI exist. The hooks run from a
SHA-verified copy of the pinned version, and refuse commits and pushes when that copy is missing or changed.
`trickster.config.json` is checked against its schema (`trickster doctor` names a bad key), state files are written
atomically, and `trickster doctor --git-hooks` installs git hooks that refuse commits, merges and pushes on the
protected branches, after your typed OK (usable from phase 8, when `trickster update` saves the verified copy).
Phase 3: `trickster story` keeps the clone's stories in `.trickster/` (stages, steps, tasks, sub-stories, waits), a
facts log moves them, `trickster story watch` reads the merged PRs on GitHub (two clones stay in step), and
`trickster doctor --restore` rebuilds the list from the facts and the PRs. Phase 4: job cards (`trickster story card`,
refused for a feature or fix story until its failing tests are recorded), the orchestrator's check and batch, the
hooks that track running agents and check PR bodies, `trickster doctor --audit`, and overrides of core agents,
skills and rules (`trickster rule`). Phase 6: `trickster dashboard [--port N] [--restart]`, a local dashboard on
127.0.0.1 (Board, story panel, to-do list, Today, Checks, Runs, Running now, and your project's extension pages);
it prints its address and a start token every button needs. Every other command says which phase builds it. Windows first. Private for
now: no licence and no npm release.

- Spec and phase plan: [docs/specs/trickster.md](docs/specs/trickster.md)
- Tests: `npm test` (Node 22 or later, no dependencies)
