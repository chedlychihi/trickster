<!-- template: spec -->
# Feature spec: one run per tree (story #445, part a of #441)

Part of `docs/specs/ci-route.md` (that file is at its size limit; this one holds values 10-13, their Touches and
tests). Owner 02-12/03-12. Both routes (`prGate.ci` local and github). Built in 9c-a; value 13 changes the wait of
ci-route values 4 and 6.

## Spec values

10. **One green run per tree**: `check`, ship's check and the merge gate reuse green lanes per lane, never all or
    nothing. A planned lane is reused when a saved green of this clone (`checks.json`, within `state.retentionDays`)
    ran it with the same fingerprint (command, files, testGlob) and the same content of its files in the checkout the
    lanes would run on: the head, or its temp merge with origin/<base> when behind. Only the other lanes run; the line
    is "reused green <lanes> of <sha>; running <lanes>". The new sha is saved with every lane, reused and run.
    - The version-only commit is no longer a special case: for this content match the `version` field of the version
      files (`VERSION_FILES`) is read as blank. A hand edit elsewhere re-runs only the lanes whose files it changed.
    - A lane with no `files` is reused only from a green of the same tree (`reusableTree`, as today).
    - Reuse: `Status.greenLanes` with `root` (#399 content), `reusableTree`, `versionParent`/`greenTwin` (folded in),
      the train's `behindPlan`; `lane-cache.json` stays the per-file layer below it (#375).
    - Security: never a red (a red sha is invalidated; only greens are saved); never a lane unapproved now (approval
      before reuse, as today); never on another base (content is read in the merged checkout); never across a
      different `env.pass` or Node major (both saved in the entry; another value reuses nothing); never with `--all`,
      a dirty tree or `--lane`.
11. **Green reuse per lane on a config change**: a changed `trickster.config.json` no longer selects the fallback
    lane. It selects the lanes whose own entry (`lanes[]` or a lane extension, compared as JSON with the base's) is
    new or differs; a change to `env.pass` or `fallbackLane` selects every lane; any other key selects none. Files
    the change also touches select their lanes as before. A head config that does not parse selects every lane.
    - Reuse: the lane fingerprint of `status.js` (value 10 then reuses every unchanged lane); `makePlan`.
    - Security: a lane whose command changed needs approval again and never reuses; the merge gate still runs the
      BASE's config (value 4 sends a config change to `localGate` on github); a lane whose `files` list names
      `trickster.config.json` still runs on any change of it.
12. **One pool**: the planned lanes whose command is `node --test <flags> <files>` (`testParts`) with the same flags
    run as ONE `node --test` (one worker, one node worker pool): the files their per-file cache (#375) left to run,
    each file once. Lanes with another command, `executable`, `input`, `failCount` or `lock: false` run alone, after
    the pool, as today. heavySlots, the CPU affinity mask, the load factor and node's own concurrency are unchanged.
    - Split back per lane: the file-times reporter also writes each file's pass/fail and end time. A lane is red when
      any of its files failed or never reported (a crash, the pool killed), else green; its seconds are its last
      file's end from the pool start; its output is its own files' lines. A file in two lanes counts for both.
    - Timeouts: the pool is killed at the largest pooled `timeoutMinutes`; a lane whose files were not all done by
      its own `timeoutMinutes` is red "timeout after <n> min", even when the pool ran on.
    - The pool holds every pooled lane's lock (`acquireLane`, by name order). Each lane is approved before the pool;
      an unapproved lane is red and its files run only if another approved lane lists them. Ship's fail-fast leaves
      the lanes after a red pool unrun. The check record, dashboard rows and `lane-cache.json` stay per lane.
    - Reuse: `runner.js` `runLane`/`attempt`, `slowest.js` `timesSetup` and `file-times.js`, `cache.js`
      `runFileCachedLane`, `failing-tests.js`.
    - Security: a file that did not report is never green; a lane is never green from a file it does not list; the
      pool runs only approved lanes' files, with the scrubbed environment of today.
13. **Merge waits only on required checks**: a pending check not in the base's `prGate.requiredChecks` no longer
    refuses `merge`, the train or the dev channel; it prints "PR check <name>: pending (not required)". A pending,
    missing or red required check still refuses. No check required: nothing is waited for and the local merge gate
    decides (the local route, where a red non-required check does not refuse, as today; a github fallback PR of value
    4, where a red check of any kind still refuses). On github the wait (value 6) ends when every REQUIRED check is
    done; a red non-required check already reported still refuses there (value 4), a pending one is not waited for.
    - Reuse: `prGate.requiredChecks` and `refusal` (`pr-checks.js`; callers `merge.js` `ready`, `dev-release.js`).
    - Security: the list is the base's config, never the PR's; names match exactly, with value 4's spoofing rules
      on github; a required check never reported is "missing", never green.

## Touches

Grep 03-12 against origin/main.

- Value 10: `scripts/lanes/check.js` `runCheck` (`Status.reusable`/`reusableTree` all-or-nothing, line 101),
  `scripts/ship/status.js` `greenLanes`/`reusable`/`save` (the entry gains `pass` and the Node major),
  `scripts/ship/merge-gate.js` `runGate` (`versionParent`, `greenTwin`, `Status.reusable`), `scripts/ship/ship.js`
  (calls `runCheck`).
- Value 11: `scripts/lanes/plan.js` `makePlan` (a config change today falls to `fallbackLane`), reads the base's config
  through `git show origin/<base>:trickster.config.json`.
- Value 12: `scripts/lanes/check.js` `lanes()` (the per-lane loop), `scripts/lanes/runner.js` `runLane`/`attempt`,
  `scripts/lanes/cache.js` `runFileCachedLane`, `scripts/lanes/slowest.js` + `file-times.js`, `merge-gate.js` (its
  lane loop).
  `runner.js` is 95 lines and `check.js` 171: the pool goes in a new `scripts/lanes/pool.js`.
- Value 13: `scripts/ship/pr-checks.js` `refusal` (callers `merge.js` `ready` line 71, `dev-release.js` line 141).
- Old tests that change: `ship-merge-fixes.test.js` "a pending PR check is never merged over: refused with no required
  checks, with the check required or not" (value 13: only the required case still refuses); "a head changing the
  version files and another file (a hand edit) reuses nothing: every lane runs" and "a saved green check of another
  sha than the version head's parent is never reused" (value 10: lanes with the same content reuse). Survive:
  `phase5b2.test.js` (its pending check is required), `journeys/tree-reuse.test.js`, `train-skips-green-lanes.test.js`,
  `journeys/slowest.test.js` (the reporter gains fields, keeps times).
- Lanes: ship, unit (lanes/), lib; `file-times.js` is a lane script.

## Test plan

- Value 10: lanes A and B green on sha 1; sha 2 changes a B file only: `check`, ship and the merge gate run B only,
  print "reused green A of <sha 1>", save sha 2 with A and B. A version-only commit reuses every lane; the version
  files and another file re-run only that file's lanes. Never reused: a lane red on sha 1, a lane whose command was
  re-approved differently, a behind PR whose temp merge changes a lane's files, another `env.pass` or Node major,
  `--all`, a dirty tree, a lane without `files` on another tree.
- Value 11: a config change to lane B's command runs B only (after approval) and reuses A; a new lane C runs C only;
  a change to `env.pass` or `fallbackLane` runs every lane; a change to `prGate` alone runs none; an unparsable head
  config runs every lane; the merge gate still runs the base's lane commands.
- Value 12: two `node --test` lanes run as one worker with each shared file once (a fake reporter count); a failing
  file makes only its lanes red; a file in two lanes reds both; a file that never reports (killed) is red; a lane
  past its own `timeoutMinutes` is red "timeout after <n> min" while a longer lane stays green; an `executable` lane
  runs alone after the pool; an unapproved lane is red and its own files do not run; the heavy slot count and the
  affinity mask are those of today; the check record has one row per lane.
- Value 13: pending non-required + required green merges (local and github, fake clock: no wait for it); pending
  required refuses; missing required refuses; no required checks + a pending check merges after the local gate; a
  red non-required check: merges on local, refused on github and on a github fallback PR; the dev channel follows
  the same rule.

## Status

03-12: values 10-13 written from the owner's decisions; not yet spec-reviewed; tests and build in 9c-a after values 1-6.
