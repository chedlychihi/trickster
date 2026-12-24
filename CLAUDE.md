# CLAUDE.md

Guidance for Claude Code when developing trickster itself. What trickster ships to other projects (`agents/`,
`skills/`, `rules/`, `hooks/`) is product, not these rules. The design and phase plan: `docs/specs/trickster.md`; what
is built: its `## Status`, `CHANGELOG.md` and `docs/changes/`.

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

PowerShell may block npm scripts: `npm.cmd` / `npx.cmd`. Node >= 22.5, no dependencies, no build.

- `npm test`: the whole suite; one file: `trickster tests run <file>`.
- `node --check <file>` for syntax.
- `node bin/trickster.js <command>`: the CLI from this checkout.

## Features: spec first, tests first

- A new feature or behaviour change: a spec Q&A (question tool, never a wall of text), the spec updated, then the
  failing tests as the branch's first `Tests first: …` commit (verified failing; a spec commit may precede it), before any code.
- A bug fix: a short spec, one Q&A round, then its failing regression test.
- How we work (screens, real runs, reviews, issues, agents): the team playbook `docs/rules/team-playbook.md`; the
  owner's own workflow: `docs/rules/owner-playbook.md`.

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

GitHub CI (`trickster-ci`) runs `trickster check` on Ubuntu on every PR; a merge waits for the Ubuntu run (`prGate.requiredChecks`).
Windows runs only on pushes to main, nightly and by hand (#865): its result is shown (dashboard, status, merge output),
never waited for and never enforced (`docs/checks.md`).

- While building (agents too): the affected test files, with `trickster tests run <file>` (never past `maxMemory`); the final check (`builderCheck`) runs where the `end check:` line says (not set: this PC; `--here`: this PC once). Light, normal and turbo default to `new` (branch-added or changed tests); night to `related`. `none` needs only the branch head commit. Unless the base's `prGate.ci` is `github`, `new` and `none` act as `touched`. `touched` runs `trickster check --no-post --story <id>` over selected lanes; `all` adds `--all`.
- Before the push: with `prGate.ci: github` CI is the gate and no full local run is needed; otherwise `npm test` exits 0
  once. Until `runtime.shortTemp` is on, path, temp or process changes also run it with `TEMP`/`TMP` at an 8.3 short path.
- Push once, when the required runs are green. A flaky test is fixed, never re-run.
- Debug from one failing test; keep what it checks; add a regression test.

## Git and review

- Each change: `git fetch origin`, `git switch -c <feature|fix|chore|docs>/<name> origin/main`, commit, push, one PR.
- Merge only after an independent review approves (an agent that did not build it, given the code, not the
  conclusion) and the required run (`check (ubuntu-latest)`) is green.
- Commit or push only when asked.

## Releases

- `package.json` and `.claude-plugin/plugin.json` share one version; bump both.
- Release (owner's yes): a release commit with parents [old `stable`, base head] and the version; the GitHub run green on both systems on it; `stable` (never force-pushed or deleted) and tag `v<version>` pushed by commit id in one `git push --atomic`, never `--tags`; then one merge on `main` (`docs/specs/simple-install.md`).
- A change to the config or state format adds a step in `scripts/lib/migrations.js` with its test, and migrates this
  repo's `trickster.config.json` in the same PR (else updates leave main dirty). This repository's config may be one format behind the package; the next pull request brings it up, after `/trickster:update` ran.
- A config the format allowed that a later check refuses gets a `REPAIRS` step run by every update, with its test.
