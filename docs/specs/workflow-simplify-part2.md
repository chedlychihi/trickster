<!-- template: spec -->
# Feature spec: workflow simplification, fixes 5-8 (story #438)

Part 2 of [workflow-simplify](workflow-simplify.md) (kept apart: the 260-line limit). Same story, same PR, same
conventions: current code, new behaviour, Spec values, Migration (config format 8, step `to: 8`), Test plan, Safety.

## Fix 5: lanes, checks, runs

Current code:
- `trickster.config.json` lanes list each test file twice, in `command` and `files` (lines 17-39, the docs lane): two
  stories that add a test change the same lines and conflict.
- `scripts/lanes/plan.js:54-63` `makePlan`; `cache.js:57-106` `fileBase`, `testParts`; `approval.js:36-79` (the
  command hash and the tracked-file check); `check.js:112-125` saves the green by head sha; `scripts/git-guard.js`
  pre-commit runs only the secret scan.
- `skills/orchestrate/notice.md:36` (a `qa-runner` runs `check --light` before reviewers, `faster-stories.md` decision 1);
  `scripts/lib/runs.js:21-30` `appendRun` has no red lanes in its row.
- Same-sha reuse and picked lanes are [faster-stories-part5](faster-stories-part5.md) Spec values 6-7: not repeated.

New behaviour:
- Lane key `testGlob` (string or list): the lane's test files are the `git ls-files` matches, run as `<command>
  <files>`; a lane's `files` includes it. A new test file needs no config edit. This repo moves its tests into
  `test/<lane>/` (`test/journeys/` and `test/helpers/` stay) and drops the file lists.
- Text and doc lint run in `pre-commit` after the secret scan, on staged files only: the 260-line limit (`.js`, `.md`
  under `docs/`) and the doc template marker, by the functions the docs lane uses (`cheap-gates.js`): one source.
- Tree reuse: `Status.save` also stores `tree` (`HEAD^{tree}`). A check whose head differs but whose tree equals a saved
  green's reuses it and writes the green for the new head, so the review gate's full-sha lookup passes. This changes part
  5 Spec value 7 only here: a tree reuse writes the head alias and nothing else.
- The builder runs `trickster check --light --story <id>` itself and reports `check: GREEN <sha9>`; the qa-runner hop
  leaves `notice.md:36` and `builder.md`. `review-gate.js` still refuses a reviewer start with no green at the head.
- `runs.jsonl` rows gain `red: [{ lane, test }]`.

Spec values:
1. `testGlob`: relative, `**`, `*`, `?` only; no link and no path outside the repository; tracked files only (`git ls-files
   -z`), sorted; over 400 files refused.
2. Approval hashes the command plus the glob text. A new tracked file in the glob needs no new approval, as a file added
   to an approved list needs none today; an untracked file or a link never runs (`pathProblem`, unchanged).
3. Pre-commit lint budget 3 s; over it the commit goes on with `lint skipped: time`. The lint is not a safety gate; the
   secret scan and the guarded-branch check run first and are never skipped.
4. Tree reuse needs a clean tree, no `--lane`, the same lane set and fingerprints. `red` holds at most 10 rows, `test` at
   most 200 characters.

Migration (`to: 8`, `config(raw)`): a lane whose `command` and `files` list the test paths of one folder becomes a
`testGlob` of it; any other lane is left and a notice names it. This repo's config migrates in the same PR.

Test plan:
- `test/lane-glob.test.js`: tracked files only; an untracked file and a link not run; a new file runs with no edit; the
  approval holds after a file is added.
- `test/git-guard-lint.test.js`: a 261-line staged `.js` refused; the secret scan still runs first and refuses.
- `test/journeys/tree-reuse.test.js`: amend then rebase: `reused (tree)` and a green at the new head; one changed byte:
  no reuse.
- `test/runs-red.test.js`: a red check writes `red`; `test/faster-stories-rules.test.js`: no qa-runner hop in notice.md.

Safety: the secret scan, the guarded-branch refusals, the pinned-copy SHA check and the merge gate are untouched; the
merge gate still runs whole lanes.

## Fix 6: the small route by default

Current code: `scripts/story/route.js:12` routes `tiny | normal | risky`; `normal` runs test-writer, builder and
reviewers (`skills/orchestrate/notice.md`); `scripts/lib/config-router.js:7-8` the risky paths.

New behaviour:
- `normal` becomes the small route: one `builder` writes the failing tests (first commit `Tests first: ...`, verified
  failing) and then the code; one `card-reviewer` reviews. No test-writer, spec-reviewer or security-reviewer.
- `risky` keeps the full chain: spec pass by `security-reviewer` and `isolation-reviewer`, `test-writer`, `builder`,
  `card-reviewer`, `security-reviewer`. `tiny` is unchanged.
- Risky triggers: the existing ones plus `scripts/hooks/**`, `scripts/git-guard.js`, `scripts/lib/process-start.js`,
  `scripts/lanes/approval*.js`, `hooks/**`, and any card that starts a process.
- The tests-first gate is unchanged: the builder's stop hook (`scripts/hooks/agents-status.js`) writes `tests-written`
  only when the `Tests first:` commit is the branch's first and its tests fail at that sha (`failing-tests.js`).

Spec values: route names stay; a story with no route is `normal`; 1 reviewer on `normal`, rounds capped at 2
(`round-cap.js`); `DEFAULTS.riskyPaths` gains the five paths.

Migration: stories keep their route; an open `normal` story already on the full chain finishes on it (read from its
facts).

Test plan: `test/work-router.test.js`: the five paths route risky, `scripts/story/**` is normal.
`test/journeys/small-route.test.js`: a normal brief names one builder and one reviewer; a builder stop with no
failing-first commit records no `tests-written`; a risky brief names the full chain.

Safety: the tests-first gate keeps its fact and check; a builder cannot write the fact itself (`fact-guard.js`). Hooks,
gates and process starts stay on the full chain.

## Fix 7: a smaller state model

Current code: `scripts/story/stages.js:6-17` ten stored stages plus extension stages (`stagesOf`); `stageLog` (dashboard
`board-card.js:21`, `lifecycle.js:15`, `panel-log.js`); `sync.js:100-125` moves a stage by fact kind (`stageRule`),
`forced` facts, `factsDecided`; `check-invariants.js` and `stage-repair.js` repair drift.

New behaviour:
- Stored: id, title, kind, details, doneWhen, steps, parent, after, `link {branch, pr}`, route, size, tag, `needs`,
  `hold` (a flag with a one-line reason), `inbox` (a flag), `resolution` (a story with no PR).
- Derived by `stageOf(item, view)`, never written: `inbox` | `hold` (flags) | `done` (a resolution, or the PR merged) |
  `merge` (PR open) | `doing` (a branch ahead of base, no PR) | `todo`. `needs` groups as today (`groupOf`). `view` is
  the branch heads and PR states `story watch` writes to `<state>/view.json`; a view over 10 minutes old shows its age.
- Dropped: `stage`, `stageLog`, `factsDecided`, `closedBy`, `merge`, `readyAt` (derived from `after`), `agentAt`, the
  `forced` fact for a stage, `stage-repair.js`. The dashboard's lifecycle reads fact times.
- Stage extensions become labels shown while their `after` stage holds and their fact is absent; none changes a stage.

Spec values:
1. `stageOf` order: flags, `done`, `merge`, `doing`, `todo`. Derived stages: `todo | doing | merge | done`. The old
   `spec`, `tests`, `building`, `checks`, `look` become display words from the latest fact.
2. A `view.json` read failure shows the last known stage with `?`; nothing is written.
3. `story set <id> --stage` is removed; `story hold <id> "<why>"` and `story resume <id>` set the flag.

Migration (`to: 8`): `inbox` and `hold` become flags, `done` a resolution when none exists, other values are dropped;
`stageLog` goes to `<state>/stage-log.jsonl` (kept 30 days); an extension whose `after` is a removed name maps to its
derived stage (printed); backup `stories.json.before-state.bak`. This repo's data migrates with the step.

Test plan:
- `test/journeys/derived-stage.test.js`: no branch todo; branch ahead doing; open PR merge; merged PR done; flags win;
  `needs` keeps the stage; a stale view shows its age.
- migration test: each old stage maps; a story with two forced facts loses no field; a second run is a no-op.
- grep test: no `item.stage =` and no `stageLog` write in `scripts/`.

Safety: the merge gate and `merged` facts read GitHub's PR state; the tests-first gate reads facts. No hook check
(`protected`, `--no-verify`, the secret scan, the pinned SHA) reads a stage.

## Fix 8: scope lock, session start

Current code: the batch is `list.batch { name, ids, goal }` (`scripts/story/cli-cards.js:5`, `orchestrate.js` `batchLine`,
`checkpoint.js:27`); `story idea` (`cli-inbox.js:40`, `inbox.js:7`) writes an Inbox idea the sweep and board show at once;
`skills/orchestrate/SKILL.md` "Session start" (lines 12-40) runs many steps.

New behaviour:
- While `list.batch` is open, `story idea` writes an Inbox idea with `hidden: true` (not on the board, not in the sweep or
  a cap) until `story batch done`, which clears it and prints the count. An idea never changes a batch story or its
  order. `story add` refuses: `Batch open: new work goes through story idea`. Exception: a reviewer's must-fix idea for a
  batch story attaches to that story (Fix 3).
- `story batch done` replaces `batch clear` in the flow; `clear` stays as an alias that refuses while a batch story is
  neither Done nor waiting on the owner, as `--batch-done` does.
- Session start: the skill reads the saved hand-off or checkpoint, prints it in at most 12 lines, asks ONE question
  (`Continue the batch, start a new batch, or look at the Inbox?`, at most 3 options) and goes on the answer. Doctor,
  sync and the dashboard start stay silent steps; the improvements list and issue intake move to Batch done.

Spec values: `hidden` is set only by the CLI while a batch is open; the dashboard's Add-idea box says `kept for after the
batch`; the hand-off keeps its `Milestones this session` and `Next` lines.

Migration: none (`hidden` is optional).

Test plan: `test/journeys/scope-lock.test.js`: with a batch, `story idea` writes a hidden item, the sweep omits it, `story
add` refuses, `batch done` shows it and prints the count; with no batch an idea is visible. `test/orchestrate-skill.test.js`:
SKILL.md names the hand-off, the one question and go.

Safety: nothing gated changes; the lock only defers new work.

## Status

Spec draft (02-12, story #438; owner decisions 1-8; no spec review round yet).
