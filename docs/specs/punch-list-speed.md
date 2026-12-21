<!-- template: spec -->
# Fix spec: Punch list: Speed-up and Windows CI, the open review lows settled (story #1028, parts A and D)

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
| R1 | A (note 5) | `fact-guard.js` refuses a subagent's Codex review command only when the command part starts the trickster launcher's review (the `codex review` call), not when the words sit inside a grep pattern, a commit message or a PR body. The refusal text and its cause record stay. |
| R2 | A (note 19) | `carryOf` runs `update-ref -d` only when it created the ref, so `local` mode takes no `packed-refs` lock from a hook. |
| R3 | A (note 6) | When the job's clone folder is missing, the codex `sweep` is skipped; no `ENOENT` and no "sweep failed" line. A sweep that fails on an existing clone reports as today. Both callers (`review.js:124`, `jobs.js`) get it from one guard in `sweep.js` (owner 21-12: `sweep.js`, not each caller). |
| R4 | D | Each of the three missing tests exists and fails when its code is reverted. |

## Parts
| Part | One concern | Build items | Reviewers |
|---|---|---|---|
| A | three small guards in gate and hook code (R1-R3) | 3 | card-reviewer + security-reviewer (hook, merge gate; no isolation pass beyond it) |
| D | three tests of existing behaviour (R4) | 3 | card-reviewer |

Two branches, A first (owner 21-12); D is cheap and independent.

Build items by part:
- A: 5 `fact-guard.js:72`, 19 `approval-carry.js:115`, 6 `sweep.js` guard.
- D: 13 (openChanges forced-accept release), 16 (builder/test-writer stop settle path and the same release), 20 (assert the isolation CHANGES, not `open>=1`).

## Touches
Verified on `origin/main`:
| Part | Paths |
|---|---|
| A | `scripts/hooks/fact-guard.js`, `scripts/ship/approval-carry.js`, `scripts/codex/sweep.js` |
| D | `test/unit/approval-carry-verdicts.test.js`, `test/unit/approval-open-changes.test.js` (new), `scripts/hooks/agent-gates.js` (read only) |
Not touched: `docs/parity.md` (502 lines; `lint.maxLines` 260 refuses edits), `trickster.config.json`.

## Test plan
Part A (tests first):
- `test/unit/fact-guard-codex-review.test.js` (new): a subagent running the launcher's review is refused; `grep "codex review" x`, `git commit -m "codex review fix"` and `gh pr create --body "codex review"` pass.
- `test/unit/approval-carry.test.js` (add): `carryOf` with `local: true` runs no `update-ref`; non-local still deletes its ref.
- `test/unit/codex-sweep-missing-clone.test.js` (new): `sweep` on a missing folder returns without throwing; on an existing one it still sweeps.
Part D: `test/unit/approval-open-changes.test.js` (new) for openChanges forced-accept release; a case for the builder/test-writer stop settle in the same file via `agent-gates.js`; the corrected assert in `approval-carry-verdicts.test.js`.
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

## Status

Draft 21-12, critic next. Shrunk to parts A and D; open questions answered (owner 21-12, recommended taken). Route: part A risky (hook, gate; the security-reviewer reads it), part D normal. Then the Q&A, tests first for A and D, then the build.
