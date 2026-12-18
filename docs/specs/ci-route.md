<!-- template: spec -->
# Feature spec: checks run local or on GitHub (story #441)

> Updated by #846 (`docs/specs/update-no-chore-pr.md`): the workflow is one fixed text for every version (no pin commit in it): it reads `channel` and `minVersion` from the config, picks the tag with `git ls-remote --tags` and checks its commit. The old pinned file stays accepted until `update` rewrites it.

Owner 02-12: tests should not have to run on the owner's PC. The trickster repo went public the same day, so GitHub
Actions minutes are free. Both routes stay: each project picks where its merge gate's checks run. Q&A 02-12 (all
recommended); spec review round 1 (10 findings) and the security spec pass (18) settled with their recommended fixes.

## Spec values

0. **One workflow, two runners** (owner 02-12): the route changes only where the checks run, never which checks run
   or how. Every local optimisation applies on `github` too: the lane plan from the changed files, green-lane reuse
   for the same tree, command and files (#399; on CI read only from a base run's artifact, #445 value 10), the
   version-only commit reusing its parent's lanes, the test-only lane skip, and the train skipping green lanes. A value below that
   would make CI run more or differently than `check --light` is a bug in this spec.
1. Config `prGate.ci`: `"local"` (default, today's behaviour) or `"github"`. `prGate.ciWaitMinutes`: an integer
   1-120, default 30. Optional keys with defaults (`DEFAULTS.prGate` and the schema, in `scripts/lib/config-ci.js`):
   no format step, no FORMAT bump; absent keys read as `local` / 30. `ci: "github"` needs `requiredChecks` to hold
   one of the two generated names; the config check refuses otherwise. The one listed is the required run, the other never
   blocks (`required-ci-run.md`, A1; owner 05-12): not waited for, and red, cancelled or timed out it does not refuse.
2. **local**: unchanged. `ship` runs the local check and posts the `prGate.status` status; `merge` runs `localGate`;
   the check reading stays immediate (no wait). Neither generated name is listed, so neither blocks; a red check of another workflow refuses (`required-ci-run.md`, A6).
3. **github, ship**: no test lane runs. Ship calls `cheapGates` (the secret scan, the tests-first check; the secret
   scan stays before the push), the PR body check, the protected-branch check and the new-doc-problems audit of the
   changed files (#748), then pushes and opens the PR. It
   posts no `prGate.status` status. (The dashboard already shows the PR's checks first: no change there.)
4. **github, merge**: the base's config decides the route, never the PR's branch.
   - `ready()` skips the `prGate.status` test; every other check of today stays. Green means: a required name is
     green only when EVERY entry of that name is bucket `pass`, from the workflow `trickster-ci`, `event`
     `pull_request`, with a `link` under `https://github.com/<repo>/actions/runs/`. Anything else of that name (a
     commit status, another workflow, a second red entry) is refused, named. `fail` is red; `cancel` reads "cancelled:
     run it again"; `skipping` on a required check is refused.
   - Fallback to `localGate` (as on the local route; CI runs the PR's own workflow and config, so it cannot certify a
     change to them): the PR's diff, `--no-renames -z` against the merge-base (both paths of a rename or delete count),
     touches `.github/**` (case-insensitive) or `trickster.config.json`; or the diff cannot be computed (shallow,
     missing ref): never CI then. A fallback PR is
     certified by `localGate` alone (which reuses this clone's saved greens as on the local route, #737): its required checks are not demanded; a
     red check of any kind still blocks; a generated run outside the base's list does not (`required-ci-run.md`, A4). package.json scripts, test
     helpers and lane scripts are not in the list: the local gate already ran the base's lane commands on the head's tree.
   - The base's workflow is checked: `.github/workflows/trickster-ci.yml` on the base must equal the file the
     pinned copy generates for the base's config
     ("the CI workflow differs from the generated one: run trickster setup/update").
     A PR that changes that file to anything but the generated text, or adds a workflow with a job named like a
     required check, is refused. Other workflows stay free.
   - Up to date: `merge <pr>` refuses a behind PR ("behind <base>: merge it in, CI runs again"). After the wait and
     immediately before `gh pr merge`, origin/<base> and the PR head are fetched and not-behind is checked again (an
     unknown ancestry counts as behind): "base moved during the wait: merge it in, CI runs again". Doctor and setup hint
     GitHub's "require branches to be up to date" rule as the second lock.
   - Pin move (owner 04-12): the base file may be the generated text for any pin this clone saved
     (`<state>/pkg/v*.json`, old or new). A PR that changes the file must give exactly the text for the clone's current
     pin and is a fallback PR (local gate). Also: no saved pin refuses at setup; setup on an identical file is a no-op;
     a PR deleting the file is refused; update leaves an absent or hand-edited file and names it.
   - `merge` still runs `auditChanged` with the base's baselines on the PR's head (the ratchets stay; no test runs).
   - Then the one wait (value 6) on the PR's head sha; all required checks green and no red check of any kind (required
     or not) on the final fresh read of value 6 (the one just before `gh pr merge`) → merge, pinned by `--match-head-commit` as today.
   - Names, descriptions and links from GitHub are printed through the HIDING strip (`approval.js`) and escaped on the
     dashboard; a link is shown or made an `href` only when it starts with `https://github.com/`.
5. **github, dev channel**: a version commit that carries the PR head's green (only the version number changed, or main merged in first,
   `one-check-per-merge.md` values 1 to 3) is pushed after the one wait on the PR's own head, with no second wait; any other version commit
   is pushed and the one wait runs on that exact sha. Skips `Status.post`. The merge stays pinned to it; the wait takes an injectable clock.
6. **The one wait** (`waitChecks`, `scripts/ship/pr-checks.js`; github route only; used by merge, the train and
   dev-release's `settled`, whose own 30 min goes): a CONFLICTING PR is refused first. Then it polls `gh pr checks`
   (`--json name,bucket,link,workflow,event`; `readChecks` returns them) every 15 s until every REQUIRED check on the head
   is done (value 13), at most `ciWaitMinutes`. Each poll re-reads `headRefOid`; a different sha stops it: "PR
   head moved during the wait; run merge again". Any red → refused, naming the check and its link. A required check
   still missing after 2 min → refused "no CI run started for <name>". Time out → refused "CI still running after <n>
   min". `waitChecks` takes an injectable clock and sleep (tests never wait). `merge <pr>` holds the merge lock while it
   waits. The local route never calls it. After the wait, one more read on the same head sha decides, taken after the
   base/head re-check (value 4) and immediately before `gh pr merge --match-head-commit`: every entry of each required
   name `pass`, no `fail`/`cancel` entry of any name; a read that errors refuses.
7. **The train on github**: since #702 one train branch, one train PR and one CI run per group (`github-merge-train.md`); the text below
   is the earlier per-PR design, no longer built. Per PR in order (no merged tip, no `localGate` on a tip; the merge-tree step is local-only).
   Each PR: up to date, then the one wait; the merge lock is released between PRs. Up to date: a same-repo, unprotected
   branch gets the base merged in and a fast-forward push (never force); a fork, protected or risky-route PR (its
   security verdict is for its head) is left out "behind <base>". A fallback PR (workflow/config change) is left out of
   the train and merges alone through `merge <pr>`. A pending PR moves to the end of the queue once, then is left out
   with the time-out line.
8. **The workflow** (`trickster setup` with `prGate.ci: "github"`): `.github/workflows/trickster-ci.yml`, `name:
   trickster-ci`, one job `check` with matrix `os: [ubuntu-latest, windows-latest]`, so the check names are
   `check (ubuntu-latest)` and `check (windows-latest)`. On `pull_request` (never `pull_request_target`) and
   `workflow_dispatch`; `permissions: contents: read` only (never `statuses: write`, `checks: write` or a PAT); no
   `secrets.` reference; `timeout-minutes` from `prGate.ciJobMinutes` (default 30, #751); concurrency group `trickster-ci-${{ github.ref }}` with
   cancel-in-progress; actions pinned by commit SHA; Node 22.
   - Two sibling folders: `pin/` (checked out first: the trickster repository at the pin's 40-char commit SHA as `ref`,
     written by setup and rewritten by `trickster update`, so a pin change is a visible workflow diff; the dev channel
     uses the SHA of the dev version update saved) and `project/` (the PR, `fetch-depth: 0`). Both
     `persist-credentials: false`. The job asserts `git rev-parse HEAD` in `pin/` equals the SHA, after the project
     checkout. The `ref` is never derived from the PR's config at run time and never interpolated with `${{ }}` into
     a `run:` line. A pin whose source is not publicly readable is refused at setup.
   - The check per PR (owner 02-12): `node ../pin/bin/trickster.js check --no-post` with `working-directory:
     project`, `fetch-depth: 0`: only the lanes the PR's changed files select against the merge-base, as
     `check --light` locally. An empty plan runs every lane (never zero lanes; the job fails if none ran); a change to
     `test/helpers/**` or `scripts/lib/**` selects every lane as the lane globs already say. Never a bare
     `npx trickster`.
   - The full run (owner 02-12): PRs merge into `main`, each merge gets a dev tag, a release is a tag on `main`. So
     `check --all --no-post` (every lane, no cache) runs nightly on `main` (`schedule`) and must be green on the
     commit a release tag names: `trickster` refuses to cut a release tag without it. No full run per merge.
   - Lane approval on the runner (owner 05-12, after two security rounds: environment markers are forgeable on the
     owner's PC): no runner trust, no marker is read. The generated workflow runs
     `node ../pin/bin/trickster.js approve --all` before each check step: every lane of the checked-out config is
     approved in the runner's own fresh clone (value 4 sends any config change to `localGate`, so the config CI runs
     is the base's). `approve --all` is `approve <lane>` for each lane, under the same guards (the owner's Allow
     prompt, an agent never approves, the Away hold); one refused command saves none. `check --no-post` then runs the
     approved lanes, posts no status and saves no green. Doctor hints the fork-PR approval setting ("all outside
     collaborators").
   - Setup adds the two names to `requiredChecks` (a union, never a replace). An existing workflow file is never
     overwritten: setup names it and stops. Every part of `.github/workflows/` is lstat'd: a link or junction is
     refused, and a path outside the project. `ci: "local"` writes nothing.
9. This repo moves to `github` in the pin chore after this merges (the pinned copy must know the keys first);
   the legacy `test.yml` was removed later (#722), CLAUDE.md "Checks and CI minutes" changes in that PR, and
   `tools/ci.test.js` and the CLAUDE.md CI-budget test break there, not here.

10-13. #445 (part a, owner 02-12/03-12): one run per tree, per-lane reuse, one pool, merge waits only on
    required checks: `docs/specs/ci-route-reuse.md` (this file is at its size limit).

## Touches

Grep 02-12 against origin/main (not #438's branch, which edits several of these files: re-grep after it merges).

**Files and callers**
- `scripts/ship/pr-checks.js` (ship): `waitChecks` is new beside `readChecks` (callers: merge `ready`, ship, dev-release
  `settled`, `report`) and `refusal` (merge `ready`, dev-release `publish`); `readChecks` keeps `name,bucket` only: `link` is new.
- `scripts/ship/merge.js` (148 lines): `ready()` (callers: `main`, train `main`; the `prGate.status` test is lines 65-67),
  `PR_FIELDS` has no `files`: value 4's workflow/config test needs it; `localGate` call (line 110); `mergePr`.
- `scripts/ship/train.js` (221): `runGroup` gates one combined tip (`localGate` line 115, `halves` on red), holds one
  `mergeLock` for the whole run, then merges members in order: see the spec gap below.
- `scripts/ship/dev-release.js`: `settled` (30 min, line 100; one caller), `publish` (`Status.post` line 137; callers
  `devHead`, train `runGroup`), `mergeable` (the CONFLICTING refusal to reuse), `versionCommit`'s `onto` merge-up.
- `scripts/ship/ship.js`: `runCheck` (line 98), `post(ctx, sha)` (line 124), `lanes` into `appendRun`; `scripts/ship/status.js` `post`.
- `scripts/lanes/check.js` line 125 `Status.post` (a plain `trickster check` posts too: a CI run has no token for it).
- `scripts/lanes/approval.js` `refusal`/`isApproved` (callers: check.js 98, unapproved.js, approve-cli.js): lane trust.
- `scripts/lib/config.js` is 259 lines of 260: the keys (`prGate` schema line 85, `DEFAULTS` line 212) need their own
  file as `config-router.js` does. `scripts/install/setup.js` (191): the workflow write; `hooks/pinned.js` `verifyCopy` for the pin check.
- Docs: `docs/checks.md`, `skills/ship-a-branch`, `skills/ci-failure`, `rules/collaborating.md`.
**Old tests** (the default stays `local`, so most survive; the wait is the risk)
- Would break if the wait also ran on the local route (it does not, value 6): `phase5b2.test.js` "merge reports the PR's checks; a red, pending or missing
  required check is refused" and "required checks that cannot be read"; `ship-merge-fixes.test.js` "a pending PR check is never
  merged over" (3 runs that would wait 30 min). Keep the immediate refusal on `local`: none breaks.
- Helper: `test/helpers/fake-gh.js` `pr checks` has no `link` (a helper edit selects every lane: `test/helpers/**`).
- Survive (read `ready`, statuses or the "PR checks:" lines on `local`): `phase5b2.test.js` (5 more), `trial1-gaps.test.js`
  ("PR checks: none yet"), `ship-merge*.test.js`, `merge-train.test.js`, `journeys/merge-train*.test.js` +
  `train-skips-green-lanes.test.js` (statuses via `helpers/merge-train.js`), `dev-pin-merge.test.js`, `phase5b-ship/merge`,
  `ship-reship`, `faster-ship`, `phase2-config.test.js` (`prGate.status` default), `journeys/setup.test.js` (`requiredChecks` kept), `dashboard-*pr*`.
- Break at the pin chore (value 9), not here: `test/tools/ci.test.js` (the legacy test.yml pins, since replaced; CLAUDE.md CI budget).
**Lanes**: ship, lib, install, unit (lanes/), docs; `fake-gh.js` adds all 8.
**Build items**: 6, split in two parts (see Build parts). Seams: `readChecks` asks `link`, `workflow`, `event` (checked with
`gh pr checks --help` 02-12: all three are `--json` fields, so no run-URL fallback); fake-gh returns them; `PR_FIELDS`
gains `files` and `mergeable`. The new keys live in `scripts/lib/config-ci.js` (config.js is 259 of 260 lines).
**In flight**: #440 lands first (its Status says so; shares `merge.js` text, `config.js`); #438 (`merge.js`, `ship.js`, `status.js`,
`merge-gate.js`, `check.js`, `config.js`, `approval.js`): lands before this build.
**Settled gaps**: the train is per PR on github (value 7); the wait is github-only (value 6); any red check refuses on github
only (value 4); on local only value 13 changes the check reading, so the old wait tests above survive but one.

## Test plan

- Config: github with `requiredChecks` holding neither generated name refused, Windows alone, Ubuntu alone and both accepted; `local`/`github` accepted, another
  value refused; `ciWaitMinutes` 0, 121 and 1.5 refused; github with empty
  `requiredChecks` refused; absent keys read as local / 30.
- Ship on github: no lane runs (a fake lane writing a marker stays unrun), no status posted, the PR opens; a secret in
  the diff and a missing Tests-first commit are refused with the fake lane unrun.
- Merge on github (fake gh): green checks merge without `localGate` and with `auditChanged`; a rising audit finding is
  refused; a red check is refused naming it and its link; pending then green within the wait merges; pending at the
  wait (fake clock) is refused with the line; a required check missing after 2 min is refused; a CONFLICTING PR is
  refused first; a behind PR is refused; the base moving during the wait is refused (fake clock); the PR head moving
  during the wait stops it; `cancel` and `skipping` required checks are refused with their own lines.
- Spoofing: a status named like a required check, a second entry of that name red, a check of another workflow named
  alike: each refused. A hostile name and link are stripped in the line and escaped or not linked on the dashboard.
- The base's workflow differing from the generated one is refused; a PR editing it, or adding a workflow with a
  required name, is refused; other workflows pass.
- A PR touching `.github/workflows/x.yml`, and one touching `trickster.config.json`, run `localGate` on github, and so
  do a rename out of `.github/`, a diff that cannot be computed, and `.GitHub/`;
  a fallback PR needs no required checks but a red one still blocks.
- Base local + branch github runs `localGate`; base github + branch local does not.
- Train on github: per PR, no `localGate` on a tip, the lock released between PRs; a behind same-repo PR is updated by
  fast-forward and waited again; a fork, protected and risky-route PR is left out "behind"; a fallback PR is left out
  and merges alone; a pending PR goes to the end once, then is left out.
- Dev channel on github: the version commit carries the PR head's green when only the version number changed (#953); any other change waits for its own green.
- Setup: the workflow has both OSes, `pin/` and `project/` at a 40-char SHA, `check --no-post` per PR and `check --all --no-post` nightly, only
  `contents: read`, no `secrets.`, no `pull_request_target`, no bare `npx trickster`; a PR carrying a fake
  `.trickster/pkg/v<ver>` changes nothing about which checker runs; a moved tag changes nothing; a workflow path that
  is a link is refused; `requiredChecks` gains the two
  names, keeping others; an existing file is left alone; `ci: "local"` writes nothing.
- Lane approval: `GITHUB_ACTIONS`, `CI`, `RUNNER_OS`, `GITHUB_WORKSPACE` and `GITHUB_EVENT_PATH` set give nothing: an
  unapproved lane is still refused by `check --no-post`, `localGate`, `ship` and the screenshot lane; `approve --all`
  saves every lane's approval and one refused command saves none; the generated workflow approves before each check
  step; `check --no-post` posts no status and saves no green.
- A PR changing one lane's file runs that lane only; a PR changing only an uncovered file runs every lane; zero
  lanes run fails the job; the nightly run is `check --all`; a release tag on a commit without a green full run is
  refused.
- One real run: a fresh public test repo on the github route, a PR, the workflow green on both OSes, `merge` merges.
## Known limits

GitHub's runner limits apply. A private repo on the github route uses its paid minutes; trickster does not count them.
Run logs on a public repo are public: lane output must hold no real paths or secrets, and no `env.pass` name is set in
CI. GitHub's fork-PR approval default lets a first-time contributor's run wait for approval (the 2 min "no CI run
started" refusal covers it); doctor hints the stricter setting. If CI is unavailable the github route refuses; it never
falls back to the local gate.

## Build parts

- **9c-a** (first): (1) `config-ci.js` keys, schema, defaults, the `requiredChecks` rule; (2) `readChecks` fields,
  `waitChecks`, the green rule and fake-gh; (3) ship on github, `merge` on github (fallback, workflow check, re-check
  after the wait); (4) the dev channel on github; (5) value 13, then value 10 with 11, then value 12 (one green part
  at a time).
- **9c-b** (after 9c-a is merged): (1) the setup workflow (pin SHA, `pin/` + `project/`, generated-file compare, link
  refusal); (2) `approve --all` in the workflow, `--no-post`, doctor lines; (3) the train on github.

## Status

Spec review round 1 and the security spec pass (18 findings) settled with their recommended fixes; Touches mapped; split
in two parts; tests and build after #440. 03-12: the owner's values 10-13 added to 9c-a (#445); not yet spec-reviewed.
03-12: #445 part 1 fix round 1 (the four findings): unknown buckets refuse, unread checks fail closed, dev publish blocks any red, and merge reads checks again after its gates.
03-12: #644: part 9c-a items 1-2 built (tests first 5677125); owner 03-12: the workflow generator is built in 9c-a with items 3-4.
04-12: #644: items 3-4 routing built: cheap ship gates, base-selected merge, local fallback, audit, one wait and fresh
head/base/check reads; dev publish waits on its version head without a local status. Local per-lane reuse retained.
04-12: #446: 9c-b item 1 (workflow generator, exact compare) tests first: 1f7b903.
04-12: #446: 9c-b item 1 built, including Pin move regressions: setup generates the saved SHA workflow and unions
required names; update refreshes its pin; merge compares exact bytes against saved/current pins. Edited files and
linked paths are preserved/refused. Lane trust, --no-post, release/nightly certification and the train remain separate.
05-12: #656: 9c-b item 2 (tests first 4abbd7a): runner trust by environment markers failed two security rounds
(forgeable on the owner's PC); owner 05-12: removed, the workflow approves with `approve --all`.
05-12: #656: 9c-b item 2 built: workflow approval with `approve --all`, no runner trust, approved-only `check --no-post`.
05-12: #656: review round 3: value 1 and the Test plan say Windows is optional (owner 05-12); known and accepted: one Allow
prompt for `approve --all` covers every lane of the checkout's config, and a red `--no-post` run leaves an older green.
