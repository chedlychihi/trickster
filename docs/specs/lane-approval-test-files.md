<!-- template: spec -->
# Bug spec: lane approval survives added test files (story #315)

Bug: a lane command `node --test --test-timeout=N test/a.test.js ...` lists its test files. Adding a test file changes
  the command, so the approval (a hash of the exact command, `scripts/lanes/approval.js`) no longer matches and the
  owner approves the lane again; on 28-11 the ship and story lanes were re-approved 5 times for new test files.
Who: the owner, who approves a lane through Claude Code's prompt.

## Spec values

- Owner Q&A 29-11 (1 round): the runner and flags are approved; the test file paths after them are free.
- Parts of a lane command: the head (everything before the first token that starts with `test/`) and the paths (that
  token and all after it, split on single spaces). The command is free-path eligible only when the head ends with
  ` --test --test-timeout=<digits>` and at least one path follows.
- Recording: `trickster approve <lane>` saves the exact-command hash as today and, for an eligible command, a second
  key: the hash of the head, the marker `\0test-files` and the env.pass names (same rule as `commandHash`). Both
  live in the same `approvals.json` in the clone's trust folder, so the approval is still per clone and still only
  written by `approve` (which the `ask` rule puts behind the owner's prompt). No config key, no migration: an
  approval made before this change keeps working as an exact match.
- Checking (`isApproved`, given the checkout root): approved when the exact hash is saved, or when the command is
  eligible, the head-key is saved, and every path is free. A free path: one token, under `test/`, ending in
  `.test.js`, no `..` segment, only letters (any language), digits, `.`, `_`, `-`, `/` (a space, quote, `$`, `;`,
  `&`, `|`, `<`, `>`, backtick, `*`, `?`, `(`, `)`, `%`, `!` is a shell character), tracked by git in this checkout
  (`git ls-files`; untracked, ignored and deleted files are not), and not a link (symlink or junction, via `lstat`).
- Adding and removing paths are both free; so is reordering. A lane left with no path is not eligible.
- Still refused (the owner approves again): another runner or runner path, a changed or extra flag, a changed
  timeout, a script or any non-`test/` token, a path that fails the rule, a changed env.pass. A refused change
  names the reason in the existing refusal line: `(test file paths may change; <path>: <not tracked | not a
  .test.js under test/ | shell character | link | ..>)` or `(the runner or flags changed)`.
- How this stays a safety gate: no config key or extension can widen it (the rule is code, not config); the head
  is still approved by the owner; a free path can only name a tracked `.test.js` file, which `node --test` runs as
  test code the branch's own review already covers; the secret scan, merge gate, protected branches and the
  pinned-copy check are untouched. A hidden or invisible-mark command is still refused (`HIDING`).
- Output: `approve` says `test file paths under test/ may change without a new approval` after "runs <command>" when
  the command is eligible, and nothing extra when it is not; `check`/`ship` list an unapproved lane as today.

## Test plan

- `test/lane-approval-test-files.test.js` (lane `unit`; fixture project, temp folders with spaces and non-ASCII
  letters, real `trickster approve` and `trickster check --all`): approved with one test; an added tracked test and a
  removed one pass without approval; a changed flag, another runner, a `..` path, an untracked file, a non-`.test.js`
  file and a shell character each refuse and name `approve`; `approve` output carries the free-paths line.
- Not tested: a symlink path (needs rights on Windows); covered by the `lstat` rule in review.
- Existing: `test/journeys/approve.test.js` and `test/ship-approvals.test.js` stay green (exact approvals).

## Status

spec 29-11, owner Q&A 1 round.
built 29-11 (`scripts/lanes/approval.js`): `approve` saves the head key beside the exact one; `isApproved`, `check`,
`ship` and the merge gate accept free test paths given the checkout root; refusals name the reason. An approval from
before keeps matching exactly; `approve` on it again adds the head key.
