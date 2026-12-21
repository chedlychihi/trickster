- Part B (#1122): a part's tests-only `Tests first:` commit that comes after a sibling part's code on the shared branch is recorded as `tests-written` for its own part and counted by the merge gate; a code commit passed off as one is still refused. `story refact <id>` also reads the evidence rows of the story's parts.

## Part C (#1123): R4 verdict call, R5 collect

| Rule | Change |
|---|---|
| R4 | `trickster verdict` with no call-log line is refused as before, now naming the call log and the `trickster verdict` command to run; the fact-guard hook logs a resumed reviewer's call (agent id, no agent type) under its role from its agents-active entry; `verdictCaller` keeps a line while its agent's id is in agents-active (past the 30 s window) |
| R5 | `codex collect` fast-forwards the story's branch (`merge --ff-only`) in the checkout that holds it (`fastForward` in `scripts/codex/tree.js`); a dirty tree or a moved branch refuses with both heads, the job stays done, its clone kept; nothing is pushed; no checkout holds the branch: nothing moves |
