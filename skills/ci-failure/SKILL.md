---
name: ci-failure
description: "Use when the user says a PR or a check failed (\"297 failed\", \"the check is red\", a GitHub link), when a PR's checks show a failure, or before re-running a failed check."
user-invocable: false
---

# CI failure

A PR's checks run on the developer's computer: the local check (`prGate.localCheck`, the lanes: phase 5) posts the
commit's `prGate.status` status (default "local checks") through `gh`. Keep the chat short: which lane, which test,
the cause, the fix.

## 1. Find the failing lane (logs to a file, never into the chat)

- `gh pr view <n> --json state,author,headRefName,statusCheckRollup`: the status and its commit.
- Its saved result with the output to a file; grep the file for
  the failing test's name and its assertion, never paste the log.

## 2. Reproduce it (one file)

- Diagnose the saved failure first. A flaky test is fixed, or skipped with an issue linked in the skip reason;
  never re-run a flaky test to obtain green. Read rule `test-quality` with `no-shortcuts`.
- After a fix, verify the failing file: `trickster tests run <file>` (one test: `--name "<words>"`) for a node:test lane,
  else the lane's own runner (`pytest <file>`, …). Exit 4 (stopped) is no failing test.
- A whole-project test red after a push gets its `early:` comment and reason in the same fix round (rule `test-quality`).

An outage on a red main (the call prints `gh run rerun <run> --failed`: no check step failed) is rerun with that command.
It is no flaky test.

## 3. Name the cause

What fails PRs most:
- A test pinned to wording or ids the PR changed → assert the intent (a stable fragment, a key).
- Files moved or renamed but still loaded at the old path → merge `origin/<base>`, fix the paths, a one-line pointer
  at the old path.
- An order-dependent comparison or a race → compare sorted, fix the race; never retry until green.
- A test that passes alone but fails in the run leaks state: bisect the files in halves to the pair that fails
  together, then fix the leak.
- A timing red: wait for a condition (poll the state), never a longer timeout.
- A failure that is not this PR's (already on the base branch): report it apart, never patch around it here.
- A red generated run that is not the project's required one (`prGate.requiredChecks` names the pick) blocks nothing: fix the required run first.

**Stop rule**: reproduce first; one hypothesis, one change, one rerun. After 3 failed fixes stop: report what each
showed and ask the user (the design may be wrong), never a 4th guess.

## 4. Fix and push

- Outside the Light work mode a red PR is fixed by `trickster:ci-fixer`, not by the main conversation.
- Only a branch you may push (your own PR's); `gh pr view <n> --json state` right before the push.
- `git fetch origin`; merge `origin/<base>` when behind; fix; rerun the failing file, then the affected ones.
- Commit, check and `trickster ship` again; a PR opens green, so a red one stays a draft until its repaired commit is green. Never open it by hand around the ship, except through skill `hotfix`.

Report: the failed lane and test, the cause, the fix, what you reran, the new result.
