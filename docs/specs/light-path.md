<!-- template: spec -->
> Superseded by [work-router.md](work-router.md): the tiny route replaced the light path (#300, config format 5).
# Feature spec: a light path for small fixes (story #76, Practices audit)

Feature: a small bug fix or chore runs a shorter chain: one `trickster:builder` writes the failing test and the fix
  as two commits, a visual-only fix is checked by its screenshot against the target pictures, one
  `trickster:card-reviewer` review at the end, and the full test suite once, in the ship check. The safety gates
  (protected branches, `--no-verify`, the secret scan, the pinned-copy SHA check, the tests-first and merge gates)
  are unchanged and keep their config keys.
Goal: a small fix takes minutes, not ~45 min per round. On 26-11 story #85 (dashboard part 3, mostly CSS) took 4
  rounds; each ran spec edit → a cold `trickster:test-writer` (30-40 min) → a cold `trickster:builder` (30-40 min) →
  `trickster:card-reviewer` → the check, and the full `npm test` ran 3 times per round (builder, orchestrator,
  `trickster check --light`).
Who: the main conversation (picks the path, writes the card), `trickster:builder` (test and fix), the
  `trickster:card-reviewer` (once), the owner (the fix's one Q&A round, the look).
Flow:
  1. The main conversation writes the fix's short spec (one Q&A round, as today: rule `feature-spec`) with its
     `## Test plan`; a screen fix also names its `Targets:` (spec `target-compare.md`, story #24).
  2. It applies the qualifying rule (Spec values) to the story and the card's Files. Qualifies → it saves the card
     with `trickster story card save <id> <card.md> --path light` (no `tests-written` fact needed yet) and starts one
     `trickster:builder` with the brief. Does not qualify → the normal chain, unchanged.
  3. The builder, in its own worktree: writes the failing test from the Test plan, sees it fail for the right
     reason, commits `Tests first: <fix> (failing)`, records `trickster story fact <id> tests-written --by builder
     --data '{"branch":…,"commit":…,"failing":…}'`, then builds until green and commits the fix. While building it
     runs only the affected test files, never `npm test` or `trickster check`.
  4. A visual-only fix (CSS, layout, colour): no CSS unit test. The builder runs its screen and compares it with the
     targets, element by element (spec `target-compare.md`, "Flow" 3, its measured list and its table), and fixes
     until each row matches or is an owner decision. Its `Tests first:` commit holds the target check (Spec values).
  5. The owner's look and refine rounds go to the same builder (a message while it runs, else a fresh builder from
     its hand-off), each a new commit; no review between rounds.
  6. Done → one `trickster:card-reviewer` on the whole branch (`trickster story card review`, the order check
     included). Its fix rounds stay at most 2, as today.
  7. Ship (`trickster:pr-shipper`, or the main conversation in Light mode): `trickster check --light` runs the full
     suite once, as its unit lane, before the push. The merge gate is unchanged.
Who can do what: the main conversation alone sets `--path light`; `card save` refuses it when the rule fails. Only
  the builder of a light card may record `tests-written` `--by builder`; the test-writer still does on the normal path.
Created / changed: a `path` field on the saved card (`cards/<id>.json`, `"light"` or absent); the `tests-written`
  fact now also from the builder; text in the agents, skills and rules below.
Ends / cleanup: none new; the card and facts live as today.
Settings: `prGate.lightPath`: `{ maxLines: 50, sizes: ["S"], kinds: ["fix", "chore"] }`; `false` turns
  the path off. No other key; the safety gates' keys are untouched.
Notifications: the orchestrate line of the story says "light path"; the hand-off says it too.
Touches: `scripts/story/cards.js` (`gateRefusal`, `saveCard`), `scripts/story/cli-cards.js` (`--path`),
  `scripts/checks/feature-tests.js` (unchanged, the builder's two commits pass it as they are), `scripts/lib/config.js`
  and `scripts/lib/migrations.js` (the key); `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md`;
  skills `orchestrate` (`notice.md`, `modes.md`, `job-card.md`), `feature-build`; rule `feature-spec`;
  `docs/specs/trickster.md` Status; `README.md`.
Reuse: `gateRefusal` and `needsTests` (`scripts/story/cards.js`) take the card's path as data; `testsFirst` and
  `checkFeatureTests` unchanged; the job card's sections unchanged; the size field `S`/`M`/`L` of
  `scripts/story/estimates.js` (`sizeOf`); the screenshot compare of spec `target-compare.md` (branch
  `feature/a-24-target-compare`); `makePlan(…, { light })` of `scripts/lanes/plan.js` for the one full run.
  from comparable tools: Google's small-CL guidance (a small change gets one reviewer and a fast review; size is
  what makes it fast); trunk-based development (short-lived branches, the full CI run once per change, not per
  local step); the `size/XS`-style labels of large open-source projects (size picks the review path, never the gates).
Not included: features and behaviour changes (normal chain); any change to a safety gate's behaviour or key; Codex
  jobs (`--for codex` keeps the test-writer); automatic sizing from a diff before the build; the other #76 gaps
  (changelog fragments, early spec commits, test tiers, ADRs, release notes).
Open questions: none (the owner accepted every recommendation, 26-11).

## Spec values

- Qualifies (all must hold), checked by `card save --path light` from the story and the card:
  - the story's kind is `fix` or `chore` (`prGate.lightPath.kinds`), never `feature`;
  - and one of: the story's size is `S`; the card's Build expects at most 50 changed lines (`maxLines`) outside
    tests; or the fix is visual-only: every Files path is a stylesheet, a page template or a picture (`.css`,
    `.scss`, `.html`, `.svg`, `.png`). These three, any one enough.
  - and no Files path is a safety gate's code or config: `scripts/checks/**`, `scripts/hooks/**`,
    `scripts/ship/**`, the secret scan, the pinned-copy check and `trickster.config.json`'s `prGate`, `branches` or
    `runtime.protected` keys, plus every path under `runtime.protected`. The list lives in
    `cards.js` as data, a project adds to it through `runtime.protected`, never removes from it.
  - Refusal: `#<id> can't take the light path: <reason>; save the card without --path light`.
- The path is picked by the main conversation at card time: a card field (`--path
  light`), proposed by the orchestrate notice rule ("Small fixes" line of `notice.md`) from kind and size; the story
  kind and size alone are not enough (they don't see the files), and a field makes the choice visible and checkable.
- The ~50-line limit at review: the `trickster:card-reviewer` counts `git diff --numstat origin/<base>...<branch>`
  outside test files; over 50 is a quality finding "too big for the light path": a
  finding, not a refusal; the main conversation then sends the next round down the normal chain.
- Gate change (`gateRefusal`): a card saved with `path: "light"` lets `card show` and `card brief` through without
  the `tests-written` fact. Nothing else changes: `check-tests` and the merge gate (`checkFeatureTests`) still need
  the fact and a `Tests first:` commit touching a test source before the first code commit; the builder's two
  commits are exactly that, so `trickster story check-tests <id>` needs no code change.
- The fact: `tests-written` accepts `--by builder` only for a story whose card has `path: "light"`; otherwise
  `tests-written --by builder` is refused: `#<id> is not on the light path: the test-writer records tests-written`.
- Visual-only fixes, the `Tests first:` commit: it adds the target values the screen must
  meet as a test source (a file the screenshot lane's patterns or the unit lane count as a test, e.g.
  `test/targets/<story>.test.js` reading the measured values of spec `target-compare.md`), so the tests-first gate
  sees a test file without a CSS unit test and without a change to the gate.
- Spec review on the light path: `trickster:spec-reviewer` is skipped; the card-reviewer
  checks the diff against the spec once at the end.
- Name: "light path" (the owner's word), always written so, never "Light mode" (that is
  the mode of `modes.md`, where the main conversation builds) and never "light check" (`trickster check --light`).
- Light mode and the light path combine: in Light mode the main conversation is the builder of a light card and
  writes both commits itself (today's "only Claude's own small fixes write their own" of rule `feature-spec`).
- Agent texts that run more than the affected tests or name the test-writer as the only test author, to change:
  - `agents/builder.md:21-22` (step 3: work from the test-writer's commit, none: BLOCKED) → on a light card the
    builder writes the `Tests first:` commit itself; otherwise unchanged.
  - `agents/builder.md:30` presumes a `trickster check` run by the builder → the builder never runs
    `trickster check` or `npm test`; the full suite runs once at ship.
  - `agents/builder.md:23` and `skills/orchestrate/job-card.md:37` (rule 4) already say "only the affected test
    files": kept, with "never the full suite" added.
  - `agents/test-writer.md:12` ("Write only the failing tests of a feature or a fix") → "… except a light-path
    card, whose builder writes them"; `test-writer.md:21` (step 4) runs only its own tests: kept.
  - `agents/card-reviewer.md:19` ("Run the card's tests once") → the affected test files once, never the suite;
    `card-reviewer.md:28-30` (fix rounds) gains: on the light path, review once at the end, not per owner round.
  - `rules/feature-spec.md:36` ("`trickster:test-writer` writes them (every card, fixes too …)") → names the
    light-path exception; `rules/agent-traps.md:26-27` already says the suite runs once in the ship check: kept.
  - `skills/orchestrate/notice.md:7` ("Small fixes (up to ~50 lines): yourself") → the qualifying rule and
    `--path light`; `notice.md:35-36` (the chain) gains the light chain: spec Q&A → builder → card-reviewer →
    pr-shipper; `modes.md:6-7` (Light: "the failing tests by `trickster:test-writer`") → except a light card.
  - this repo's `CLAUDE.md` already says it (commit 50bad35 on the #85 branch, "While building (agents too)").

## Test plan

Card gate (`test/phase4-tests-first.test.js`, beside the tests-written gate tests):
  1. A `fix` story of size `S`, `card save --path light` → saved with `path: "light"`; `card brief` prints the
     brief without a `tests-written` fact.
  2. The same story without `--path light` → `card brief` refused as today (the gate's text unchanged).
  3. Refused: a `feature` story; a `fix` of size `M` whose Files are code and whose Build is not under the line
     limit; a card whose Files name `scripts/checks/feature-tests.js` or a `runtime.protected` path → the refusal
     text, nothing saved.
  4. Visual-only: a `fix` of size `M` whose Files are only `.css` and `.png` → saved light.
  5. `prGate.lightPath: false` → every `--path light` refused naming the key.
Fact (`test/phase3-stories.test.js`): `tests-written --by builder` on a light card's story → recorded; on any other
  story → refused with the text, nothing recorded.
Order (`test/phase4-tests-first.test.js`): a branch with `Tests first: x (failing)` (a test file) then the fix (a
  code file) and the builder's fact → `trickster story check-tests <id>` clean and the merge gate's
  `checkFeatureTests` empty; the fix commit first → refused as today; a `Tests first:` commit with no test source
  (a `.css` only) → refused as today (the visual fix needs its target test file).
Config (`test/phase5c-checks.test.js` or the config tests): `prGate.lightPath` validated (object or `false`, keys
  `maxLines` number, `sizes` and `kinds` lists of known values); a bad value refused naming the key; the migration
  step records the optional key and rewrites no config.
Docs (`test/docs-neutral.test.js`): no agent text or skill tells an agent to run
  `npm test` or the full `trickster check` while building.
Test files: `test/phase4-tests-first.test.js`, `test/phase3-stories.test.js`, `test/phase5c-checks.test.js`,
  `test/docs-neutral.test.js`
The real run: through Claude Code in this repository, one small CSS fix of the dashboard on the light path: card
  saved light, one builder (two commits, a screenshot compared with the targets), one review, `trickster check
  --light` with one full suite, ship. Time it against #85's ~45 min per round.

## Status

Built 26-11: light cards, qualification and safety exclusions, builder facts, optional config and workflow texts.
Spec agreed 26-11 (owner accepted the recommendations); tests-first commit `06cc9f5`, verified 10 failing before
implementation (121/131 passing). All four named test files now pass (131/131); the full suite is reserved for `check --light`.
The real Claude Code CSS fix, target comparison, ship check and timing against #85 remain unverified.
Visual-only checking depends on `target-compare.md` (story #24, branch `feature/a-24-target-compare`, not merged).
