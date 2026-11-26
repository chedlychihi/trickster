<!-- template: spec -->
# Feature spec: screen changes are compared with their target pictures (story #24, Roles & reviews)

Feature: a change that touches a screen is checked against its targets twice: first by the builder on its own screen
  before it reports done, then by the card-reviewer in a "Matches the targets" section. The targets are the spec's
  owner-confirmed pictures and, when the project names one, a live reference page. A screen change whose spec has no
  confirmed target picture is not built.
Goal: no review round comes back for a difference the builder could see itself (a wrong glyph, colour, size or row
  layout); the review only catches what is subtle or a judgement call, and every difference ends fixed or as an owner
  decision, never silently.
Who: `trickster:builder` and `trickster:card-reviewer` on every screen change, in every project with a `ui` config;
  `trickster:test-writer` at the refusal; the owner for the decisions; `trickster:ux-reviewer` keeps taste ideas only.
Flow:
  1. The spec of a screen change names its targets in a `Targets:` line (below): the pictures
     `docs/specs/pictures/<spec>-N.png` drawn in the Q&A's UX round, with the date the owner confirmed them.
  2. `trickster:test-writer` and `trickster:builder` start a job whose changed or planned files touch a screen (rule
     below) → they read the spec's `Targets:` line. No line, no picture on disk, or no confirmation date: they stop,
     BLOCKED, with "screen change without an owner-confirmed target picture: <spec>". No test, no code is written.
  3. The builder builds until its tests are green, then runs its own screen (the project's screenshot lane command
     and url, or its own run) and compares it with each target, element by element (the measured list below):
     a. a reference page is configured and answers → computed styles measured on both pages, same selectors;
     b. otherwise → its own page measured, the target's values read from the picture.
  4. Every obvious difference (glyph, colour, size, row layout) → the builder fixes it itself, its test first when a
     test can hold it, and measures again. What it cannot settle (the picture is unclear, two targets disagree, a fix
     would break another spec value) → a decision line for the owner. Then it reports done, the list in the hand-off.
  5. `trickster:card-reviewer`, on every change that touches a screen, measures the same elements itself (never
     copying the builder's values) and writes "Matches the targets" in its review: each remaining difference is a
     finding (back to the builder, inside the usual 2 fix rounds) or a decision line. A builder list with a
     difference marked same, or an element left out, is a high finding.
  6. The main conversation asks the owner once about the decision lines (multi-select, skill `orchestrate`); then
     `trickster:ux-reviewer` (when `ui.uxReviewer`) proposes taste ideas only, never target matching; then the
     user's look (`ui.lookStep`) as today.
Who can do what: only the owner confirms a target picture and answers a decision line; agents never mark a picture
  confirmed, never redraw a target to match the build, never turn a difference into "same" without a fix.
Created / changed: the `Targets:` line in specs; the "Matches the targets" section in the builder's hand-off and the
  card-reviewer's review file; config keys `ui.reference` and `ui.files`. No state, no new store.
Ends / cleanup: the reference page is never started by trickster (to confirm); the builder's own server is stopped
  before it reports (rule `agent-reports`, "Processes left: none").
Settings: `ui.reference` (optional, none by default), `ui.files` (optional, default below). Without `ui` the whole
  feature is off (no screen in the project).
Notifications: the BLOCKED report at the refusal; the decision lines once to the owner.
Touches: the screenshot lane (`scripts/lanes/screenshots.js`, `shoot.js`: its pictures are the builder's own screen
  when it runs); the UX round of rule `feature-spec` (the drawing becomes the target); skill `orchestrate`
  (`notice.md` step 3, the review order); the merge gate's Look OK (`ui.lookStep`, unchanged).
Reuse: `scripts/lanes/shoot.js` (Playwright resolved from the project; a `measure` mode beside `shoot`, the selectors
  as data, to confirm); `scripts/lib/config.js` `ui` object (two keys beside `screenshotLane`); the spec template's
  existing line style (a `Targets:` line, as `Open questions:`); the card-reviewer's fix rounds, unchanged.
  Comparable tools: Playwright `toHaveScreenshot` diffs pixels against a stored baseline under a threshold, updated
  only on an explicit `--update-snapshots`; Chromatic and Percy show each visual change to a person who accepts or
  denies it, and the accepted one becomes the baseline. trickster's targets are drawings, not earlier renders, so a
  pixel diff would flag everything: it measures named elements instead and keeps the person's accept/deny as the
  decision line; the target changes only when the owner confirms a new picture (as the explicit baseline update).
Not included: a pixel diff or a diff threshold; a stored baseline of the built screen; trickster starting or hosting
  the reference page; a code gate in `trickster story card brief` or a hook backing the refusal (to confirm: agent
  rule only in this part); taste and layout ideas (stay with `trickster:ux-reviewer`); themes other than the one the
  picture shows (to confirm); mobile widths (to confirm).
Open questions: the "(to confirm)" items in Spec values.

## Spec values

- Targets line (to confirm the form), in the spec's header after `Reuse:`:
  `Targets: docs/specs/pictures/<spec>-1.png to -N (owner confirmed DD-MM)`, optionally `; reference <page path>`.
  Confirmed = the line carries "owner confirmed" and a date, and every named picture exists. A picture changed after
  that date (git) needs a new date (to confirm).
- A screen change = a changed or planned file matching `ui.files` (to confirm the default):
  - `ui.files` set → its globs;
  - not set → the usual screen files `**/*.{html,css,scss,jsx,tsx,vue,svelte}`, plus any job whose spec has a
    `Targets:` line (to confirm; the alternative: every change in a project with `ui` counts).
- Config (`scripts/lib/config.js`, the `ui` object, beside `screenshotLane`):
  `ui: obj({ screenshotLane, lookStep, uxReviewer, reference: obj({ url: str, pages: list(str) }, ["url"]), files: list(str) })`
  `reference.url`: the live reference page's origin (any http/https url, same rules as `screenshotLane.url`);
  `reference.pages`: paths on it, paired by position with `screenshotLane.pages` (default: the same paths). Name of
  the key: `reference` (to confirm). A bad value is refused naming the key, as every `ui` key today.
- Elements compared, every one in the target: each text block, glyph or icon, pill, button, row and column head.
  Properties, and nothing else (to confirm the list):
  - glyph: the character or icon shown (a dot, an arrow, a check), its presence;
  - colour: `color`, `background-color`, `border-color` (hex, alpha kept);
  - size: `font-size`, `font-weight`, the element's width and height, `padding`, `gap` (px);
  - row layout: which elements share a row, their order, alignment, wrapping.
- "Same": glyph and layout equal; colour equal hex (measured) or the same named colour read from the picture; size
  within 1px measured, within the picture's visible step when read (to confirm the tolerance).
- Result of each row: `same`, `fixed <commit>`, or `decision: <one-line question for the owner>`.
- Refusal text (test-writer and builder, BLOCKED): `screen change without an owner-confirmed target picture: <spec
  path>` plus the files that made it a screen change.

## The hand-off: measured list

Both the builder's hand-off and the card-reviewer's review file hold this section, one table per target:

```
## Matches the targets
Target: docs/specs/pictures/<spec>-2.png | reference <url><page> (measured) | own page <url><page>
| Element | Property | Target | Built | Source | Result |
| card title | colour | #1f2328 | #1f2328 | measured | same |
| status glyph | glyph | ● filled dot | ○ ring | picture | fixed a1b2c3d |
| card row 2 | row layout | title, pill, age on one row | pill wraps | picture | fixed a1b2c3d |
| Done pill | size | 12px | 13px | measured | decision: keep 13px for the small-screen rule? |
Checked: <n> elements, <n> same, <n> fixed, <n> decisions.
```

`Source` is `measured` (computed style on both pages) or `picture` (the target read from the png). The short report
carries only the last line; the decisions go to the owner through the main conversation.

## Agent rule changes

- `agents/builder.md`: step 1 (line 19) adds "a screen change (rule below) needs the spec's owner-confirmed Targets;
  none: stop, BLOCKED, with the refusal text"; a new step after step 4 (line 26): "4b. A screen change: run your
  screen, measure it against each target (reference page when configured, else the picture), fix every glyph,
  colour, size or row-layout difference yourself, list the rest as decisions; the 'Matches the targets' table in
  the hand-off". The report (line 33-36) adds the "Checked:" line. Stays under 40 lines.
- `agents/card-reviewer.md`: step 2 (lines 56-60) adds "A screen change: measure the targets yourself, never copy
  the builder's values; the 'Matches the targets' section; a difference the builder marked same or left out is a
  high finding"; step 3 (line 61): the spec verdict includes the targets. Report (line 70) adds the "Checked:" line.
- `agents/test-writer.md`: line 107 adds the same refusal before any test; line 123 unchanged.
- `agents/ux-reviewer.md`: line 82-83: input "the branch, the spec, the card-reviewer's 'Matches the targets'"; a
  new line "Target matching is the card-reviewer's: taste ideas only, never a difference from the targets".
- `rules/feature-spec.md`: Q&A rule "Anything users see" adds "saved as `docs/specs/pictures/<spec>-N.png`, the
  spec's `Targets:` line, dated when the owner confirms"; the template gets the `Targets:` line; the Checklist adds
  "Targets: a screen change names owner-confirmed pictures".
- `skills/orchestrate/notice.md` step 3 (line 26): "A screen change: the card-reviewer's 'Matches the targets'; its
  decision lines to the owner once; then `trickster:ux-reviewer` (taste) and the look".
- `skills/orchestrate/job-card.md` Extras (line 17): "target pictures: the spec's Targets line".
- `scripts/hooks/guided-collab.js` line 42 unchanged (the look stays).

## Test plan

Config (`test/target-compare.test.js`, unit, through `scripts/lib/config.js`'s validator):
  - `ui.reference` `{ url, pages }` and `ui.files` accepted; `reference` without `url`, a non-http url, `pages` not a
    list, `files` not a list of strings → refused naming the key; a config without either key unchanged (no
    migration step: both optional).
Screen-change rule (`test/target-compare.test.js`, unit, the pure function `isScreenChange(files, config)`, new in
  `scripts/lib/ui-targets.js` (to confirm: or agent text only)):
  - `ui.files` set → only its globs; not set → the default globs; no `ui` → never; Windows separators.
Targets line (same file, unit, `readTargets(specText, root)`): confirmed line with every picture on disk → the list;
  no line, a missing picture, no "owner confirmed" date → the refusal reason, the refusal text word for word.
Agent rules (`test/phase4b-docs.test.js`, beside its agent checks): `agents/builder.md` and `agents/test-writer.md`
  carry the refusal text; `agents/builder.md` and `agents/card-reviewer.md` name "Matches the targets" and the four
  properties; `agents/ux-reviewer.md` says taste only; `rules/feature-spec.md` template has `Targets:`; each agent
  file stays under its line limit; neutral words only (`test/phase1-neutral.test.js`, kept).
Measure (to confirm, only if the `shoot.js` `measure` mode is kept; `test/target-compare.test.js` with the fake
  screenshotter): `measure <root> <fake> <url> <selector>…` returns the fake's computed styles as JSON; no playwright
  → the same "not installed" error as `shoot`; the child exits with its parent.
Failing first: every test above fails today (no keys, no functions, no agent lines).
Test files: `test/target-compare.test.js`, `test/phase4b-docs.test.js`, `test/phase1-neutral.test.js`
The real run: through Claude Code in this repository, a small dashboard change with a confirmed target: the builder's
  hand-off holds the table and fixed its own obvious differences; the card-reviewer's review has its own table; a
  second change whose spec has no Targets line is refused by the test-writer.

## Status

Spec draft 26-11 from the owner's answers of 26-11 (targets, order, independent comparison, the measured list, the
refusal, how a screen change is known), waiting for owner and spec review. To confirm: the `Targets:` line form and
re-confirmation after a picture changes; the `ui.reference` key name and its page pairing; the `ui.files` default;
the property list and the size tolerance; a code helper (`isScreenChange`, `readTargets`, the `measure` mode) versus
agent text only; the refusal backed by `trickster story card brief`; themes and mobile widths; who starts the
reference page. Next: spec review, then the test-writer.
