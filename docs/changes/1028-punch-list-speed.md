# Punch list: speed (#1028, parts A and D)

- A subagent's command that runs `codex review` is refused. The whole command is read, not its first word: `codex` before `review` outside quotes (quotes, `^`, backslashes dropped), a variable-built `codex`, `$'..'`, unbalanced quotes and `$(`/backtick/`<(` holding the words are refused; words only inside a quoted string or heredoc (a commit message, a verdict `--low`) pass unless a runner is in the command (`sh`, `cmd`, `xargs`, `node -e`, `git -x/-c/config/foreach`, `gh config`, `rg --pre`, `find -exec` ...). Known limit: a script file written and run later.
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
