# Checks

How a change is checked from a branch to a release. The lanes are the project's own commands (`lanes` in
`trickster.config.json`); `prGate.ci` chooses the developer's machine (`local`, the default) or GitHub (`github`).

## PR checks

- `trickster check` plans the lanes from the files the branch changed (a lane runs when one of its `files` globs
  matches), runs them one attempt each under a timeout that kills the process tree, and prints each lane's result.
  `--lane <name>` runs one lane; `--all` runs every lane without the cache; `--light` is the shipping check.
- On the local route, each green lane on a clean checkout is saved in this clone's `checks.json`, even when another lane fails. Check,
  ship and the merge gate reuse the newest retained green matching that lane's full entry, files, package manifests,
  `env.pass`, Node major and platform. They print `reused green <lanes> of <sha>; running <lanes>` and record skipped
  rows with the source sha. A red lane voids every saved green with its key; an older record without keys reuses nothing.
- A version-only edit to `package.json` or `.claude-plugin/plugin.json` keeps lane keys unchanged. Other manifest
  edits, including plugin metadata, still invalidate them. A config change selects changed or new lane entries;
  unrecognized settings force every lane to run. The merge gate selects names from the head's changes and runs the
  base's commands.
- Approval precedes reuse. Saved greens are not reused with `--all`, `--lane` or a dirty tree. A lane forced by
  an uncovered file or an empty plan runs, except from a green whose full source with only the version strings
  blanked is identical. This rule applies in check, ship, the gate and whole-sha reuse.
  Local-check, screenshots and lanes without files require the same tree. Content
  is checked before and after each run; only stable green results are saved. Version files themselves never force a
  lane. A behind gate's diff reuse saves no new content key for
  manifests the lane never ran on. Changed gate content saves nothing; check retains its HEAD and tree-status refusals.
  Old evidence expires at `state.retentionDays`.
- Only a fully green check on a clean, committed HEAD certifies the sha and posts through `gh` as `prGate.status`
  (default `local checks`). The same HEAD with the same lanes prints `Reused green check of <sha>`.
- After the lanes, a check with a test file over 20 s ends with one line, `Slowest: <file> <s> s, …` (the 5 slowest
  files, paths from the project root); nothing is printed when none is over 20 s.
- On the local route, `trickster ship` runs the light check, pushes and opens the PR; its first red lane stops the rest.

- `prGate.ci` says where the merge gate's checks run: `local` (default) or `github`, which needs
  `prGate.requiredChecks` to hold `check (ubuntu-latest)` and `check (windows-latest)`. `prGate.ciWaitMinutes` (1-120,
  default 30) bounds the wait for GitHub's checks.

## The GitHub route

- `ship` runs the cheap gates (including secrets and tests-first), checks the PR body and protected branch, then
  pushes and opens the PR. It runs no lane and posts no local status.
- `merge <pr>` reads the base's config, fetches the exact head, refuses conflicts or a behind branch, and audits
  changed files with the base's baselines. It holds the merge lock while `waitChecks` polls every 15 seconds.
  Required names come from `prGate.requiredChecks`: every entry must pass and be a `trickster-ci` `pull_request`
  run linked under this repository's GitHub Actions runs. Any failed or cancelled check blocks the merge.
- A missing required run refuses after two minutes; pending required runs wait up to `ciWaitMinutes`. Pending
  non-required checks do not delay the merge. A moved head refuses; rerun merge to wait for the new head.
- After waiting, merge fetches the base and head again, checks ancestry, then reads checks again on that exact head.
  Unread, missing, unknown or non-green required checks refuse. The merge uses `--match-head-commit`.
- Changes to `.github/**` (any letter case) or `trickster.config.json`, including deletions and either side of a
  rename, use the base's local gate. An unread diff also falls back. Missing required runs are not demanded on this
  fallback; any red check or existing pending required check still refuses.
- The workflow generator and exact generated-file comparison remain the next build item. Until then an existing
  `.github/workflows/trickster-ci.yml` on the base or added by a PR refuses. Added workflows with job names like
  required checks also refuse. This repo stays on `local`; this staged route is exercised with fake GitHub only.
- On the dev channel, `publish` pushes the version commit, posts no local status and calls the same wait for that
  exact new head. The parent's green checks do not certify it. GitHub ship/merge never read or write `checks.json`
  as proof, including when a workflow/config change requires the local fallback.

## The local gate

- `trickster merge` is the only way a PR reaches the base branch. It checks the lanes and `trickster doctor --audit`
  on the PR head and refuses on a red lane, a missing tests-first commit or an audit finding.
- The audits judge a PR by the base branch's baselines (`.trickster-baselines/`, one file per area: doc sizes, near
  copies, test quality, code smells): a count raised over the base's number is a finding in its file, so a PR cannot
  raise a ratchet. `doctor --audit --update-baseline` lowers a number and records a new one, never raises one.
- Code smells counted per file under `runtime.scanRoots`: `silent-catch`, `import-cycle`, `window-child` and
  `duplicate-key`. Docs hygiene has no baseline: `dead-path`, `agent-prompt` and `no-header` are findings at once.

## The release run

- Before a release, `trickster check --all` runs every lane with no cached result (`releaseRunsAll`, default true).
- The release is tagged `v<version>` on the base branch after the merge; projects pin the tag and change version only
  through `trickster update`.
- A project's own release tooling, and any nightly or hosted run, is the project's extension; trickster keeps no
  nightly run.
