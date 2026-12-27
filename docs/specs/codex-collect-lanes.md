<!-- template: spec -->
# Codex collect runs the job's own lanes (#639)

Owner decisions, 03-12. On the night of 03-12, `trickster codex collect` refused every correct Codex job (#443, #445,
#448), so each was committed by hand. A hand-collected job leaves its record `done`, which blocks the story's next
run, and it writes no `tests-written` fact, so `check` and `merge` then refuse the branch. Root causes, read in code:

- `lanes()` (`scripts/codex/collect.js`) takes the lane list from the checkout running collect (`context(root)`),
  but runs it in the stage clone at the job's base. Main's newer lane list names test files the stage lacks, so the
  head approval's tracked-path rule (`scripts/lanes/approval.js` `pathProblem`) refuses: "Lane ship: unapproved".
  `trickster check` reads the branch's own config, so it passes on the same branch.
- The tests-first stage runs only the test files named in the config's lanes. A job may not edit
  `trickster.config.json`, so its new test files never run there, every lane is green, and collect refuses
  with "Tests-first stage must fail before implementation".

## Spec values

1. **The job's own lanes.** Both lane stages of collect read the lanes (and extension lanes) from the stage clone's
   `trickster.config.json`, exactly as `check` reads the branch's: the same `refusal()` against the same trust dir,
   with the stage as `root`. A config the stage cannot parse refuses, named. Every approval rule stays: an approved
   runner and flags, and test files that are tracked `test/**/*.test.js` paths, never links.
2. **Red stage: the job's test files.** The tests-first stage runs the test files the tests-only patch adds or
   changes, with the runner and flags of an approved lane whose command is `<runner> --test ...` (the first such
   lane in config order). At least one of those tests must fail (`failCount > 0`, or a red exit when the lane has no
   `failCount` regex). None failing refuses, naming the files. A tests-only patch with no `*.test.js` file refuses.
3. **Green stage adds the job's test files.** After the implementation, collect runs the stage's lanes and, with the
   same approved runner, the job's test files; both must pass. New test files still need a lane entry later (the
   lane-registration test says so); collect does not edit the config.
   One exception (#1283, `codex-collect-fixes.md` value 1): a red of test files a later part will build does not stop
   the collect; they are printed by name and the build never ships by itself.
4. On success collect records `tests-written` (branch, full commit sha of the `Tests first:` commit, failing count)
   as today, and the job becomes `collected`. Nothing else changes: the sandbox, the locks, `sameTree`, the heavy slot.

## Test plan

`test/codex-collect-lanes.test.js` (fake codex, never the real one):
- main's lane names a test file the job's base lacks: collect runs the stage's own lane list and collects;
- a job whose new test file is not in any lane: the red stage runs it, sees it fail, and collects; the
  `tests-written` fact names the full sha of the `Tests first:` commit;
- the job's new test passes before the code: refused "must fail", naming the file;
- an unapproved runner or flags in the stage's config: refused unapproved, nothing run;
- a test path that is a link or outside `test/`: refused;
- the job's new test still fails after the code: refused, nothing committed.

## Status

Specced 03-12 from the owner's Q&A. Built (#639). A tree with no `<runner> --test --test-timeout=N` lane refuses; a
job test file a lane already names runs only with that lane in the green stage. Next: #445 part 2a is collected the
normal way.
