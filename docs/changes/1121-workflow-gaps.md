## Part A (#1121): R1 one reader, R2 own spec first

| Rule | Change |
|---|---|
| R1 | Reproduced: the card text (`builder-check.js`) and `trickster work` already read `checksOf`; the profile key was named by hand in `agents/builder.md`, `skills/orchestrate/job-card.md`, `rules/feature-spec.md` and `skills/feature-build/SKILL.md`. Those texts now say the card names PC or GitHub; the card is the one place that says where |
| R2 | `findSpecs` (`scripts/story/spec-ready.js`, used by `spec-ready` and `spec-agree`) keeps only the specs whose `source.ids[0]` is the story's own id; the parent's specs are used only when the story has none |

- Part B (#1122): a part's tests-only `Tests first:` commit that comes after a sibling part's code on the shared branch is recorded as `tests-written` for its own part and counted by the merge gate; a code commit passed off as one is still refused. `story refact <id>` also reads the evidence rows of the story's parts.

## Part C (#1123): R4 verdict call, R5 collect

| Rule | Change |
|---|---|
| R4 | `trickster verdict` with no call-log line is refused as before, now naming the call log and the `trickster verdict` command to run; the fact-guard hook logs a resumed reviewer's call (agent id, no agent type) under its role from its agents-active entry; `verdictCaller` keeps a line while its agent's id is in agents-active (past the 30 s window) |
| R5 | `codex collect` fast-forwards the story's branch (`merge --ff-only`) in the checkout that holds it (`fastForward` in `scripts/codex/tree.js`); a dirty tree or a moved branch refuses with both heads, the job stays done, its clone kept; nothing is pushed; no checkout holds the branch: nothing moves |
