
# Feature spec: switch must part A, merge and ship safety (story #375)

The first five workflow rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): every merge goes
through the merge gate, approved branches ship in the planner's order, green test files are not run again, a PR behind
the base is checked again only where the base touched it, and a bare check waits for a heavy slot. Owner picks 30-11.

## Reuse

- The `git-flags` PreToolUse hook (scripts/hooks/git-flags.js) and its `parse` from shell-traps.js: the `gh pr merge`
  refusal is one more guarded command there, not a new hook.
- scripts/ship/queue.js (`withTurn`, `editQueue`): the queue keeps its file and lock; only its order changes.
- scripts/lanes/cache.js (fingerprint, trust-folder cache): the per-file entries live in the same cache file.
- lib/heavy-slot.js: the slot a bare check takes.
- The planner's ranking (`trickster story plan`, skill orchestrate `plan.md`): the ship order.

## Spec values

1. `gh pr merge` refused. A Bash or PowerShell command that runs `gh pr merge` (any flags, any PR form, also after
   `&&`, `;`, `|` or inside `pwsh -c`) is refused by the `git-flags` hook, exit 2, for the main conversation and every
   agent. The message names `trickster merge <pr>` (or `trickster merge --train`). `gh pr view`, `gh pr list`,
   `gh pr create` and text that only mentions `gh pr merge` inside a quoted message or a file are not refused. The
   user's own terminal is not a Claude tool call and is untouched.
2. Ship queue in planner rank. When more than one approved branch waits for its ship turn in a clone, the next one
   to go is the one whose story ranks highest in the planner's path (ship blockers first, then the goal path order);
   a branch with no story, or a story off the path, goes after the ranked ones in request order. `trickster ship
   --queue` prints the queue in that order (branch, story, rank, waiting since); the two-at-once rule (#228) stays.
3. Per-file green-test cache. A test file is skipped in a lane run when the file and every repository file it
   requires (followed through `require` of relative paths, transitively) are byte-identical to its last green run
   under the same lane command and node major version; its result counts as green. A lane whose files are all
   skipped is green from the cache and says so ("cached: n files"). Used by `trickster check`, ship and the merge
   gate. Entries live in the trust-folder cache (a branch cannot commit a green), a red file is never cached, and a
   change to `package.json`, the lane command or `test/helpers/**` empties the lane's file entries.
4. Behind the base: re-check only on overlap. A PR whose branch is behind the base: the merge gate takes the files
   the base changed since the branch's merge base; it re-runs the lanes whose `files` match any of them, and every lane
   of the PR when the base changed a file the PR also changed; every other lane reuses the PR head's green result. A
   merge conflict still blocks. The gate prints which lanes re-ran and why ("base changed scripts/lib/x.js").
5. A bare check takes a heavy slot. `trickster check` (all forms) takes one of the machine's heavy slots
   (lib/heavy-slot.js) like ship and the Codex run do, and waits its turn with one line ("waiting for a check slot:
   2 in use").

## Test plan

- Hook: refused cases (plain, flags, `&&` chain, `pwsh -c`, PowerShell `gh.exe`), passed cases (view, list, create,
  a commit message or PR body quoting the words), the message naming `trickster merge`.
- Queue: three waiting branches with ranks 3, 1 and none → order 1, 3, none; ties by request time; `--queue` output.
- Cache: a green file skipped on a second run; a change to a required helper re-runs only its dependents; a red file
  re-runs; `package.json` or the lane command change empties the entries; cache file in the trust folder only.
- Behind the base: base touches an unrelated lane → only that lane re-runs; base touches a PR file → all PR lanes;
  base touches nothing of the PR's lanes → full reuse; the printed reasons.
- Slot: a bare check waits while two heavy jobs hold the slots, then runs; the waiting line.

## Status

Spec agreed with the owner 30-11 (story #375); not built.
