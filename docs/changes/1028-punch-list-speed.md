# Punch list: speed (#1028, parts A and D)

- A subagent's command that holds the words "codex review" is refused unless its first word (basename, `.exe` dropped) is `grep`, `git`, `gh`, `rg`, `cat` or `echo`, every `codex review` is inside quotes, and the raw text holds none of `!`, `(`, `)`, `$(`, backtick, `--pre`, `alias`, or `-c` for git and gh. `sed` was dropped: its `e` command runs a shell (`sed '1e …'` reproduced by the security review).
- A local approval carry no longer deletes the carry ref (no `packed-refs` lock from a hook).
- The Codex sweep returns at once for a clone folder that is missing, undefined or empty.
- Three tests added (part D), each proven by a mutation (the code line changed, the test seen red, the line restored):

| Test | File and change | Failing line |
|---|---|---|
| note 13: a non-forced `approved` leaves a card-reviewer CHANGES open | `scripts/ship/approval-carry.js` `openChanges`: `return later.via === "forced";` to `return true;` | `test/unit/approval-open-changes.test.js:26` |
| note 16 written: builder and test-writer stop | `scripts/hooks/agent-gates.js`: `const worked = ...` to `const worked = false;` | `approval-open-changes.test.js:63` (both roles) |
| note 16 stands: no second fact | `scripts/hooks/review-settle.js`: `stands` made `false && ...` | `approval-open-changes.test.js:66` (both roles) |
| note 16 held: no fact, no note | `scripts/hooks/review-settle.js`: `if (answer.state !== "green") held = answer.reason;` removed | the two "held when the code" tests (both roles) |
| note 20: exact counts | `approval-carry.js` isolation branch: `later.data.verdict === "APPROVED"` dropped | `approval-carry-verdicts.test.js:63` (a security CHANGES at the head gives 2, not 1); the old `>=1` still passes |

Spec miss: note 20's four later verdicts never reach the dropped check (their sha is not the head); a fifth case, a security CHANGES at the head (count 2), makes that mutation red.
