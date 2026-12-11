<!-- template: spec v3 -->
# Spec use cases and user journeys: spec template v4 (story #896)

Feature: every feature spec thinks through its use cases and user journeys up front: template `spec v4` adds
  `## Use cases` and `## User journeys`, drafted before the Q&A, checked by the doc lint, `card save` and the
  spec-reviewer; how strictly is a work-profile knob.
Goal: the owner (11-12, product priority 1): rework comes from cases nobody thought of at spec time (another clone,
  a failure halfway, the feature off); the Design probe's `Uncovered:` line is one line and comes too late.
Who: the main conversation (drafts both sections, runs the Q&A); the owner (corrects the draft in round 1); the
  spec-reviewer (attacks coverage); the test-writer (each journey's test); every project that installs trickster.
Flow:
  1. A feature Q&A starts → the main conversation reads the code and the request and drafts `## Use cases` and
     `## User journeys` (all four kinds) before asking anything.
  2. Round 1 shows the draft as a short list and asks what is wrong or missing (multi-select plus Other).
  3. Later rounds as today; each answer moves a use case to a Spec value, Not included or a follow-up.
  4. The spec is saved `<!-- template: spec v4 -->`; `doctor --audit` and the cheap gates lint it; `card save` checks
     it again; the spec-reviewer checks the outcomes are true.
  5. A gap: profile `block` → refused with the line to fix; `warn` → the same line as a warning, nothing refused.
Who can do what: only the owner answers the Q&A; reviewers stay read-only; nobody switches the check off for one
  spec (the knob is per profile, per clone).
Created / changed: the template, rule, lint, card-save check, reviewer text and one knob; no data, no state.
Ends / cleanup: none: nothing is created at run time.
Settings: `work.profiles.<name>.specCases`: `block` | `warn`; default `warn` for light, `block` for normal, turbo,
  night. No migration: a missing key means the default.
Notifications: none beyond the refusal or warning line.
Reuse: `TEMPLATES` and `SPEC_MARKS` (scripts/audit/doc-templates.js), the labelled-section reader in
  `scripts/story/probe-section.js:probeSection` (extracted, the labels as data), the old-mark exemption in
  `scripts/story/design-probe.js`, the work knobs in `scripts/lib/config-work.js:knobs`, rule `feature-spec`.
Not included: a lint for bug-fix specs (one `Use case:` line by rule text only); backfilling old specs; a project's
  own journey kinds; a dashboard view of use cases.
Open questions: none

## Spec values

1. Template `spec v4` = `spec v3`'s sections with `Use cases` and `User journeys` first, before `Spec values`. Old
   marks (`spec`, `spec v2`, `spec v3`) stay valid; a spec new on a branch, or re-marked, needs `spec v4` (the
   newest mark, `SPEC_MARKS.at(-1)`, never a literal).
2. `## Use cases`: one line each, `- <who> wants <goal> when <situation> → Spec value <n> | Not included |
   follow-up #<id>`. At least 1, at most 15 lines. `Spec value <n>` names a numbered item that exists.
3. `## User journeys`: four labels, once each, in order: `First and daily:`, `Failure and recovery:`, `Another person
   or machine:`, `Leaving and off:`. Each answer is numbered steps per journey, each journey ending
   `→ test: <name>` where `## Test plan` holds `Journey <name>`; or `none: <reason of at least 4 words>`.
4. One labelled-section reader, extracted from `probeSection`: heading, labels, order, once, empty, `none:` reason,
   max lines and answer length as data. Design probe keeps its labels, limits and messages word for word.
5. Draft first: before round 1 the main conversation drafts both sections from the code and the request; round 1
   shows the draft and asks what is wrong or missing. The owner never writes use cases from scratch.
6. Scope: a feature or behaviour change fills both sections. A bug fix spec states one `Use case:` line (the use
   case it breaks) in its head; the lint does not check fixes.
7. Old specs: valid as they are. A stale spec held for a refine round (#894) is re-marked `spec v4` and gets both
   sections then.
8. Strictness: `work.profiles.<name>.specCases` `block` | `warn` (Settings). `block`: the doc lint lists the gap as a
   problem and `card save` refuses. `warn`: both print the same line prefixed `warning:` and go on.
9. The spec-reviewer adds one check: each use case's outcome is true (the Spec value covers it; a Not included one
   is in `Not included:`), each journey kind is answered honestly, and it names obvious missing use cases.
10. Messages, each naming the file: `section "## Use cases": line <n> has no outcome (Spec value n | Not included |
    follow-up #id)`; `section "## Use cases": Spec value <n> does not exist`; `section "## User journeys": "<label>:"
    names test "<name>", not a Journey in ## Test plan`; the labelled-reader messages of value 4 for the rest.

## Touches

**Files and callers**: `scripts/audit/doc-templates.js` (`TEMPLATES`, `templateProblems`; callers `scanDocs` ←
  `doctor --audit`, `scripts/checks/cheap-gates.js:lintFile`); `scripts/story/probe-section.js` (`probeSection`;
  callers `doc-templates.js`, `scripts/story/specs.js:parseSource`, `scripts/story/design-probe.js`); new
  `scripts/story/use-cases.js`; `scripts/story/design-probe.js` (card save: old-mark message names the newest mark);
  `scripts/lib/config-work.js` (`knobs`, `DEFAULTS`); `rules/feature-spec.md`; `agents/spec-reviewer.md` (30 lines,
  limit 40); `skills/feature-build/SKILL.md` (line 27, the template mark); `rules/doc-templates.md`.
**Old tests**: `test/design-probe-card.test.js` (`notOld` expects `spec v3`; tests 150-180 on mark changes);
  `test/design-probe-lint.test.js`; `test/design-probe-text.test.js`; `test/phase4-tests-first.test.js` (TEMPLATES);
  `test/phase4b-docs-targets.test.js`; `test/helpers/probe-spec.js` (spec builder, gains v4 sections).
**Lanes**: the lanes listing `test/design-probe-lint.test.js` (trickster.config.json lines 712, 823); the new test file
  joins the same lanes with a literal `{ timeout: 120000 }`.
**Build items**: 7 (template + lint, reader extract, use-case checks, card save, knob, rule + reviewer text, tests).
**In flight**: #884 (every workflow value is a profile knob, WIP 692410a9) edits `config-work.js`: #884 lands first,
  this rebases onto it. PR 413 (#888) edits `scripts/story/specs.js`: no overlap with the lines here.

## Alternatives and non-goals

Cockburn table (actor, main and alternate paths): fuller, specs too long; refused. Folding into Design probe's
`Uncovered:`: one line cannot hold four journey kinds; refused. Journeys replacing `Flow:`: old specs would read
differently; Flow stays the short happy path. Not included: fix-spec lint, backfill, project journey kinds.

## Design probe

Uncovered: a spec with only docs changes (value 6, fixes); a project's own spec template (its own headings, not linted
  for cases: Not included); a journey shared by two kinds (named once, the other `none: same as <label> above`).
General form: one labelled-section reader for Design probe and User journeys (value 4); a project template or a third
  section reuses it with labels as data.
Wins: specs name the clone, failure and off cases before tests are written; test-writer gets one journey per test.
Cost: about 10 spec lines more per feature; one Q&A round of the owner's time saved by drafting first (value 5).
Changeability: a fifth journey kind is one label in the data list plus the rule text, kept equal by one test.

## Rollout

The mark arrives with the version: an older pinned copy reading a v4 spec reports `unknown template "spec v4"`, so
this repo's own specs move to v4 only after the pin update. The knob is optional; an older pin never sees it (no
config write). Undo: drop `spec v4` from `TEMPLATES`; v4 specs then lint as unknown until re-marked.

## Contract

New: mark `spec v4`; config key `work.profiles.<name>.specCases`; the messages of value 10. Changed: the card-save
old-mark refusal names `spec v4` (readers: `test/design-probe-card.test.js`). Kept: every Design probe message and
label; marks `spec`, `spec v2`, `spec v3` stay valid.

## Test plan

Journey spec-v4-lint (`test/spec-use-cases.test.js`):
  1. A v4 spec with both sections filled and true links → `doctor --audit` lists no problem for it.
  2. Refused (`block`): a use case without an outcome, a missing Spec value, a journey test not in the Test plan, a
     label missing or out of order, `none` without a reason → each value-10 line, file named.
  3. `warn` profile: the same spec → the same lines prefixed `warning:`, exit 0, card saved.
  4. Card save: a spec new on the branch marked `spec v3` → refused naming `spec v4`; one on base marked v3 → saved.
Journey spec-v4-text (`test/spec-use-cases.test.js`):
  5. `rules/feature-spec.md` template shows v4 with the four labels; Q&A rules say draft first; the fix line exists.
  6. `agents/spec-reviewer.md` has the coverage check; the file stays at most 40 lines.
Rules (unit tests): the labelled reader with the Design probe labels gives today's messages word for word; with the
  journey labels it accepts `none: <4 words>` and refuses `none`; `specCases` default per profile, a bad value refused.
Test files: `test/spec-use-cases.test.js`, `test/design-probe-card.test.js`, `test/design-probe-lint.test.js`

## Status

11-12: owner Q&A done (2 rounds); spec drafted. Next: spec-reviewer, test-writer, builder. Accept when: template and
rule show it; the lint refuses a gap; the reviewer checks coverage; the next real spec (#891 re-spec) uses v4.
