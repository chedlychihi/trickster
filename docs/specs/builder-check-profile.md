<!-- template: spec v3 -->
# The builder's own check follows the work profile (#863)

Owner Q&A 09-12 (answers fixed). Draft: no tests, no code yet. Problem: a builder runs only its related tests, so CI goes
red from lanes it never ran (PR 383 needed two extra 20 minute cycles: a unit-lane budget test and a Linux-only test).
Builds on `work-profiles.md` (#813), `replay-red-lane.md` (#837) and `check-profiles.md`. Route: normal (no gate changes).

## Spec values

1. **The builder runs the touched lanes in full before it reports DONE** (profiles `normal`, `turbo`, `night`), not only
   its related tests. The related tests still run first while building (the fast loop); the touched lanes run once, at
   the end, after the last code commit.
2. **One knob per work profile: `work.profiles.<name>.builderCheck`**, enum `related | touched | all`:
   - `related`: today's rule, only the affected test files.
   - `touched`: every lane the branch's changed files select, each over its whole file list.
   - `all`: every lane (the release run; no cache).
3. **Defaults** (in `scripts/lib/config-work.js` `DEFAULTS`): `light` = `related` (a gaming PC keeps its load),
   `normal` = `touched`, `turbo` = `touched`, `night` = `touched`. The spec decides `night` = `touched`, not `all`:
   a night run is unattended and CI still runs every lane of the PR; `touched` finds the lanes a builder can break
   while `all` adds only lanes no file of the branch selects, at the cost of a full suite per builder at `heavySlots`.
   An owner who wants `all` sets it for `night` in `trickster.config.json`. The knob is optional: a config without it
   reads the default (no migration step).
4. **The command the card prints: `trickster check --touched`** (new option of `trickster check`; with `all` the card
   prints `trickster check --all --no-post`; with `related` it prints today's line). `--touched` plans the lanes with
   `changedFiles` and `makePlan` exactly as the PR's CI does (`scripts/lanes/plan.js`), keeps the configured fallback
   lane for a file no lane covers, plans no lane for a docs-only branch ("no lane touched": nothing to run), runs the
   lanes through the same approval, timeout and replay paths, and never posts a status, writes no profile line, audit
   or secret scan (those stay the ship's). It is the builder's one allowed `trickster check` form; the bare and
   `--light` forms stay forbidden to builders (job card, rule `no-shortcuts`).
5. **A red touched lane is the builder's to fix.** The builder fixes it (the red-test rule of the builder applies:
   reproduce, one hypothesis, one change, one rerun; stop after 3 failed fixes and report each result). The builder
   never reports DONE with a red touched lane: after 3 failed fixes the status is DONE_WITH_CONCERNS or BLOCKED, never DONE.
6. **A lane also red on main is named, not fixed.** The replay (#837, `check.replayRedOnBase`) passes such a lane with
   the note `<lane>: already red on main (base <sha9>)`. The builder copies that line into the report ("not its fault:
   <lane>, red on base <sha9>") and may report DONE. A red the replay did not decide (`replay on main inconclusive`)
   stays red and counts as the builder's.
7. **The proof list names it.** The report's list (`rule:no-shortcuts`) gets one line, ticked with the result:
   `[x] touched lanes: unit 212/212, journeys 40/40` or `[x] touched lanes: none (docs only)`; a `related` profile writes
   `[x] touched lanes: not required by profile light`.
8. **Where the profile is read.** At card time, by the orchestrator, from the clone's current work profile
   (`workflow-mode.js` `profileName`, merged through `withDefaults`). The card prints the value and command, so a
   builder never reads config. A profile change mid-batch applies to cards written after it.
9. **Other builders and fixers.** The `ci-fixer`, `pr-shipper` and the codex job card keep their rules; the codex job
   prompt takes the same card line because it reads the same card. The test-writer keeps "only your affected files".
10. **No time limit change.** The builder's 40 minute cap counts the touched run; a lane that cannot finish in it is
    reported ("touched lanes: unit not finished") and is a DONE_WITH_CONCERNS.

## Touches

- `scripts/lib/config-work.js`: the `builderCheck` enum in `knobs`, the default in each profile of `DEFAULTS`.
- `scripts/lanes/check.js`: the `--touched` option (exclusive with `--all`, `--lane`, `--light`; implies no post).
- `scripts/lanes/plan.js`: `makePlan`/`checkPlan` take `touched` (docs-only gives no lanes, as `light` does today).
- `scripts/story/cards.js`: the card carries the `builderCheck` value and the command line (new placeholder).
- `skills/orchestrate/job-card.md`: step 4 prints the placeholder instead of the fixed "only the affected test files".
- `agents/builder.md`: step 4 and the red rule (values 1, 5, 6); `skills/codex/codex-prompt-rules.md`: the same line.
- `skills/feature-build/SKILL.md` and `rules/feature-spec.md` (line "locally only the affected tests"): name the profile.
- `CLAUDE.md` "Checks and CI minutes": "While building (agents too): the affected test files only" becomes the profile's value.
- `rules/no-shortcuts.md`: the proof-list line of value 7. `docs/checks.md`: `--touched` and the knob; `docs/specs/work-profiles.md`: the table gets the column.
- A change fragment `docs/changes/863-builder-check-profile.md`.
- Tests: `test/unit/work-profiles*.test.js` (defaults and schema), `test/unit/check-touched.test.js` (new, in the unit lane's `files`),
  `test/unit/job-card-builder-check.test.js` (new, same lane).
- Not touched: the merge gate, the replay code, `trickster ship`, the CI workflow, the approval rule.

## Alternatives and non-goals

- A builder runs `trickster check --light`: rejected, it posts a status, runs the profile line, audit and secret scan,
  and is the ship's own step.
- The builder runs `npm test` always: rejected, too slow on a shared machine (agent trap `shared machine`); `all` is the
  opt-in for that.
- One global switch instead of a per-profile knob: rejected by the owner (light must stay cheap).
- A lane the builder cannot run (Linux-only on Windows): not solved here; CI still catches it, and the report names it.
  A later story may add a Linux run to the builder's check.
- Non-goals: a change to which lanes CI runs, to the replay rule, to the ship's check, or a time budget per lane.

## Design probe

Uncovered: a lane that only fails on the other OS (the Linux-only test of PR 383) still reaches CI; this spec catches the unit-lane budget kind only.
General form: the proof a builder owes before DONE is a profile setting: the same lane selection CI makes, run in the builder's tree, by profile.
Wins: red CI cycles from lanes the builder never ran (two 20 minute cycles on PR 383) are found in the builder's own run.
Cost: about +40 lines (one option, one enum, one card line) and 3 doc lines; builder runtime grows by the touched lanes.
Changeability: `builderCheck` is one knob read at card time; a later `ci` value or a per-lane list adds a value, not a path.

## Rollout

- No migration step: the key is optional and every profile has a default. `trickster.config.json` here does not need it.
- Ship order: one PR. The card line and the option arrive together; an older card with the fixed text still works.
- Owner action: none. To opt out on a PC: `work.profiles.normal.builderCheck: "related"`.

## Contract

- `work.profiles.<name>.builderCheck`: `related | touched | all`, default per value 3; any other value fails the config
  schema with a line naming the key.
- `trickster check --touched [--story <id>]`: exit 0 when every planned lane is green (a replayed-red lane counts green
  with its note) or no lane is planned; exit 1 on a red lane; exit 2 for a bad option combination. Prints each lane
  as `check` does, and `touched lanes: none` for a docs-only branch.
- The card prints one `Before you finish` line per value: `related` (today's text), `touched` (the command and "fix a
  red lane; never DONE red; a lane red on main is named"), `all` (`--all --no-post`).

## Test plan

Each test is marked lasting (kept as the feature's own regression) or transitional (a rollout check, removed once the
default is settled), per owner rule #869.

1. Defaults and schema: `withDefaults({})` gives light `related`, normal `touched`, turbo `touched`, night `touched`;
   a file value `all` is read; `"x"` is a schema error naming `work.profiles.normal.builderCheck`. Lasting.
2. `makePlan(..., { touched: true })`: a changed file of the unit lane plans that lane; a docs-only list plans none;
   a file no lane covers plans the fallback lane. Lasting.
3. `check --touched` on a temp repo (spaces and non-ASCII letters in the path): runs the planned lanes, posts nothing,
   returns 1 on a red lane, 0 on green; `--touched --all` is refused. Lasting.
4. A red lane that is also red on the base prints `already red on main` and exits 0 (reuses the #837 fixture). Lasting.
5. The card for each profile prints the right line and command (`related` has no `trickster check`); the placeholder is
   replaced in every card kind (builder, codex). Lasting.
6. The doc lines (builder.md, job-card.md, CLAUDE.md) name `builderCheck`: a text check that no card still says
   "only the affected test files" without the profile condition. Transitional (removed after the wording is stable).

## Status

Spec drafted 09-12 from the owner's answers; not built. Next: spec review, then the test-writer's tests-first commit.
