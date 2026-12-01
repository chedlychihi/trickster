<!-- template: spec -->
# Bug fix spec: cloud builds record their facts on return (story #387)

Problem: a cloud build ends with no note (owner 30-11), and both cloud builds broke on Windows (a file symlink EPERM, a
bare `C:/` path in `NODE_OPTIONS`). Agreed with the owner 01-12 (Q&A logged on #387): steps 1 and 2 only; step 3
(suggest cloud builds) waits.
Flow: the orchestrator launches a cloud build with `trickster story card brief <id> --cloud`; the watcher
(`scripts/story/watcher.js`, `trickster story watch`) notices the build's last push and records it.
Reuse: `cli-cards.js` `card brief` (its branch choice); the cloud entry of `<state>/agents-active.json`
(docs/specs/running-agents.md, value 3: `{ role, job, since, cloud: true }`); `watcher.js` `tick` and `watch`'s report;
the facts log (`codex-done`'s shape and step).
Touches: `scripts/story/cli-cards.js`, `scripts/story/cards.js`, `scripts/story/watcher.js`, `scripts/story/facts.js`,
`scripts/story/sync.js`, `skills/orchestrate/job-card.md`.

## Spec values

1. `trickster story card brief <id> --cloud` prints the builder's brief (the same first line as `card brief <id>`),
   then the cloud rules: the cloud is Linux and the project runs on Windows, so the build keeps the Windows rules:
   paths passed to `import()` or a loader as file URLs (`pathToFileURL`), never a bare drive path (`C:/…`) in an
   environment value such as `NODE_OPTIONS`; folder links as junctions, never file symlinks; paths with spaces
   quoted (argument arrays, never a shell string); the Windows run stays a review step (run on Windows before merge).
   The rules text is a `## Cloud build` part of `skills/orchestrate/job-card.md` (a project's override brings its own).
   `card brief <id>` without `--cloud` is unchanged.
2. The same command records the cloud session: one entry `{ role: "builder", job: "#<id> <title>", since, cloud:
   true, branch }` in `<state>/agents-active.json` (the brief's branch); a second `--cloud` brief for the story
   replaces it, never adds one. This answers running-agents.md's open "who writes a cloud session's entry".
3. Each watcher tick, for each cloud entry with a branch: `git fetch origin <branch>` in the main checkout; the
   branch's newest commit is the cloud build's last step when every file it touches is a `.md` under `docs/specs/`
   or `README.md` (the Status update). Then, once per sha: a `cloud-done` fact `{ branch, sha }` on the story (by
   `watcher`), the line `cloud build #<id> done: branch <b> at <sha>` in the watcher's output, and the entry taken off
   `agents-active.json`. A newest commit touching any other file, or a branch not on origin yet: nothing, and the tick
   still succeeds. A sha with a `cloud-done` fact already is never recorded or reported again.
4. `cloud-done` is a core fact kind (requires `branch`, `sha`; written only by the watcher); it clears the story's
   agent and adds the step `Cloud build done: fetch <branch>, review it and run it on Windows`.

## Test plan

- `test/journeys/cloud-return.test.js`: one project with a bare `origin` and a second clone standing in for the cloud:
  1. `card brief 1 --cloud` names each Windows rule and the review step; the plain brief stays one line.
  2. `card brief 1 --cloud` writes one cloud entry with the brief's branch; run twice, still one.
  3. the watcher: a code push (code + README) records nothing; the Status push records one `cloud-done` with its sha,
     prints the line and takes the entry off; a repeated brief and tick on the same sha records nothing more.
  4. a cloud entry whose branch is not on origin: the tick exits 0 and records nothing.

## Status

Spec written 01-12 (story #387). Tests first: the "Tests first: #387 cloud builds record their facts on return
(failing)" commit (4 failing: no `--cloud` rules, no cloud entry, so no `cloud-done`). Built: values 1-4 pass
(`cards.js` `cloudRules`, `cloud.js` `recordCloud` / `cloudReturns` run by the watcher's tick, `cloud-done` in
`facts.js` and `sync.js`). Open: step 3 (suggest cloud builds) waits for the owner.
