<!-- template: spec v3 -->
# The builder's own check follows the work profile (#863)

Owner Q&A 09-12 (answers fixed). Draft: no tests, no code yet. Problem: a builder runs only its related tests, so CI goes
red from lanes it never ran (PR 383 needed two extra 20 minute cycles: a unit-lane budget test and a Linux-only test).
Builds on `work-profiles.md` (#813), `replay-red-lane.md` (#837) and `check-profiles.md`. Route: normal (no gate changes).

## Spec values

1. **With `builderCheck: touched`, the builder runs the touched lanes in full before it reports DONE**, not only
   its related tests. The related tests still run first while building (the fast loop); the touched lanes run once, at
   the end, after the last code commit.
2. **One knob per work profile: `work.profiles.<name>.builderCheck`**, enum `new | none | related | touched | all`:
   - `new` (#973 A): only the test files the branch added or changed, with a green check at the branch head; an unapproved runner never counts green.
   - `none` (#973 A): no run; built needs only the commit at the branch head. Both new values act as `touched` unless the base's `prGate.ci` is `github`.
   - `related`: today's rule, only the affected test files.
   - `touched`: every lane the branch's changed files select, each over its whole file list.
   - `all`: every lane (the release run; no cache).
3. **Defaults** (#973 A, in `scripts/lib/config-work.js` `DEFAULTS`): `light`, `normal`, `turbo` = `new`, `night` = `related`.
   An owner who wants `touched` or `all` sets it per profile in `trickster.config.json`. The knob is optional: a config without it
   reads the default (no migration step).
   Where `touched` and `all` run (#956): `work.profiles.<name>.builderCheckOn` is `pc` (default in every profile) or `github`; `new` runs on the PC.
   `trickster work --checks github|pc|default` overrides it for the clone; `work` prints the source. GitHub requires
   the base's `prGate.ci: "github"`, otherwise a line explains the PC fallback. `related` runs no larger check anywhere.
4. **The command the card prints: `trickster check --no-post --story <id>`**, CI's own form; no new option. With `new` it runs only branch-added or changed tests on the PC; `none` prints no command. With `touched` it plans
   the lanes from the changed files as the PR's CI does (`scripts/lanes/plan.js` `checkPlan`: the fallback lane is
   blanked, a docs-only branch plans the `docs` lane that covers `docs/**`, an empty plan runs every lane), posts no
   status and saves no reusable lane green (`remember` is off under `--no-post`). With `all` the card prints `trickster check --all
   --no-post`; with `related` it prints today's line. **One form for builders:** the card's command is the only
   `trickster check` a builder runs; `check --light` and the bare form stay forbidden (`agents/builder.md` line 32 and
   `job-card.md` line 54 are made to say so). With `touched` or `all` on GitHub it pushes the clean story branch, opens a draft and waits
   3 to 8 minutes (at most 9) for the required PR run at that commit; `--all` uses GitHub's plan. `--here` uses the PC
   once. Ship takes the draft without a second run when the commit and labels stay. The affected tests run on the PC
   first in both settings; with GitHub on, those are the only tests on Windows before merge. See `builder-check-on-github.md`.
5. **A red touched lane is the builder's to fix.** The builder fixes it (the red-test rule of the builder applies:
   reproduce, one hypothesis, one change, one rerun; stop after 3 failed fixes and report each result). The builder
   never reports DONE with a red touched lane: after 3 failed fixes the status is DONE_WITH_CONCERNS or BLOCKED, never DONE.
6. **A lane also red on main is named, not fixed.** The replay (#837, `check.replayRedOnBase`) passes such a lane with
   the note `<lane>: already red on main (base <sha9>)`. The builder copies that line into the report ("not its fault:
   <lane>, red on base <sha9>"), lists the failing test NAMES, and may report DONE. A red the replay did not decide
   (`replay on main inconclusive`) stays red and counts as the builder's. **Limit:** the replay compares failing file
   names only (`scripts/lanes/replay-red.js`), so a builder's new failure inside a file already red on main passes as
   "already red on main"; the listed names let the reviewer see it. Comparing test names is a non-goal.
7. **The proof list names it.** The report's list (`rule:no-shortcuts`) gets one line, ticked with the result:
   `[x] touched lanes: unit 212/212, journeys 40/40`; a `related` profile writes `[x] touched lanes: not required by
   profile light`. A lane the builder's OS cannot run (a Linux-only test on Windows) is named: `OS: win32; lanes not run
   on linux`; CI still decides it.
8. **Where the profile is read.** At card time, by the orchestrator, from the clone's current work profile
   (`workflow-mode.js` `profileName`, merged through `withDefaults`). The card prints the value and command, so a
   builder never reads config. A profile change mid-batch applies to cards written after it.
9. **Other jobs.** `ci-fixer`, `pr-shipper` and the test-writer keep their rules. **Codex jobs keep related tests
   only** (stated non-goal): `cards.js` `rules()` returns `codex-prompt-rules.md` raw, with no placeholder fill.
10. **No time limit change.** The builder's 40 minute cap counts the touched run; a lane that cannot finish in it is
    reported ("touched lanes: unit not finished") and is a DONE_WITH_CONCERNS.

## Touches

- `scripts/lib/config-work.js`: the `builderCheck` enum in `knobs`, the default in each profile of `DEFAULTS`.
- `scripts/story/cards.js`: the card carries the `builderCheck` value and the command line (new placeholder).
- `skills/orchestrate/job-card.md` line 54: prints the placeholder instead of the fixed "only the affected test files;
  never `trickster check`".
- `agents/builder.md` line 21 (affected only) and line 32 (`check --light --story <id>`: the ship's step, now named
  forbidden for the builder), plus the red rule (values 1, 5, 6). Codex files are not touched (value 9).
- `skills/feature-build/SKILL.md` line 40 and `rules/feature-spec.md` (line "locally only the affected tests"): name the profile.
- `CLAUDE.md` "Checks and CI minutes": "While building (agents too): the affected test files only" becomes the profile's value.
- `rules/no-shortcuts.md`: the proof-list line of value 7. `docs/checks.md`: the knob and the builder's form; `docs/specs/work-profiles.md`: the table gets the column.
- A change fragment `docs/changes/863-builder-check-profile.md`.
- Spec miss: `test/faster-stories-rules.test.js` (builder.md asserted `check --light --story <id>`) now asserts the card's `check --no-post --story <id>`; `test/unit/work-profiles.test.js` first test gets `builderCheck` in its deepEqual.
- Tests: `test/unit/work-profiles*.test.js` (defaults and schema), `test/unit/job-card-builder-check.test.js` (new, in the unit lane's `files`),
  and the existing replay fixture `test/replay-red-lane.test.js` (a case added).
- Not touched: `scripts/lanes/check.js` and `plan.js` (no new option), the merge gate, the replay code, `trickster ship`,
  the CI workflow, the approval rule.

## Alternatives and non-goals

- A builder runs `trickster check --light`: rejected, it posts a status, runs the profile line, audit and secret scan,
  and is the ship's own step.
- The builder runs `npm test` always: rejected, too slow on a shared machine (agent trap `shared machine`); `all` is the
  opt-in for that.
- One global switch instead of a per-profile knob: rejected by the owner (light must stay cheap).
- A new `--touched` option: rejected, `check --no-post` already is CI's lane selection.
- A lane the builder cannot run (Linux-only on Windows): not solved here; CI still catches it, and the report names it.
  A later story may add a Linux run to the builder's check.
- Non-goals: a change to which lanes CI runs, to the replay rule (it compares file names, not test names), to the ship's
  check, a time budget per lane, and `touched` for codex jobs (they keep related tests only).

## Design probe

Uncovered: a lane that only fails on the other OS (the Linux-only test of PR 383) still reaches CI; this spec catches the unit-lane budget kind only.
General form: the proof a builder owes before DONE is a profile setting: the same lane selection CI makes, run in the builder's tree, by profile.
Wins: red CI cycles from lanes the builder never ran (two 20 minute cycles on PR 383) are found in the builder's own run.
Cost: `touched` can select nearly the full suite per builder through the fallback lane; #973 A defaults to `new` for light, normal and turbo and `related` for night.
Changeability: `builderCheck` is one knob read at card time; a later `ci` value or a per-lane list adds a value, not a path.

## Rollout

- No migration step: the key is optional and every profile has a default. `trickster.config.json` here does not need it.
- Ship order: one PR. The card line and the knob arrive together; an older card with the fixed text still works.
- Owner action: none. To opt out on a PC: `work.profiles.normal.builderCheck: "related"`.

## Contract

- `work.profiles.<name>.builderCheck`: `new | none | related | touched | all`, default per value 3; any other value fails the config
  schema with a line naming the key.
- The builder's command is `trickster check --no-post --story <id>`: exit 0 green, 1 red; on GitHub, 3 undecided
  ("run the same command again"). A green run row proves the commit wherever it ran; GitHub adds `on: "github"` and `base`.
- The card prints one `Before you finish` line per value: `related` (today's text), `touched` (the command and "fix a
  red lane; never DONE red; a lane red on main is named"), `all` (`--all --no-post`).

## Test plan

Each test is marked lasting (kept as the feature's own regression) or transitional (a rollout check, removed once the
default is settled), per owner rule #869.

1. Defaults and schema: `withDefaults({})` gives light `new`, normal `new`, turbo `new`, night `related`;
   a file value `all` is read; `"x"` is a schema error naming `work.profiles.normal.builderCheck`. Lasting.
2. The card for each profile prints the right line: `related` has no `trickster check`, `touched` prints
   `trickster check --no-post --story <id>`, `all` prints `--all --no-post`; the placeholder is replaced in the builder
   card and no card prints `check --light` for a builder. Lasting.
3. Docs-only branch through the command: the `docs` lane runs (it is not "none"), as CI plans it. Lasting.
4. A lane that goes red: the card text says the builder fixes it and never reports DONE red (text check of the card
   and `agents/builder.md`). Lasting.
5. A red lane that is also red on the base prints `already red on main` and exits 0 (fixture
   `test/replay-red-lane.test.js`). Lasting.
6. Replay limit: the same file red on the base plus a new failing test in it still passes as "already red on main";
   the test pins today's behaviour and the card asks for the failing test names. Transitional (removed if the replay
   later compares test names).
7. Windows/Linux: a lane marked Linux-only is skipped on win32 and the report line `OS: win32; lanes not run on linux`
   is in the card's proof list wording. Lasting.
8. The doc lines (builder.md 21 and 32, job-card.md 54, feature-build SKILL.md 40, CLAUDE.md) no longer say "only the
   affected test files" without the profile condition. Transitional (removed after the wording is stable).

## Status

Built 10-12 on branch feature/a-863-builder-check-profile: knob and defaults (`config-work.js`), card placeholder `{{builderCheck}}` (`cards.js` `builderCheckText`), docs and rules. Next: review.
Tests first: the branch's `Tests first: #863 builder check follows the work profile (failing)` commit (9 failing; the replay-lane cases 3, 5, 6 pin today's behaviour and pass).
