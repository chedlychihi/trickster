<!-- template: spec -->
# Feature spec: one run per tree (story #445, part a of #441)

Part of `docs/specs/ci-route.md` (that file is at its size limit; this one holds values 10-13, their Touches and
tests). Owner 02-12/03-12. Both routes (`prGate.ci` local and github). Built in 9c-a; value 13 changes the wait of
ci-route values 4 and 6. Review round 1 (spec review 12 findings, security pass 23) settled with the recommended fixes.

## Spec values

10. **One green run per tree**: `check`, ship's check and the merge gate reuse green lanes per lane, never all or
    nothing.
    - **The key**: one function, `laneKey(lane, root, { pass })` in `scripts/ship/status.js`, builds what check, ship
      and the gate all save and compare. It hashes the whole lane entry after `expandLane` (command, files, testGlob,
      failCount, timeoutMinutes, cache, lock, args, input and every other key; none dropped), the content of the
      lane's files in `root` plus the manifests (`package.json`, `package-lock.json`, `npm-shrinkwrap.json`,
      `pnpm-lock.yaml`, `yarn.lock`), `env.pass`, the Node major and the platform. The entry compared is the one of
      the config that runs now (the base's at the gate).
    - **Which green**: every saved green entry of this clone's `checks.json` within `state.retentionDays`, newest first;
      the first whose `laneKey` for that lane equals the current one is used. The line names it: "reused green <lanes>
      of <sha>; running <lanes>". The new sha is saved with every lane, reused and run.
    - **Content**: taken in the checkout the lanes run on (the head; at the gate the temp worktree `dir`), before any
      lane runs, and read again after: if it changed, nothing is saved. The gate saves with `{ root: dir }`.
    - **Version files**: `sourceVersion` (`scripts/lib/source.js`) gets one option that blanks the top-level `version`
      string of `package.json` and `.claude-plugin/plugin.json`, found by JSON parse; a file that does not parse, or
      whose `version` is not a string, is hashed as it is. `laneKey`, `fileBase` and the `lane-cache.json` hash
      (`cache.js` `fingerprint`) all use it. `VERSION_FILES` moves to `lib/source.js` (merge-gate.js re-exports it).
    - **Hashing**: each file adds its path and the sha256 of its bytes (never raw bytes); a link is `lstat`ed and
      counts by its target text, never followed; a tracked `.env*` file counts by its git blob id (`ls-files -s`),
      never read, and a modified tracked one makes the tree dirty.
    - **Merge gate**: `behindPlan` stays as it is for a behind PR (its diff test is the content test). On the
      not-behind path `versionParent` and `greenTwin` are deleted: the `laneKey` match replaces them.
    - **Steps without files**: `local-check`, the screenshot lane and any lane with no `files` reuse only from a green
      of the same tree (`reusableTree`). When every lane is reused on a new tree they still run.
    - **Record**: a reused lane's row is `skipped` with reason "reused green of <sha>", as a cache hit is today.
    - **github route**: a CI job never reads or writes `checks.json`. Saved greens live only where PR code cannot
      write: an artifact `trickster-greens-<os>` uploaded by a `push` or `schedule` run of `trickster-ci` on the base
      (never a `pull_request` run). The pinned checker (`pin/`) downloads the newest one with the job's read-only
      token, checks the run's event, branch (the base) and workflow path through the API, and reads it into memory
      before any lane starts. A lane reuses from it only on an equal `laneKey`. No such artifact, or any check
      failing: the log says "no reuse on CI" and every planned lane runs.
    - Reuse: `Status.greenLanes` (#399 content, now via `laneKey`), `reusableTree`, the train's `behindPlan`,
      `lane-cache.json` (#375) stays the per-file layer below; `versionParent`/`greenTwin` are folded in.
    - Security: never a red: a red lane run removes that lane from every saved green with the same `laneKey`, not
      only from its own sha. Never a lane selected only because a changed file matches no lane (the fallback lane,
      or every lane of an empty plan): it runs, except from a green whose full source with only the version strings
      blanked is identical. This forced-lane rule applies everywhere: check, ship, the gate and whole-sha reuse.
      Version files themselves never force a lane. Otherwise reuse applies only to a lane selected by its own `files`. Never a
      lane unapproved now: approval comes before reuse in check, and the gate's approval loop covers reused lanes
      too. Never on another base: content is read in the merged checkout. Never across another `env.pass`, Node
      major, platform or lane entry. Never with `--all`, `--lane`, or a dirty tree. An entry saved by the old `save`
      (no `laneKey`) reuses nothing and ages out by `state.retentionDays`.
11. **Green reuse per lane on a config change**: a changed `trickster.config.json` no longer selects the fallback
    lane by itself. Its lanes are compared with the config at the merge-base (`mergeBase`, as `changedFiles`), read
    by the caller through `git show <merge-base>:trickster.config.json`; `makePlan` stays pure and takes the result.
    - It selects the lanes whose entry (`lanes[]` or a lane extension, after the loader's defaults) is new or
      differs. The keys that select no lane are an allow list in code: `prGate.status`, `prGate.ciWaitMinutes`,
      `prGate.requiredChecks`, `prGate.testsFirst`, `prGate.prTemplate`, `prGate.router`, `heavySlots`, `state`,
      `dashboard`, `stories`, `codex`, `modes`, `playbook`, `references*`, `merge`, `learn`. Any other changed key, and
      any key the code does not know, selects every lane (`env.pass` and `fallbackLane` included).
    - Base config missing, unreadable or not parsable, the merge-base not found, or a head config that does not
      parse: every lane.
    - Per caller: `check` and ship compare `ctx.config` (the head's) with the merge-base's. The gate runs the base's
      lanes only: it reads the head's `lanes[]` (`git show <head>:trickster.config.json`) only to pick names whose
      entry differs from the merge-base's, and runs them with the base's commands; a name the base lacks runs nothing.
    - Never zero lanes: when a config change (or any change) leaves the plan empty, the empty-plan rule runs every
      lane (the gate's `allLanes`, check's `fallbackLane`, CI's value 8), subject to value 10's full-source exception.
      The `--light` docs-only plan stays as today.
    - Reuse: `makePlan`, `mergeBase`, the config loader's defaults; value 10 then reuses every lane it did not select.
    - Security: a lane whose entry changed needs approval again (command) and never reuses (`laneKey`); the gate
      still runs the BASE's config (value 4 sends a config change to `localGate` on github); a lane whose `files`
      names `trickster.config.json` still runs on any change of it.
12. **One pool**: the planned lanes whose command is `node --test <flags> <files>` (`testParts`) and whose head
    passes `runnerWords` and equals the others' head text exactly run as ONE `node --test` (one worker, one node
    worker pool), each file once. Lanes with `cache: false` add all their files; others add the files their per-file
    cache (#375) left. A lane whose config sets `executable`, `input`, `failCount` or `lock: false` (a key in the
    config, not the `executable` that `expandLane` sets) runs alone after the pool, as today. heavySlots, the CPU
    affinity mask, the load factor and node's own concurrency are unchanged.
    - Start: through the same worker, as an argument array: the approved head text plus paths each passing
      `pathProblem` (tracked, no link); never a word from the reporter, the env or a results file.
    - Results: the pool's node gets the reporter as argv (`--test-reporter`, never `NODE_OPTIONS`); the results path
      never reaches a test process (env, `NODE_OPTIONS`, argv). The reporter writes, per file, JSON events: pass or
      fail, its end time and its own output lines (so a lane's output is its own files' lines, not the interleaved
      spec output).
    - Verdict per lane: green only when the pool exited 0 AND every file of the lane reported pass. A file failed or
      never reported: its lanes are red (a file in two lanes reds both). A non-zero exit while no pooled file failed:
      every pooled lane red "pool failed: <reason>". An unreadable, partial or missing results file: every pooled lane
      red. A dashboard stop: every pooled lane `stopped`, none saved.
    - Timeouts: the pool is killed at the largest pooled `timeoutMinutes` (default 15, as `runner.js`). A lane whose
      files were not all done by its own `timeoutMinutes` from the pool start is red "timeout after <n> min", while the
      pool runs on for the others. A lane's seconds are its last file's end from the pool start.
    - Locks: the pool takes every pooled lane's lock (`acquireLane`, name order). A lane whose lock times out is red
      "lock timeout"; its files run only if another approved lane lists them. Each lane is approved before the pool;
      an unapproved lane is red and its files run only if another approved lane lists them. Locks, the temp folder
      and the worker tree are released on every exit, abort and throw included.
    - Record: one row per lane as today; each pooled row shows the pool's live tail (`onTail`); `lane-cache.json` is
      saved per lane and per file. Ship's fail-fast leaves the lanes after a red pool unrun.
    - Reuse: `runner.js` `runLane`/`attempt`/`spawnWorker`, `slowest.js` `timesSetup` + `file-times.js`, `cache.js`
      `runFileCachedLane`, `globs.js` `runnerWords`, `approval.js` `pathProblem`, `failing-tests.js`, `acquireLane`.
    - Security: a lane is never green from a file it does not list, from a file that did not report, or from a pool
      that did not exit 0; the pool runs only approved lanes' files, with today's scrubbed environment; a head with
      shell text (`a && node --test`) never pools.
13. **Merge waits only on required checks**: a pending check not in the base's `prGate.requiredChecks` no longer
    refuses `merge`, the train or the dev channel; it prints "PR check <name>: pending (not required)". A pending,
    missing or red required check still refuses. No check required: nothing is waited for and the local merge gate
    decides (the local route: neither generated name is listed there, so neither blocks; a red check of another workflow refuses, `required-ci-run.md` A6).
    - `refusal(result, required, { anyRed })`: `anyRed` (github; a github fallback PR) refuses any `fail` or `cancel`
      entry of any name. A required name is green only when EVERY entry of that name is `pass`, on both routes; any
      `pending` entry of a required name refuses ("not done"); no entry is "missing".
    - github fallback PR (value 4): a pending required check refuses ("not done"); a missing one is not demanded; a
      red check of any kind refuses.
    - On github the wait (value 6) ends when every required check is done; a pending non-required one is not waited
      for. Then one fresh read decides (value 6).
    - `dev-release.js` `settled` waits only for the required names (no longer for names seen before the bump, nor for
      any pending check), with an injectable clock and sleep, at most `ciWaitMinutes` (github) or 30 min (local).
    - Reuse: `prGate.requiredChecks`, `refusal` and `readChecks` (`pr-checks.js`); callers `merge.js` `ready`,
      `dev-release.js` `publish` and `settled`.
    - Security: the list is the base's config, never the PR's; names match exactly, every entry of a name is read, with
      value 4's spoofing rules on github; a required check never reported is "missing", never green.

## Touches

Grep 03-12 against origin/main.

- Value 10: `scripts/ship/status.js` (`laneKey`, `greenLanes`, `reusable`, `save`, `invalidate` voiding by key),
  `scripts/lanes/check.js` `runCheck` (all-or-nothing `Status.reusable`/`reusableTree`, line 101; local-check and
  screenshots, lines 104-114), `scripts/ship/merge-gate.js` `runGate` (delete `versionParent`, `greenTwin`; save with
  `root`, line 190), `scripts/ship/ship.js` (calls `runCheck`), `scripts/lib/source.js` (version blanking, sha256 per
  file, links, `.env*` blob ids; `VERSION_FILES` moves here), `scripts/lanes/cache.js` (`fingerprint`, `fileBase`),
  `scripts/lanes/check-record.js` (the reused row). github: the workflow template (`scripts/install/setup.js`, 9c-b)
  uploads the artifact on `push`/`schedule`; the CI reader is in `check.js` (lane trust lives there).
- Value 11: `scripts/lanes/plan.js` `makePlan` (pure; takes the selected names); its callers read git:
  `scripts/lanes/check.js` lines 80 and 86, `scripts/lanes/unapproved.js` line 36, `scripts/ship/merge-gate.js` line
  158.
- Value 12: new `scripts/lanes/pool.js` (runner.js is 95 lines, check.js 171); `check.js` `lanes()`, `runner.js`,
  `cache.js` `runFileCachedLane`, `slowest.js` + `file-times.js` (per-file JSON events), `merge-gate.js` lane loop.
- Value 13: `scripts/ship/pr-checks.js` `refusal`, `report` (callers `merge.js` lines 70-71, `ship.js` line 131,
  `dev-release.js` lines 99-106 and 141).
- Docs: `docs/checks.md` lines 12-13 (reuse is same-HEAD only today).
- Old tests that change (`ship-merge-fixes.test.js`, whose fixture saves with `save({ trust }, ...)` and no root):
  "a head changing only the version files reuses its parent's green lane A" (line 35: the fixture saves with root);
  "a hand edit reuses nothing" (42) and "a saved green check of another sha ... never reused" (49) still pass but no
  longer test the rule: rewritten with root; "a pending PR check is never merged over ... required or not" (56:
  only the required case refuses). Re-read: `setup-install-part3.test.js` lines 144-157 (#229 version-only reuse),
  `phase5b2.test.js` line 84 (a pending check with no required list now merges). Survive: `journeys/tree-reuse.test.js`,
  `train-skips-green-lanes.test.js`, `journeys/slowest.test.js` (the reporter gains fields, keeps times).
- Lanes: ship, unit (lanes/), lib, install; `file-times.js` is a lane script.
- In flight: #434 (lanes by glob, reuse green) and #612 part 5 (ship reuses) touch the same ground: they build on
  `laneKey`, never a second store.

## Test plan

- Value 10: lanes A and B green on sha 1; sha 2 changes a B file: check, ship and the gate run B only, print "reused
  green A of <sha 1>", save sha 2 with both. A version-only commit reuses every lane; a version bump plus a `scripts`
  edit in package.json reruns; a lock-file change reruns every planned lane; a non-string `version` is hashed as is.
- Value 10, never reused: a fallback-selected lane with unchanged files; a `failCount`-only or `timeoutMinutes`-only
  change; a lane red on sha 4 with the same key voids sha 1's green; a changed tracked `.env.test`; a link retargeted;
  another `env.pass`, Node major or platform; an old entry without `laneKey`; `--all`, `--lane`, a dirty tree; a lane
  whose files change during the run (nothing saved); a gate entry saved by the gate is reused by the next gate.
- Value 10: `local-check` and the screenshot lane run on a new tree with every lane reused; a reused row is
  `skipped` "reused green of <sha>"; the gate refuses a reused lane whose approval was revoked.
- Value 10, github: a `pull_request` run never writes greens; an artifact from a `pull_request` run, another branch
  or another workflow is ignored ("no reuse on CI"); no artifact: every lane runs; a base-run artifact reuses a lane
  with an equal key.
- Value 11: lane B's command changed runs B only (after approval) and reuses A; a new lane C runs C only; `env.pass`,
  `fallbackLane`, `prGate.localCheck`, `runtime.docsMap` or an unknown key runs every lane; `prGate.status` alone runs
  every lane through the empty-plan rule, none reused; an unparsable base or head config runs every lane; a behind PR
  does not see the base's own lane change as its own (merge-base); the gate runs the base's command for a changed name.
- Value 12: two `node --test` lanes run as one worker, a shared file once (a fake reporter count); a failing file
  reds only its lanes; a file in two lanes reds both; a file that never reports is red; pool exit 1 with every file
  passing reds every lane; an empty or partial results file reds every lane; a lane past its own `timeoutMinutes` is
  red while a longer lane stays green; a lock timeout reds that lane alone; an `executable` (config) lane runs after
  the pool; a head with `&&` never pools; an unapproved lane is red and its own files do not run; a pooled test that
  prints its env finds no results path; abort marks every pooled lane stopped and leaves no worker, lock or folder;
  heavySlots and the affinity mask are those of today; the record has one row per lane.
- Value 13: pending non-required + required green merges (local and github, fake clock: not waited for); pending
  required refuses; `[pass, pending]` of one required name refuses; a spoof job with a required name and the real one
  pending refuses; missing required refuses; no required checks + a pending check merges after the local gate; a red
  generated run outside the list merges (local, github, fallback), a red check of another workflow is refused; a fallback PR with a pending required
  check refuses; `settled` returns once the required names are done though a non-required one is pending (fake clock).

## Known limits

A lane's `files` is the declaration of what it depends on: a helper changed outside every lane's `files`, or a base
moved between ship and merge, is not seen by a reused lane (the trust `behindPlan` already gives); doctor lists
test-required repository files that no lane lists. A project with CI but no `requiredChecks` merges over a running CI
(owner 03-12; it reverses story #82's lesson there); doctor warns when workflows exist and the list is empty. A check
that turns red after the last read of value 6 is not seen. The first run after this ships reuses nothing (new keys).

## Status

03-12: values 10-13 written from the owner's decisions; review round 1 (spec 12, security 23) settled; tests and
build in 9c-a after values 1-6. Value 13 tests first: d57eed5.
#651 (values 10 and 11, local greens only; no CI artifact reader) tests first: the commit "Tests first: #651".
04-12: local per-lane keys and partial green saves implemented for check, ship and the merge gate, with config-aware
selection and version normalization. The github artifact route of value 10 remains unbuilt; values 12 and 13 are unchanged.
04-12 review fixes: all-lane config changes force execution, plugin metadata is included in normalized manifest keys,
and gitlinks count by index id. Forced lanes reuse only an identical full source with version strings blanked,
including whole-sha and behind gate paths. Diff reuse saves
no key for unrun content; changed gate content saves nothing without adding a refusal. Guard tests cover one behaviour
each and explicitly skip unavailable symlinks.
