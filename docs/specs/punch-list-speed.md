<!-- template: spec -->
# Fix spec: Punch list: Speed-up and Windows CI, the open review lows settled, parts A and D (story #1028)

## Problem
The story holds 50 open notes (review lows from #1025, #337, #1089, #1092, #1107 and the folded #807). Read against `origin/main` (aae817d8):
9 are already fixed, 20 need a decision or a bigger piece, 21 are small. Owner decision 21-12: this spec builds only part A (three guards, security-reviewed) and part D (three missing tests); the heavy-slot queue upkeep (old part B) and the texts and docs (old part C) move to `Later:`. None of the notes blocks a user today.

## Sort of the 50 notes
| Group | Notes | Risk |
|---|---|---|
| Fixed on main, drop | 18, 24, 25, 35, 36, 40, 41, 42, 43 | none |
| Part A: gates and hooks, small guards | 5, 6, 19 | risky: fact-guard hook and merge carry code, needs the security-reviewer |
| Part D: missing tests | 13, 16, 20 | normal (tests only) |
| Later | the `Later:` table below | see reasons |

Dropped as fixed (checked in the file named):
| Note | Where fixed |
|---|---|
| 18 | `skills/orchestrate/notice.md` no longer says "never carries over" |
| 24, 25 | `String(one.data.role)` in `approval-carry.js:232-234` and `review-refusal.js:29` |
| 35, 42 | `heavy-slot.js` `reap` removes dead `codex-run` and silent `heavy-wait` files |
| 36, 41 | `jobs.js` `runs()` compares the saved process start with the pid |
| 40 | `jobs.js` removes the marker with `fs.rmSync(marker, { force: true })`, no `release` call |
| 43 | `heavy-slot.js:76` queries holders with `Promise.all` |

## Behaviour (R-rules)
| Rule | Part | Behaviour |
|---|---|---|
| R1 | A (note 5) | `fact-guard.js` (`codexReview`, called once on the whole command) refuses a command that runs `codex review`; the first word never decides (second security review: a listed first word passed while its arguments ran a command). The whole command is read first: quotes, `^`, backslashes and `$'` are dropped, and `codex` before `review` outside quoted text is refused (`codex -m x review`, `co^dex review`, `'codex' review`), so is a `codex` made by a variable (`$X review`, `%X% review`), `$'..'`, an unbalanced quote and `$(`, backtick or `<(` holding the words. A `codex review` only inside a quoted string or heredoc body is text and passes, for `git commit -m`, `gh pr create --body`, `trickster verdict --low`, `node --test -t` and the like, unless a runner is anywhere in the command: `sh`, `bash`, `zsh`, `cmd`, `powershell`, `pwsh`, `iex`, `xargs`, `eval`, `env`, `time`, `nohup`, `start`, `call`, `sed`, `awk`, `perl`, `ruby`, `python`, `node -e` (or alone), `git` with `-x`, `-u`, `-O`, `-c`, `--exec`, `--extcmd`, `--upload-pack`, `--*-filter`, `foreach`, `filter-branch`, `difftool`, `config`, `bisect run`, `gh config|alias|extension`, `rg --pre`, `find -exec`; a pipe into one counts. `( ) !` never refuse quoted message text. Known limit: a script file written and run later. The refusal text and its cause record stay. |
| R2 | A (note 19) | `carryOf` runs `update-ref -d` (`approval-carry.js:115`, the `finally`) only under `if (!local)`, the branch that fetches into the ref; `local` mode takes no `packed-refs` lock from a hook. The non-local branch keeps the delete when its fetch fails halfway (the ref may exist then). |
| R3 | A (note 6) | `sweep(worktree)` returns at once when `fs.existsSync(worktree)` is false (the guard sits before `realpathSync.native`, `sweep.js:13`); an undefined or empty `worktree` is skipped too: no `ENOENT`, no "sweep failed" line. A sweep that fails on an existing clone reports as today. Both callers (`jobs.js:114`, `review.js:124`) get it from this one guard and keep their `catch`. |
| R4 | D | Each of the three missing tests exists and goes red when the line it covers is reverted (a mutation, recorded in the PR). |

## Threat model and abuse rows (R1)

- R1 widens a safety gate: a wrong "not a call" lets a subagent choose the Codex on PATH. Sloppy-agent model: the failure is an accident,
  but the mitigation at `review.js:69` (`TRICKSTER_AGENT` or the call log names a subagent: the review throws) stays the second lock.
- Fail closed when unsure: any part the match cannot read as plain text is refused. The security-reviewer re-proves R1.

| Command (subagent) | Result |
|--------------------|--------|
| `trickster codex review 1`, `node bin/trickster.js codex "re"'view' 1` (the two cases at `test/journeys/codex-reviews.test.js:202-205`) | refused |
| `bash -c "codex review"`, `xargs codex review`, `env X=1 codex review` | refused (wrapper first word) |
| `$(codex review)`, a backtick-quoted `codex review` | refused (`$(` or backtick) |
| `cd x && codex review` | refused (the loop splits on `&&`; the second part starts with the call) |
| `/usr/bin/codex review`, `C:\x\codex.exe review` | refused (path-prefixed, basename not in the list) |
| `if x; then codex review; fi`, `for a in b; do codex review; done`, `( codex review )`, `{ codex review; }`, `! codex review` | refused (`then`, `do`, `(`, `{`, `!` first word) |
| `call codex review`, `start codex review`, `time -p codex review`, `npx -y codex review` | refused (not in the list) |
| `grep "codex review" x`, `git commit -m "codex review fix (#1)!"`, `gh pr create --body "codex review"`, `trickster verdict ... --low "x: codex review"`, `node --test -t "codex review"`, `echo 'codex review'`, a heredoc commit message (`codex review` quoted as text, no runner) | passes; unquoted words, `echo 'codex review' \| sh`, `git rebase -x`, `git config`, `gh alias`, `--pre`, `<(` forms are refused |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | three small guards in gate and hook code (R1-R3) | 3 |
| D | three tests of existing behaviour (R4) | 3 |

Reviewers: A card-reviewer + security-reviewer (hook, merge gate; no isolation pass beyond it); D card-reviewer.

A first (owner 21-12); D is cheap and independent.

Build items by part:
- A: 5 `fact-guard.js:72`, 19 `approval-carry.js:115`, 6 `sweep.js` guard.
- D: 13 (openChanges forced-accept release), 16 (builder/test-writer stop settle path and the same release), 20 (assert the isolation CHANGES, not `open>=1`).

## Touches
Verified on `origin/main`:
| Part | Paths |
|---|---|
| A | `scripts/hooks/fact-guard.js`, `scripts/ship/approval-carry.js`, `scripts/codex/sweep.js`; tests `test/unit/fact-guard-codex-review.test.js` (new), `test/unit/approval-carry.test.js`, `test/unit/codex-sweep-missing-clone.test.js` (new) |
| D | `test/unit/approval-carry-verdicts.test.js`, `test/unit/approval-open-changes.test.js` (new), `scripts/hooks/agent-gates.js` (read only) |
Not touched: `docs/parity.md` (502 lines; `lint.maxLines` 260 refuses edits), `trickster.config.json`.

## Spec values

1. R1's call: the whole command is read; the words in order outside quotes are refused, quoted-only words pass unless a runner or exec form is in the command (see R1).
2. R2's guard: `if (!local)` around the `finally` call; R3's guard: `fs.existsSync(worktree)` before `realpathSync.native`.
3. New test files are under `test/unit/` (the `unit` lane's `testGlob`), so no config change.

## Test plan
Part A (tests first):
- `test/unit/fact-guard-codex-review.test.js` (new): every row of the abuse table, run through the real hook as a subagent (payload as at `codex-reviews.test.js:202-205`); the two existing cases are added to it.
- `test/unit/approval-carry.test.js` (add): `carryOf` with `local: true` runs no `update-ref`, proven with a fake `git` first on `PATH` that logs its argv (assert no `update-ref` line) or an exported or injected `run`; no held-lock option (`run` is private at `approval-carry.js:33` and the `finally` ignores its result at `:115`); non-local still deletes its ref, also when its fetch fails halfway.
- `test/unit/codex-sweep-missing-clone.test.js` (new): `sweep` on a missing folder, on `undefined` and on `""` returns without throwing, proven with a stubbed `child_process.execFileSync` (never called): `sweep.js:5` destructures it at load, so clear the require cache before stubbing, or run the case in a child process. The existing-folder case never runs the real PowerShell (up to 180 s at `sweep.js:23`): use a fake `execFileSync` or assert only that it does not throw.
Part D (all under `test/unit/`, so `trickster.config.json` stays untouched; no failing-first commit: each test is proven by a mutation, the line reverted and the test seen red, recorded in the PR):
- Note 13, `test/unit/approval-open-changes.test.js` (new): a non-isolation role's CHANGES (`card-reviewer`) is released by `kind: "approved", via: "forced"`, and a non-forced `kind: "approved"` does not release it (`approval-carry.js:231`). Mutation: drop the `via === "forced"` test.
- Note 16, same file: the SubagentStop payload `{ agent_type: "builder" | "test-writer", agent_id }` with no verdict line reaches `settle` (`agent-gates.js`, `worked`); assert the fact: `written` (an `approved` fact `by: "hook"` with that `agentId`), `held` (no fact, no note), `stands` (no second fact). Fixture: which of the three comes out depends on a green check at the head (`review-settle.js:64,81`), so reuse `test/journeys/review-once.test.js` or `test/unit/review-once-consumers.test.js` with a stubbed `greenAt`. Mutation: drop `worked`.
- Note 20, `approval-carry-verdicts.test.js`: replace `assert.ok(open(later) >= 1)` (`:61`) by exact expectations: the open CHANGES is role `isolation-reviewer` at sha `"a".repeat(40)`; the counts are 1, 1, 1 and 2 for the four later verdicts (the fourth leaves its own security CHANGES open too). Mutation: in the isolation branch of `openChanges` (`approval-carry.js:233-234`) drop the `later.data.verdict === "APPROVED"` check; the exact count 2 must fail while the old `>=1` still passes.
Test folders use spaces and non-ASCII letters; every child stopped (CLAUDE.md).

## Later:
| Notes | One-line reason |
|---|---|
| B: 34, 44, 45, 38, 49 | heavy-slot queue upkeep (`heavy-slot.js` busy-lock wording, reap order, rows without `seenAt`) and two test timing fixes; normal risk, lock code; moved out by the owner 21-12 |
| C: 7, 9, 14, 22, 23, 29, 32, 33, 46, 50 | ten text and doc defects (`dev-pin.md`, `reload-needed.js` text, `checks.md`, `notice.md`, `security-reviewer.md`, approvals lead-in, `path-by-risk.md`, `switches.md`, `CHANGELOG.md`); moved out by the owner 21-12; note 9 when taken: print the plain line, drop the parenthesis when the area is unknown |
| 1 | dense validation split "when next touched"; no behaviour, wait for a real edit of `review.js` |
| 2 | a note about a past card; nothing to build |
| 3, 4 | widening and reading `SELF` from config is a config-format change (migration, extension rule); needs its own spec |
| 8 | tightening 24 test timeouts risks flaky Windows runs; needs timing data first |
| 10 | stale old copy silencing a reload line: no gate bypassed, design choice on which copies to hash |
| 11 | the #807 cleanup note itself; closes with the story |
| 12 | re-proving carried facts at merge changes the approval gate; its own spec and security spec pass |
| 15 | refusal wording on an unread diff; wait with the refusal-text pass of the risky route |
| 17 | version-only commit carrying approvals is a gate decision (owner) |
| 21, 26, 27, 30, 39 | `docs/parity.md` is over `lint.maxLines`; one story that first splits the file (owner call) |
| 28, 31 | code vs spec on answered isolation CHANGES; a decision on which is right, then gate code |
| 37, 47, 48 | queue fairness and admission `maxAge` redesign; needs a design with the heavy-slot spec |

## Critique

- 1 taken: R1 names the exact match (first word after env prefixes, `time`, `npx`, `sudo`, `node <path>`); the quote-stripping stays (it is at `fact-guard.js:69`; `:75` on `origin/main` aae817d8 is the batch-set check, the codex check is `:72`); the two cases of `codex-reviews.test.js:202-205` join the new test.
- 2 taken: abuse rows (`bash -c`, `xargs`, `$(...)`, backticks, `env X=1`, `cd x && ...`, obfuscated quotes) all refused; Threat model line (a subagent chooses the PATH Codex), fail closed when unsure, the mitigation at `review.js:69` kept; the security-reviewer re-proves R1.
- 3 taken: R2 test uses `if (!local)` and proves it with a held `.git/packed-refs.lock` or a spy `run`; the non-local branch keeps the delete when its fetch fails halfway.
- 4 taken: R3 test stubs `child_process.execFileSync` or sweeps a temp folder with no processes; the guard is `fs.existsSync(worktree)` before `realpathSync.native` (`sweep.js:13`); undefined and empty are skipped; both callers (`jobs.js:114`, `review.js:124`) keep their catch.
- 5 taken: note 13 is a non-isolation role's CHANGES released by `approved` + `via: "forced"` and not by a non-forced `approved` (`approval-carry.js:231`); note 16 names the hook payload and the asserted fact (written, held or stands); note 20 names the role and sha (the assert is at `approval-carry-verdicts.test.js:61`, `:59` is the loop head).
- 6 taken: part D has no failing-first commit; each test is proven by a mutation recorded in the PR; the new files are under `test/unit/`, so `trickster.config.json` stays untouched.
- 7 taken (second critic): R1 inverted: only a named first-word list passes (`grep`, `git`, `gh`, `rg`, `cat`, `echo`, `sed`), first word = basename of the raw part; everything else holding `codex review` is refused; abuse rows added for path-prefixed calls, `then`, `do`, `(`, `{`, `!`, `call`, `start`, `time -p`, `npx -y`.
- 8 taken: R1 reads `raw` for `$(` and backticks, since `part` has backticks removed at `fact-guard.js:69`.
- 9 taken: R2 test uses a fake `git` first on `PATH` logging argv, or an exported or injected `run`; the held-lock option is dropped (`run` is private at `approval-carry.js:33`, the `finally` ignores the result at `:115`).
- 10 taken: R3 test clears the require cache before stubbing (`sweep.js:5` destructures `execFileSync`) or uses a child process; the existing-folder case never runs the real PowerShell (`sweep.js:23`, up to 180 s).
- 11 taken: note 20 mutation is in the isolation branch of `openChanges` (`approval-carry.js:233-234`), `later.data.verdict === "APPROVED"` dropped; exact count 2 fails, old `>=1` passes.
- 12 taken: note 16 names its fixture (`review-once.test.js` or `review-once-consumers.test.js`, stubbed `greenAt`, `review-settle.js:64,81`).
- 13 taken: Status says tests first for A only; Touches lists A's three test files.

## Decisions

Owner Q&A 21-12:

- R1 fails closed: a wrapped or unsure form (`bash -c`, `xargs`, `$(...)`, backticks) that cannot be matched as plain text is refused.
- Part D has no failing-first commit: its tests cover behaviour that already works, so each is proven by a mutation (the line reverted, the test seen red), recorded in the PR body.
- Parts A and D ship in one PR, with the strict card review plus the security review.

## Status

Draft 21-12, critic next. Shrunk to parts A and D; open questions answered (owner 21-12, recommended taken). Route: part A risky (hook, gate; the security-reviewer reads it), part D normal. Second critic round 21-12 applied. Then the Q&A, tests first for A only (D has no failing-first commit, see Decisions), then the build.

tests first: 7d71351a
