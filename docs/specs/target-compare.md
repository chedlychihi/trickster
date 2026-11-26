<!-- template: spec -->
# Feature spec: screen changes are compared with their target pictures (story #24, Roles & reviews)

Feature: compare first: before a screen change's spec is final, today's screen is measured side by side against the
  targets and every difference goes to the owner in one Q&A round, so the spec holds them all. Then the build is
  checked twice as a safety net: by the builder on its own screen before it reports done, and by the card-reviewer
  in a "Matches the targets" section. The targets are the spec's owner-confirmed pictures and, when the project names
  one, a live reference page. A screen change whose spec has no confirmed target picture is not built. A visual-only
  fix is verified by its screenshot against the target, not by CSS unit tests; behaviour still gets tests first.
Why: story #85 needed 4 build rounds (~45 minutes each) because differences were found after each build, and a test
  reading the CSS cascade cost one wrong round.
Goal: the build is one round, not one round per difference found later; no review round comes back for a difference
  the builder could see itself (a wrong glyph, colour, size or row layout); the review only catches what is subtle or
  a judgement call, and every difference ends fixed or as an owner decision, never silently.
Who: `trickster:builder` and `trickster:card-reviewer` on every screen change, in every project with a `ui` config;
  `trickster:test-writer` at the refusal; the owner for the decisions; `trickster:ux-reviewer` keeps taste ideas only.
Flow:
  1. The spec of a screen change names its targets in a `Targets:` line (below): the pictures
     `docs/specs/pictures/<spec>-N.png` drawn in the Q&A's UX round, each with the short SHA the owner confirmed.
  1b. Compare first, before the spec is final: the main conversation (or an agent it sends) measures today's screen
     against each target with the measured list below (computed styles when the reference page runs, else read from
     the picture) and puts EVERY difference to the owner in one Q&A round (multi-select: take the target, keep
     today's, or a value). The answers go into the spec's `## Compare list` (one line per element and property, the
     agreed value), which the card brief carries word for word. A difference left out of the round is found later
     only by the safety net below.
  2. A job that touches a screen (rule below) → its spec's `Targets:` line is read. No line, a missing picture, or a
     picture whose SHA differs from the confirmed one: stop, BLOCKED, with the refusal text. No test, no code.
     - `trickster:test-writer` has no card yet: it judges from the spec (a `Targets:` line, or `Touches:` and Test
       plan paths matching `ui.files`).
     - `trickster:builder` judges from the card's Files.
  2b. Live preview: at its first visible change the builder serves its branch's screen on a free port (never the
     owner's dashboard port, never `--restart` of the owner's server) as a scratch server that stops itself after 30
     minutes or when the job ends, whichever comes first, and posts the address on the story as a step, so the owner
     can look in minute 5 instead of after review. How the address reaches the owner beyond the step (to confirm;
     Recommended: the story step plus the dashboard card's agent line shows it).
  3. The builder builds until its tests are green, then runs its own screen (the project's screenshot lane command
     and url, or its own run) and compares it with each target, element by element (the measured list below):
     a. a reference page is configured and answers → computed styles measured on both pages, same selectors;
     b. otherwise (no reference, or it does not answer) → its own page measured, the target's values read from the
        picture, Source `picture`; never BLOCKED for a silent reference.
  4. Every obvious difference (glyph, colour, size, row layout) → the builder fixes it itself and measures again. A
     visual-only fix (CSS, layout, colour) is verified by its screenshot and the measured row against the target,
     never by a unit test reading CSS; a behaviour change still gets its test first. What it cannot settle (the
     picture is unclear, two targets disagree, a fix would break another spec value) → a decision line for the
     owner. Then it reports done, the list in the hand-off.
  5. `trickster:card-reviewer`, on every change that touches a screen, measures the same elements itself (never
     copying the builder's values) and writes "Matches the targets" in its review: each remaining difference is a
     finding (back to the builder, inside the usual 2 fix rounds) or a decision line. A builder list with a
     difference marked same, or an element left out, is a high finding.
  6. The main conversation asks the owner once about the decision lines (multi-select, skill `orchestrate`); then
     `trickster:ux-reviewer` (when `ui.uxReviewer`) proposes taste ideas only, never target matching; then the
     user's look (`ui.lookStep`) as today.
Who can do what: only the owner confirms a target picture and answers a decision line; agents never mark a picture
  confirmed, never redraw a target to match the build, never turn a difference into "same" without a fix.
Created / changed: the `Targets:` line in specs (added in this PR to the in-flight `docs/specs/dashboard-part3.md`
  and `docs/specs/dashboard-part3-routes.md`, which had `Pictures:` only); the "Matches the targets" section in the
  builder's hand-off and the card-reviewer's review file; config keys `ui.reference` and `ui.files`; config rule
  `httpUrl`. No state, no new store.
Ends / cleanup: trickster never starts the reference page (to confirm; Recommended: never; one that does not answer
  = Source `picture`); the builder's own server and any `measure` child are stopped before it reports (rule
  `agent-reports`, "Processes left: none"); the `measure` child exits with its parent (`parent-watch`); the live
  preview stops itself after 30 minutes or at the job's end, and the builder stops it before reporting.
Settings: `ui.reference` (optional, none by default), `ui.files` (optional, default below). Without `ui` the whole
  feature is off (no screen in the project).
Notifications: the BLOCKED report at the refusal; the decision lines once to the owner.
Touches: the screenshot lane (`scripts/lanes/screenshots.js`, `shoot.js`: its pictures are the builder's own screen
  when it runs); the UX round of rule `feature-spec` (the drawing becomes the target); skill `orchestrate`
  (`notice.md` step 3, the review order); `trickster story card brief` (the refusal); the merge gate's Look OK
  (`ui.lookStep`, unchanged); the two in-flight dashboard part 3 specs (their `Targets:` lines).
Reuse: `scripts/lanes/shoot.js` (Playwright resolved from the project, the fake screenshotter, `parent-watch`; a
  `measure` mode beside `shoot`, the selectors as data); `scripts/lib/config.js` `ui` object (two keys beside
  `screenshotLane`) and `httpsLink` (the model of `httpUrl`); the spec template's line style (a `Targets:` line, as
  `Open questions:`); the card-reviewer's fix rounds, unchanged.
  Comparable tools: Playwright `toHaveScreenshot` diffs pixels against a stored baseline under a threshold, updated
  only on an explicit `--update-snapshots`; Chromatic and Percy show each visual change to a person who accepts or
  denies it, and the accepted one becomes the baseline. trickster's targets are drawings, not earlier renders, so a
  pixel diff would flag everything: it measures named elements instead and keeps the person's accept/deny as the
  decision line; the target changes only when the owner confirms a new picture (as the explicit baseline update).
Not included: a pixel diff or a diff threshold; a stored baseline of the built screen; trickster starting or hosting
  the reference page; a hook backing the test-writer's refusal (agent text); taste and layout ideas (stay with
  `trickster:ux-reviewer`); themes other than the picture's and mobile widths (to confirm; Recommended: not in this
  part). #24's later parts: before / after shots of a screen change; an HTML mock attached as a Target; Before /
  After on the dashboard.
Open questions: the "(to confirm)" items, each with its recommended answer, for the owner.

## Spec values

- Targets line (to confirm; Recommended: the picture's short SHA, not a date), in the spec's header:
  `Targets: docs/specs/pictures/<spec>-1.png@<sha7>, -2.png@<sha7> (owner confirmed)`, optionally `; reference
  <page path>`. `<sha7>` = the first 7 characters of `git hash-object <picture>` when the owner confirmed it.
  Confirmed = every named picture exists and its SHA matches; a picture changed since needs re-confirmation (the
  refusal names it).
- A screen change = a changed or planned file matching `ui.files` (to confirm the default; Recommended: as below,
  not every change):
  - `ui.files` set → its globs;
  - not set → the usual screen files `**/*.{html,css,scss,jsx,tsx,vue,svelte}`, plus any job whose spec has a
    `Targets:` line.
- Config (`scripts/lib/config.js`, the `ui` object, beside `screenshotLane`):
  `ui: obj({ screenshotLane, lookStep, uxReviewer, reference: obj({ url: httpUrl, pages: list(str) }, ["url"]), files: list(str) })`
  New rule `httpUrl` next to `httpsLink` (config.js:39): `http://` or `https://`, parses, has a hostname; loopback
  allowed but not required (a reference can be remote); message "must be an http:// or https:// URL".
  `reference.pages`: paths on it, paired by position with `screenshotLane.pages` (default: the same paths). Key name
  `reference` (to confirm; Recommended: `ui.reference { url, pages }`, pages paired by position, default the same
  paths, url validated by `httpUrl`). A bad value is refused naming the key, as every `ui` key today.
- Elements compared, every one in the target: each text block, glyph or icon, pill, button, row and column head.
  Properties, and nothing else (to confirm; Recommended: as listed):
  - glyph: the character or icon shown (a dot, an arrow, a check), its presence;
  - colour: `color`, `background-color`, `border-color`;
  - size: `font-size`, `font-weight`, the element's width and height, `padding`, `gap` (px);
  - row layout: which elements share a row, their order, alignment, wrapping.
- "Same" (to confirm the tolerance; Recommended: 1px measured, 2px from the picture): glyph and layout equal; a
  measured colour equal hex (alpha kept), a colour read from a picture by named colour only, never hex; a measured
  size within 1px; a size read from a picture within 2px at the picture's 1x scale.
- Result of each row: `same`, `fixed <commit>`, or `decision: <one-line question for the owner>`.
- `## Compare list` (the compare-first round's answers, in the spec after `## Spec values`), one line per difference:
  `- <element> <property>: today <value>, target <value> → <agreed value> (owner DD-MM)`; "no difference" when the
  round found none. A screen change's spec without it (to confirm; Recommended: the brief warns "no compare list:
  compare first was skipped" and goes on, so the in-flight dashboard part 3 specs keep building; a refusal later).
- Refusal text (test-writer, builder and `trickster story card brief`, BLOCKED / exit 1): `screen change without an
  owner-confirmed target picture: <spec path>` plus the reason (no Targets line, `<picture>` missing, `<picture>`
  changed since confirmed) and the files that made it a screen change.
- Code (to confirm; Recommended: yes): `isScreenChange(files, config)` and `readTargets(specText, root)` in a new
  `scripts/lib/ui-targets.js`; a `measure` mode in `shoot.js` (~15 lines): `node shoot.js measure <root> <fake|->
  <url> <selector>…` sends `{ styles: [{ selector, glyph, color, backgroundColor, borderColor, fontSize, fontWeight,
  width, height, padding, gap, top, left }] }` or `{ error }` over IPC.
- The refusal in code (to confirm; Recommended: yes): `trickster story card brief` refuses through `readTargets`
  when the card's Files are a screen change; the test-writer's refusal stays agent text (it runs before any card).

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

Agent files are capped at 40 lines (`test/phase4b-docs.test.js:41`); each budget keeps its file under the cap.
- `agents/builder.md` (36 lines; budget +4): step 1 adds "a screen change (card Files matching `ui.files`) needs
  the spec's owner-confirmed Targets; none: stop, BLOCKED, with the refusal text"; a new step 4b after step 4: "A
  screen change: run your screen, measure it against each target (reference page when it answers, else the
  picture), fix every glyph, colour, size or row-layout difference yourself (a visual-only fix is checked by its
  screenshot and measured row, never by a test reading CSS), list the rest as decisions; the 'Matches the targets'
  table in the hand-off". Step 4 adds one line: "A screen change: at the first visible change, a live preview on a
  free port (never the owner's dashboard port, never `--restart`), stopping itself after 30 minutes or at the job's
  end; its address as a story step". The report adds the "Checked:" line. Step 1's refusal joins its existing line,
  so the file ends at 40 lines at most.
- `agents/card-reviewer.md` (35 lines; budget +4): step 2 (L20-24) adds "A screen change: measure the targets
  yourself, never copy the builder's values; the 'Matches the targets' section; a difference the builder marked
  same or left out is a high finding"; step 3: the spec verdict includes the targets; the report adds "Checked:".
- `agents/test-writer.md` (31 lines; budget +3): steps 0-1 (L16-17) add the refusal, judged from the spec (a
  `Targets:` line, or `Touches:` and Test plan paths matching `ui.files`), before any test; and "a visual-only value
  (CSS, layout, colour) gets no unit test reading CSS: the compare list checks it by screenshot; behaviour does".
- `agents/ux-reviewer.md` (24 lines; budget +2): the input (L11-12) becomes "the branch, the spec, the
  card-reviewer's 'Matches the targets'"; a new line "Target matching is the card-reviewer's: taste ideas only,
  never a difference from the targets".
- `rules/feature-spec.md`: Q&A rule "Anything users see" adds "saved as `docs/specs/pictures/<spec>-N.png`, the
  spec's `Targets:` line with each picture's SHA when the owner confirms"; the template gets the `Targets:` line;
  the Checklist adds "Targets: a screen change names owner-confirmed pictures and a `## Compare list`"; Workflow
  step 1 adds "a screen change: compare first, today's screen measured against the targets, every difference in
  one Q&A round, the answers in `## Compare list`"; Workflow step 3 adds "a visual-only value is screenshot-checked
  against its target, not unit-tested; behaviour tests first".
- `skills/orchestrate/notice.md`: the Chain line (L35) gets "compare first (a screen change)" between the spec Q&A
  and `trickster:spec-reviewer`; step 3 (the `ui.uxReviewer` bullet): "A screen change: the card-reviewer's
  'Matches the targets'; its decision lines to the owner once; then `trickster:ux-reviewer` (taste) and the look".
- `skills/orchestrate/list.md` item 3: a screen change's spec Q&A includes the compare-first round.
- `skills/orchestrate/job-card.md`: Spec values add "a screen change: the spec's `## Compare list`, word for word";
  Extras: "target pictures: the spec's Targets line".
- `scripts/story/cards.js`: the card brief copies the spec's `## Compare list` (none on a screen change: the
  warning line of Spec values).
- `scripts/hooks/guided-collab.js` unchanged (the look stays).

## Test plan

Config (`test/target-compare.test.js`, unit, through `scripts/lib/config.js`'s validator):
  - `ui.reference` `{ url, pages }` and `ui.files` accepted; a remote `https://` and a loopback `http://` url both
    accepted; `reference` without `url`, an `ftp://` or unparsable url, `pages` not a list, `files` not a list of
    strings → refused naming the key; a config without either key unchanged (no migration step: both optional).
Screen-change rule (same file, unit, `isScreenChange(files, config)`): `ui.files` set → only its globs; not set →
  the default globs; no `ui` → never; Windows separators.
Targets line (same file, unit, `readTargets(specText, root)`, pictures in a temp folder with spaces and non-ASCII
  letters): every picture present with a matching SHA → the list; no line, a missing picture → the refusal reason;
  a picture changed after its confirmation (bytes rewritten, SHA differs) → "changed since confirmed", word for word.
Card brief (`test/journeys/story.test.js`): a card whose Files are a screen change and whose spec has no confirmed
  Targets → `trickster story card brief` exits 1 with the refusal text, no brief written; confirmed → the brief,
  which carries the spec's `## Compare list` word for word; a screen change whose spec has Targets but no
  `## Compare list` → the brief with the warning line (Spec values).
Compare first (`test/phase4b-docs.test.js`): `skills/orchestrate/notice.md`'s Chain line names "compare first"
  before `trickster:spec-reviewer`; `rules/feature-spec.md` names the compare-first round and `## Compare list`;
  `agents/test-writer.md` and `agents/builder.md` say a visual-only value is screenshot-checked, not unit-tested.
In-flight specs (`test/phase4b-docs.test.js`): every spec under `docs/specs/` with a `Pictures:` line or a
  `docs/specs/pictures/` path has a `Targets:` line whose pictures' SHAs match (guards the two dashboard specs).
Agent rules (`test/phase4b-docs.test.js`, beside its agent checks): `agents/builder.md` and `agents/test-writer.md`
  carry the refusal text; `agents/builder.md` and `agents/card-reviewer.md` name "Matches the targets" and the four
  properties; `agents/builder.md` says a reference that does not answer falls back to the picture (Source
  `picture`), never BLOCKED; `agents/builder.md` names the live preview, the free-port rule (never the owner's
  dashboard port, never `--restart`), the 30-minute self-stop and the story step; `agents/ux-reviewer.md` says taste
  only; `rules/feature-spec.md` template has `Targets:`; each agent file stays at most 40 lines; neutral words
  only (`test/phase1-neutral.test.js`, kept).
Measure (`test/target-compare.test.js` with the fake screenshotter): `measure <root> <fake> <url> <selector>…`
  returns the fake's styles as JSON; no playwright → the same "not installed" error as `shoot`; the parent killed →
  the child exits (as `shoot`); the test stops every child it starts.
Failing first: every test above fails today (no keys, no functions, no agent lines); the in-flight check passes once
  this PR's `Targets:` lines land, so it is written against a fixture spec without one.
Test files: `test/target-compare.test.js`, `test/journeys/story.test.js`, `test/phase4b-docs.test.js`,
  `test/phase1-neutral.test.js`
The real run: through Claude Code in this repository, a small dashboard change with a confirmed target: the compare
  first round lists every difference to the owner once; the story shows the live preview's address within minutes
  and the owner's dashboard keeps running; the build takes one round; the builder's hand-off holds the
  table and fixed its own obvious differences; the card-reviewer's review has its own table; a second change
  whose spec has no Targets line is refused by the test-writer and by `trickster story card brief`.

## Status

Spec draft 26-11 from the owner's answers of 26-11 (targets, order, independent comparison, the measured list, the
refusal, how a screen change is known), waiting for owner and spec review. Spec review applied 26-11 (agent line
budgets, the in-flight specs' `Targets:` lines, `httpUrl`, picture tolerances, who judges a screen change, later
parts, test lines). Owner 26-11: compare first (one Q&A round with every difference, the spec's `## Compare list`,
carried by the card brief); visual-only fixes screenshot-checked, not CSS unit tests; live preview while building.
To confirm, each with its recommended answer above: how the preview address reaches the owner; the `Targets:` line
form (SHA); `ui.reference`; the `ui.files` default; the properties and tolerances; the code helpers and
`measure`; the card-brief refusal; a missing `## Compare list`; themes and mobile
widths; who starts the reference page. Next: the owner's confirmations, then the test-writer.
