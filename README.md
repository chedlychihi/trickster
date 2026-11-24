# trickster

A development workflow for [Claude Code](https://claude.com/claude-code) that works on any repository. Each change
moves through the same steps: a story, a spec, failing tests first, the build, a review, a local check, a GitHub
commit status, and a merge gate. Agents do the work, and a local dashboard shows where each story stands. You
configure it for your project instead of copying it in.

It comes in two parts. A Claude Code plugin brings the agents, skills, rules and hooks. An npm package brings the
`trickster` CLI. Your project keeps only its `trickster.config.json` and a gitignored `.trickster/` state folder.

**Status:** phases 1-4 (up to agents, skills, rules) and phase 5a (lane engine). The plugin manifest and the CLI exist. The hooks run from a
SHA-verified copy of the pinned version, and refuse commits and pushes when that copy is missing or changed.
`trickster.config.json` is checked against its schema (`trickster doctor` names a bad key), state files are written
atomically, and `trickster doctor --git-hooks` installs git hooks that refuse commits, merges and pushes on the
protected branches, after your typed OK (usable from phase 8, when `trickster update` saves the verified copy).
Phase 3: `trickster story` keeps the clone's stories in `.trickster/` (stages, steps, tasks, sub-stories, waits), a
facts log moves them, `trickster story watch` reads the merged PRs on GitHub (two clones stay in step), and
`trickster doctor --restore` rebuilds the list from the facts and the PRs. Phase 4: job cards (`trickster story card`,
refused for a feature or fix story until its failing tests are recorded), the orchestrator's check and batch, the
hooks that track running agents and check PR bodies, `trickster doctor --audit`, and overrides of core agents,
skills and rules (`trickster rule`). Phase 5a adds `trickster check [--all] [--lane <name>]`:
changed files select lanes (uncovered files use `fallbackLane`), green results can be cached, and `--all` runs every
lane. Each command needs a typed approval in this clone's terminal before its first run or after its text or the
config's `env.pass` changes. Approvals cover the command text and the passed names; changes to what it invokes do not
prompt again. Approvals and the cache live in `<git common dir>/trickster/`, where no branch can commit them. Runs use a scrubbed environment,
one optional retry and a timeout that kills the process tree; results and timings live in the main checkout's state.
Ship, gates and the other checks remain in phase 5b. Every other command says which phase builds it. Windows first. Private for
now: no licence and no npm release.

- Spec and phase plan: [docs/specs/trickster.md](docs/specs/trickster.md)
- Tests: `npm test` (Node 22 or later, no dependencies)
