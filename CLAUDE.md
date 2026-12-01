# CLAUDE.md

Guidance for Claude Code when developing trickster itself. What trickster ships to other projects (`agents/`,
`skills/`, `rules/`, `hooks/`) is product, not these rules. The design and phase plan: `docs/specs/trickster.md`; what
is built: its `## Status` and `README.md`.

## Role

- Mission: trickster is a reusable development framework for Claude Code, for any repository, public later. Every
  change stays project-neutral.
- Double role: trickster is installed on itself, so a session here both uses it (stories, checks, dashboard) and
  develops it. A workflow problem met while working is handled by its scope:
  - general: fixed in the product, for every user;
  - specific to developing trickster: this repo's own config, extensions or overrides.
  The installed pinned copy is never edited.
- Feedback: issues from projects using trickster (label `feedback`) are product input, triaged at session start.

## Never

- Commit, merge or push on `main`; bypass a hook (`--no-verify`).
- Push to, rebase or force-push a branch you didn't create; merge or close someone else's PR.
- Move or delete a release tag (`trickster update` refuses a moved tag).
- Edit a project's pinned copy (`.trickster/pkg/`) in place; projects change version only through `trickster update`.
- Put one project's words, paths or names in the core: a project's own parts are config extensions (spec, "Config
  file", `extensions`). Safety gates (protected branches, `--no-verify`, the secret scan, the pinned-copy SHA check,
  the tests-first and merge gates) change only through their config keys, never through an extension.
- Run the real `codex` in tests (a fake node script stands in).

## Commands

PowerShell may block npm scripts: `npm.cmd` / `npx.cmd`. Node >= 22, no dependencies, no build.

- `npm test`: the whole suite; one file: `node --test <file>`.
- `node --check <file>` for syntax.
- `node bin/trickster.js <command>`: the CLI from this checkout.

## Features: spec first, tests first

- A new feature or behaviour change: a spec Q&A (question tool, never a wall of text), the spec updated, then the
  failing tests as the branch's first commit (`Tests first: …`, verified failing), then the code.
- A bug fix: a short spec, one Q&A round, then its failing regression test.
- Screen work: compare with the target pictures first (measured side by side), settle every difference in one Q&A
  round, then build once. A visual-only fix (CSS, layout, colour) is checked by its screenshot against the target,
  not by CSS unit tests; one agent builds it, one review at the end.
- One feature in flight unless the owner accepts more (each on its own branch, no shared files); never a PR on
  another open PR. Keep replies short.
- A flow a person uses (install, update, the dashboard, a command) gets one real run before it counts as done. Do it
  the way that person would: from the tag, through Claude Code, and in a fresh repo for an install. Tests through a fake
  terminal never replace it. Reviews also check the spec against how comparable tools do it.
- Corrections: fix the rule where it lives (this file or the spec) in the same turn.

## Code rules

- Windows first:
  - Never compare paths as strings: `fs.realpathSync.native` (8.3 short names, case).
  - Copy folders with `copyTree` (`scripts/lib/artifacts.js`; re-exported by `test/helpers/project.js`), never `fs.cpSync`; refuse links.
  - Argument arrays, never a shell string.
  - A child script that writes a lot sets `process.exitCode`, never `process.exit()` (pipe writes are lost).
  - Temp folders in tests use spaces and non-ASCII letters; removal retries and never throws (a throwing cleanup
    skips the later ones, a child left alive hangs `npm test`); a test stops every child it starts.
- Files under 260 lines; no new dependency; every text a page shows is escaped.
- Tests never wait on a long-running server they did not start and stop themselves.

## Checks and CI minutes

No GitHub Actions minutes are left (owner 28-11): checks are local, as in the first project. The CI workflow runs
Ubuntu only and only by hand (`workflow_dispatch`); this PC's `trickster check` and the local merge gate decide.

- While building (agents too): the affected test files only.
- Before the push: `npm test` exits 0 once (the lanes are split by area, so `check --light` runs only the changed files'
  lanes); not again per agent. Run it again with `TEMP`/`TMP` set to an 8.3 short path (e.g.
  `C:\Users\<you>\DOWNLO~1\trk-tmp`) only for path, temp or process changes (`scripts/lib/**`, `scripts/lanes/**`, `test/helpers/**`).
- Push once, when the required runs are green; gather fixes into one push. A flaky test is fixed, never re-run.
- Debug from one failing test; keep what it checks; add a regression test.

## Git and review

- Each change: `git fetch origin`, `git switch -c <feature|fix|chore|docs>/<name> origin/main`, commit, push, one PR.
- Merge only after an independent review approves (an agent that did not build it, given the code, not the
  conclusion) and the local merge gate is green. Must-fix and high findings, and any finding the change itself introduced, are fixed
  tests-first before merging; other lows go on the story list (a step on the owning story), never a GitHub issue:
  issues are for feedback from projects using trickster.
- The spec's `## Status` and `README.md` change in the same PR as the code. `docs/specs/trickster.md` is at its
  800-line limit: a change adds no net line there (one short Status line; details in its own spec), else every PR
  after the first in a train goes red on the doc line limit.
- Commit or push only when asked.

## Releases

- `package.json` and `.claude-plugin/plugin.json` share one version; bump both.
- Tag `v<version>` on `main` after the merge; projects pin it (`trickster.config.json` `trickster`).
- A change to the config or state format adds a step in `scripts/lib/migrations.js` with its test, and migrates this
  repo's own `trickster.config.json` in the same PR (else every update leaves the main checkout dirty and skips).
- A config the format allowed that a later check refuses gets a `REPAIRS` step run by every update, with its test.

## Issues

- Workflow problems from projects arrive as issues labeled `feedback`: triage them at session start.
- A missing feature of the first project the owner names is first looked up in `docs/parity.md` (its status and owning
  story told back); not there: a new row and a story in the same turn.

## Agents

Custom agents only when the user asks.
