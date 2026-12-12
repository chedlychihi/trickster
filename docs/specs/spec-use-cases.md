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
2. `## Use cases`: one use case per line starting `- ` at column 0, `- <who> wants <goal> when <situation> →
   Spec value <n> | Not included | follow-up #<id>`; an indented line continues the one above. At least 1, at most
   15 use cases (blank and continuation lines not counted). `->` is accepted for `→`. `Spec value <n>` names an item
   of `## Spec values`: a line `<n>. ` at column 0. `Not included` needs the case in the head's `Not included:`.
3. `## User journeys`: four labels, once each, in order: `First and daily:`, `Failure and recovery:`, `Another person
   or machine:`, `Leaving and off:`. Under a label, one journey per line starting `- ` (steps inline, `1. … 2. …`),
   each ending `→ test: <name>` (`->` accepted). `<name>` matches a Test plan line `Journey <name>` exactly (case
   kept, backticks stripped, up to ` (` or the line end). Or the answer is `none: <reason of at least 4 words>`;
   `none: same as <label> above` is one such reason. At most 30 non-blank lines, 600 characters per label.
4. One labelled-section reader, extracted from `probeSection`: heading, labels, order, once, empty, `none:` reason,
   max lines and answer length as data; text in fenced code and comments is skipped (`visible`). Design probe keeps
   its labels, 12 lines, 240 characters and messages word for word.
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
10. Card save, by the spec's mark (old marks = every mark but the newest, `SPEC_MARKS.slice(0, -1)`, replacing
    `EXEMPT`); "on base" = the base ref holds the file with the same mark:
    - `spec v4`: the probe check, then the use-case checks (values 2-3).
    - `spec v3` on base: the probe check only, as today. `spec`/`spec v2` on base: skipped, as today.
    - any old mark new on the branch or re-marked (v2 → v3 too): refused, `… needs "<!-- template: spec v4 -->" and
      the sections "## Use cases", "## User journeys", "## Design probe"`.
    - `designProbe.kinds: false` turns off the probe check only; the mark rule and the use-case checks follow
      `specCases`.
11. Which profile: `card save` and `doctor --audit` use the clone's active profile (`workflow-mode.profileOf`).
    The check's cheap gate (`lintFile`, what CI runs) uses the committed `work.default` profile's `specCases`, locally
    and in CI alike, so a local green never turns red in CI. A warning is a finding with `level: "warning"`:
    printed as `warning: <line>`, never counted as a problem, never a non-zero exit.
12. Messages, each naming the file: `section "## Use cases": line <n> has no outcome (Spec value n | Not included |
    follow-up #id)`; `section "## Use cases": Spec value <n> does not exist`; `section "## User journeys": "<label>:"
    names test "<name>", not a Journey in ## Test plan`; the labelled-reader messages of value 4 for the rest.

## Touches

**Files and callers**: `scripts/audit/doc-templates.js` (`TEMPLATES`, `templateProblems`; callers `scanDocs` ←
  `doctor --audit`, `scripts/checks/cheap-gates.js:lintFile`); `scripts/story/probe-section.js` (`probeSection`;
  callers `doc-templates.js`, `scripts/story/specs.js:parseSource`, `scripts/story/design-probe.js`); new
  `scripts/story/use-cases.js`; `scripts/story/design-probe.js` (`EXEMPT`, `oldOnBase`, `cardRefusal`: the mark
  matrix of value 10); `scripts/audit/doc-templates.js:scanDocs` and `scripts/checks/cheap-gates.js:lintFile` (gain a
  `specCases` option; callers: doctor audit, the check's gate runner); `scripts/lib/workflow-mode.js:profileOf` (read
  only); `scripts/lib/config-work.js` (`knobs`, `DEFAULTS`); `rules/feature-spec.md`; `agents/spec-reviewer.md` (35
  lines, limit 40); `skills/feature-build/SKILL.md` (line 27, the template mark); `rules/doc-templates.md`.
**Old tests**: `test/design-probe-card.test.js` (`notOld` expects `spec v3`; tests 150-180 on mark changes);
  `test/design-probe-lint.test.js`; `test/design-probe-text.test.js`; `test/phase4-tests-first.test.js` (TEMPLATES);
  `test/phase4b-docs-targets.test.js`; `test/helpers/probe-spec.js` (spec builder, gains v4 sections).
**Lanes**: the lanes listing `test/design-probe-lint.test.js` (trickster.config.json lines 712, 823); the new test file
  joins the same lanes with a literal `{ timeout: 120000 }`.
**Build items**: 7 (template + lint, reader extract, use-case checks, card save, knob, rule + reviewer text, tests).
**In flight**: #884 (every workflow value is a profile knob, WIP 692410a9) edits `knobs` in `config-work.js`: #884
  merges first; this branch's build starts after it, rebased. PR 413 (#888) edits `scripts/story/specs.js`: no overlap with the lines here.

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
this repo's own specs move to v4 only after the pin update. The knob is optional, but an older pin reports
`unknown key` for it (`config-check.js`): a clone sets `specCases` only after its pin carries this version. Undo: drop `spec v4` from `TEMPLATES`; v4 specs then lint as unknown until re-marked.

## Contract

New: mark `spec v4`; config key `work.profiles.<name>.specCases`; the messages of value 12. Changed: the card-save
old-mark refusal names `spec v4` (readers: `test/design-probe-card.test.js`). Kept: every Design probe message and
label; marks `spec`, `spec v2`, `spec v3` stay valid.

## Test plan

Journey spec-v4-lint (`test/spec-use-cases.test.js`):
  1. A v4 spec with both sections filled and true links → `doctor --audit` lists no problem for it.
  2. Refused (`block`): a use case without an outcome, a missing Spec value, a journey test not in the Test plan, a
     label missing or out of order, `none` without a reason → each value-12 line, file named.
  3. `warn` profile: the same spec → the same lines prefixed `warning:`, exit 0, card saved.
  4. Card save matrix (value 10): new v4 valid → saved; new v3, new v2, v2 re-marked v3 → refused naming v4; v3 on
     base with a bad probe → refused by the probe; v2 on base → saved; `designProbe.kinds: false` with a v4 use-case
     gap under `block` → refused.
  5. Heading order: Use cases or User journeys missing, or after `## Spec values` → the template-order line.
  6. Limits: 0 use cases and 16 use cases → refused; a continuation line and blank lines are not counted; `->` and
     `follow-up #12` and `Not included` (listed in the head) pass; `Not included` not in the head → refused.
  7. Journeys: two journeys under one label, each with its test → passes; one without → refused; `none: same as
     First and daily above` passes; text in fenced code or a comment is ignored.
  8. `doctor --audit` under `warn` prints `warning:` lines and exits 0; under `block` lists problems and exits 1;
     `lintFile` uses `work.default`'s value even when the clone's active profile differs.
  9. Config: `specCases: "loose"` → refused by the config check; missing → light warn, others block.
Journey spec-v4-text (`test/spec-use-cases.test.js`):
  10. `rules/feature-spec.md` template shows v4 with the four labels; Q&A rules say draft first; the fix line exists.
  11. `agents/spec-reviewer.md` has the coverage check; the file stays at most 40 lines.
Rules (unit tests): the labelled reader with the Design probe labels gives today's messages word for word (existing
  `test/design-probe-lint.test.js` unchanged and green); with the journey labels it accepts `none: <4 words>` and
  refuses `none`.
Test files: `test/spec-use-cases.test.js`, `test/design-probe-card.test.js`, `test/design-probe-lint.test.js`,
  `test/design-probe-text.test.js`, `test/phase4-tests-first.test.js`

## Status

11-12: owner Q&A done (2 rounds); spec drafted; tests first: the branch commit "Tests first: spec template v4". Next: builder. Accept when: template and
rule show it; the lint refuses a gap; the reviewer checks coverage; the next real spec (#891 re-spec) uses v4.
