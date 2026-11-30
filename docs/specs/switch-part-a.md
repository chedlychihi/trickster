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

1. `gh pr merge` refused. A Bash or PowerShell command that merges a pull request through gh is refused by the
   `git-flags` hook, exit 2, with its own message, for the main conversation and every agent: `gh pr merge` (any
   flags, any PR form, `gh -R <repo> pr merge`, `gh.exe`), also after `&&`, `;`, `|`, inside `pwsh -c`, `cmd /c` or
   `iex`, and `gh api` with a PUT to `.../pulls/<n>/merge`. The message names `trickster merge <pr>` (or `trickster
   merge --train`). `gh pr view`, `gh pr list`, `gh pr create` and text that only mentions `gh pr merge` inside a
   quoted message or a file are not refused. The user's own terminal is not a Claude tool call and is untouched.
   Known limits (not seen by the hook): `pwsh -EncodedCommand`, `Start-Process -ArgumentList`, `env -S`, a graphql
   query read from a file (`-F query=@f`), `node -e` with child_process, `curl` with a gh token, `wsl`, and a script
   written now and run later.
2. Ship order in planner rank. Ships in one clone that wait for a heavy slot (lib/heavy-slot.js, taken by ship.js
   around its check) go in the planner's rank (`rankPath`, scripts/story/planner.js): ship blockers first, then the
   goal path order; a branch with no story, or a story off the path, goes after the ranked ones in request order.
   Other clones and repositories keep first come, first served. `trickster ship --queue` prints this clone's waiting
   ships in that order (branch, story, rank, waiting since); one branch still waits for its own earlier ship (#228).
3. Per-file green-test cache, for lanes of the `testParts` shape (a `node --test <files>` command whose approval
   covers its file list; approval.js). A test file is skipped when the file, every repository file it requires
   (relative `require`, transitively) and the lane's non-test files (the lane cache's `fingerprint`, which covers the
   scripts a test starts and the docs it reads) are unchanged since a green run, under the same lane command and node
   major version. Files are saved green only when their whole run exited 0 (one run gives one exit code); a red run
   saves nothing. A lane whose files are all skipped is green from the cache and says so ("cached: n files"). Other
   lane shapes keep the per-lane cache. Used by `trickster check`, ship and the merge gate. Entries live in the
   trust-folder cache (a branch cannot commit a green); a change to `package.json` or a lock file (`package-lock.json`,
   `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock`), the lane command or `test/helpers/**` empties the lane's file
   entries. A test file's key leaves out the lane's other test files: a test that reads a sibling test file as data stays
   cached when only the sibling changes (accepted).
4. Behind the base: re-check only on overlap. For a PR whose branch is behind the base, the merge gate builds a temp
   merge of the base into the head (`git merge-tree --write-tree`; a conflict blocks), takes the files the base
   changed since the merge base, and runs on that merge the lanes whose `files` match any of them, plus every lane of
   the PR when the base changed a file the PR also changed; every other lane reuses the PR head's green result. It
   prints which lanes ran and why ("base changed scripts/lib/x.js"). The train (train.js) applies the same rule to
   each PR it merges.
5. A bare check takes a heavy slot. `trickster check` run on its own (check.js `main()`) takes one of the machine's
   heavy slots like ship and the Codex run do, and waits with one line: "Waiting for a heavy slot (<n> in use)". A
   check that ship runs uses ship's slot and takes none (Light and Night have one slot).

## Test plan

- Hook: refused cases (plain, flags, `-R`, `&&` chain, `pwsh -c`, `cmd /c`, `iex`, `gh.exe`, `gh api -X PUT .../merge`), passed cases (view, list, create,
  a commit message or PR body quoting the words), the message naming `trickster merge`.
- Ship order: three ships waiting for a slot in one clone with ranks 3, 1 and none → order 1, 3, none; ties by request time; `--queue` output.
- Cache: a green file skipped on a second run; a lane non-test file change re-runs all; a red run saves nothing; a non-testParts lane keeps the lane cache; a change to a required helper re-runs only its dependents; a red file
  re-runs; `package.json` or the lane command change empties the entries; cache file in the trust folder only.
- Behind the base: base touches an unrelated lane → only that lane re-runs; base touches a PR file → all PR lanes;
  base touches nothing of the PR's lanes → full reuse; lanes run on the temp merge; a conflict blocks; the printed reasons; the train does the same.
- Slot: a bare check waits while the slots are held, then runs; the waiting line; a check inside ship takes no second slot.

## Status

Spec agreed with the owner 30-11 (story #375); built on feature/a-375-switch-part-a (values 1-5; the train applies the
behind-the-base rule to each PR of a group: its head's green lanes that neither the base nor another PR of the group
touched are reused; on channel dev the Version commit's gate reuses the green of the
gate's temp merge, whose tree its parent has; the clone keeps one green check per commit, retentionDays). Fix round 1
(security and card review): more `gh` merge forms and wrappers refused, a waiting ship's row checked by pid and start,
a check under a heavy-slot holder (`TRICKSTER_HEAVY_HELD`) takes no slot. Tests first: "Tests first: #375 switch part A, merge and ship
safety (failing)" (34 new tests failing; guards that pass today: the hook's let-through cases, the per-file cache's
lane-file and red-run cases, full reuse behind the base, a Light ship's check taking no second slot). Test files:
setup-install, heavy-slot, ship-gates, journeys/lanes, ship-merge-fixes, journeys/merge-train-split.
