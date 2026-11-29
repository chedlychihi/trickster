<!-- template: spec -->
# Feature spec: UI rules, the web design, UX reference, visual template and taste rules every screen agent reads (story #364)

Feature: the first project's UI rules, ported as neutral product rules, and the picture check after a screen build
Goal: the dashboard draft was better than its build (owner 29-11) because no agent read a design rule, the owner's
  earlier picks or a template of the kind. Screen agents read the same four rules and the project's taste file, and an
  independent ux-reviewer compares the built screen with its target before the owner's Look.
Who: the owner (picks, Look), the main conversation (writes taste lines), `trickster:ux-reviewer`, `trickster:builder`
  and `trickster:test-writer` (read), every project with a UI.
Part of: #24 "rules restored"; parity rows 345, 346, 347 and 350 (`docs/parity.md`).
Owner Q&A 29-11 (3 picks, story #364): (1) taste per project, template shipped; (2) neutral ports of three rules plus a
  screens path rule; (3) the ux-reviewer, not the builder, runs the picture check.
Touches: new `rules/web-design.md`, `rules/ux-references.md`, `rules/visual-templates.md`, `rules/screens.md`,
  `rules/taste.md`; agents `ux-reviewer`, `builder`, `test-writer`; `skills/orchestrate/notice.md` and `batch.md`; this
  repo's `docs/rules/taste.md` and `.claude/rules/screens.md`; `docs/parity.md`; `test/phase4b-docs.test.js` (the RULES
  list); `trickster.config.json` (docs lane files and command).
Reuse: how a rule ships and loads (`rules/team-playbook.md` is a template, a project's own file under `docs/rules/`;
  `trickster rule rule:<name>` prints it, an override first); the agent texts' `trickster rule` pointers; `ui.files`
  and `ui.uxReviewer` (rule `feature-spec`); `trickster shot` for pictures; the references skill for UX lines.
Not included: the first project's game and chat-platform parts (card and embed rules, Satori pictures, its review page,
  its Screens catalogue and ratings, snapshot tests of templates); setup copying files into a project (the template is
  printed by `trickster rule rule:taste`, the project's file is made at its first taste line, as the team playbook is);
  a new `ui.*` config key; a before / after picture tool (row 322 stays); new tests that read CSS.
Open questions: none (decisions below).

## Spec values

- Files that ship (each starts with `# `, at most 150 lines, no first-project word or personal path: rules are scanned
  by `test/phase4b-docs.test.js`, and sentences of 8+ words occur in one file only: `test/fewer-tokens.test.js`):
  - `rules/web-design.md`, headings: `## Direction`, `## What a page says`, `## The system`, `## Banned`, `## States`,
    `## Screenshots`, `## A redesign`. The first project's table of values becomes the neutral defaults (4 px grid,
    type scale, radius, borders over shadows, one accent, status colours with an icon or a word, button/card/pill/row
    sizes); no game theme, no site theme. Screenshots by `trickster shot` (1440 and 390, light and dark when the project
    has both); states are empty, loading, error, very long text, many items, 0 / 1 / many. A project's own look
    is an override of this rule (`trickster doctor` lists it).
  - `rules/ux-references.md`, headings: `## Line`, `## Settings panel`, `## List`, `## Dashboard page`. Generic kinds
    only. Line shape: `- pattern · tool · link · YYYY-MM-DD · where it is used`; a pick against it ends `not used:
    <why>`; the owner's taste wins over a line; an entry past 6 months is researched again when its kind is next needed.
    Researched with skill `references`; a project adds kinds in its override.
  - `rules/visual-templates.md`, headings: `## Draft: two good choices`, `## Showing screens`, `## What approved
    screens share`, `## Approved screens`. A new screen or a big change starts from the closest approved screen of its
    kind and is drawn first: target drafts come as 2 good design choices, never 3 (owner 29-11), each drawn with
    sample data that fills it; a small change follows the template and is looked at. The list of approved screens
    is the project's own `docs/rules/approved-screens.md` (kind · screen · start from · picture), never in the core.
  - `rules/screens.md`, headings: `## Before a screen`, `## Load it on screen files`. Before: follow `web-design`,
    `visual-templates` and the approved screen of its kind, read `docs/rules/taste.md` when it exists, draw and look
    first, then build. Load: the one-line path rule a project adds (below).
  - `rules/taste.md` (the template): headings `## Who writes`, `## Line`, `## Lines` (empty). Who writes: the main
    conversation, in the feature's branch, once the owner answered. Line: `date · screen · what they chose · instead of
    what` (`over what` when they picked against a recommendation). Read before drawing or reviewing a screen. A taste
    seen twice becomes a rule line in the rule it belongs to, and its line ends `→ rule`.
- A project's taste is `docs/rules/taste.md` (the folder of its playbooks); absent is fine: agents read it only when it
  exists. No config key.
- Loading on screen files: a project adds `.claude/rules/screens.md`, frontmatter `paths:` its `ui.files` globs, one
  body line: read `trickster rule rule:screens`. Claude Code then loads it when a screen file is read. This repo
  has one: `paths` `scripts/dashboard/**`.
- Who reads what (one line each in the agent text; builder 39 lines now, so its line replaces words, at most 40 lines):
  - `trickster:ux-reviewer`: `rule:screens`, `rule:web-design`, `rule:ux-references`, `rule:visual-templates` and
    `docs/rules/taste.md` (replacing "the team playbook's taste lines");
  - `trickster:builder` and `trickster:test-writer`: on a screen change, `rule:screens` and `docs/rules/taste.md`.
  - The main conversation writes a taste line into `docs/rules/taste.md` (skill `orchestrate` batch.md, "Taste"
    bullet: no longer "the team playbook").
- Picture check (ux-reviewer, after the card-reviewer, when `ui.uxReviewer` is on and the story has confirmed
  Targets): it shoots the built screen with `trickster shot`, lays each result next to its target and compares them
  region by region (head, hero or first block, rows, side parts, controls, states, narrow width) against the four
  rules. Its last line of the hand-off and report: `Picture check: MATCHES` or `Picture check: CHANGES <n>`, each
  change one line (region, target, result, rule). CHANGES go back to the builder (one fix round, then re-checked)
  before the owner's Look (`ui.lookStep`); the builder never marks its own screen matching. The existing taste
  ideas stay (at most 3, after the picture check); neither step proposes a change to a confirmed target.
- orchestrate `notice.md` screen line: card-reviewer, then the ux-reviewer's picture check, its CHANGES to the builder,
  then the taste ideas, then the user's look.
- This repo's seeded `docs/rules/taste.md`: the template's headings and `## Lines`, with the first project's dashboard
  lines in neutral words ("Dashboard ..." for its QA dashboard) and the #342 owner picks of 29-11 (Board cards are
  units of work, goal rail, Group by main as lanes with a label column, In flight agent table, equal column widths,
  the main's short title as the chip, target drafts as 2 choices). At least 8 lines, each in the Line shape.
- Parity (`docs/parity.md`): rows 345, 346 and 347 become `done` with the rule file named; row 350 says the screens and
  visual-templates rules are ported and the application's own rules stay project-only. The "Core rows done" count
  follows (`trickster doctor --audit`).
- Old tests: `test/phase4b-docs.test.js` RULES list gains the five names (rewrite, spec line "Files that ship"); every
  other old test stays.

## Test plan

Rules (unit tests, `test/ui-rules.test.js`, no process, no temp folder):
  1. Each of the five rule files exists, starts with `# `, has its spec-named headings and is at most 150 lines.
  2. None names a first-project word or a personal path (shared patterns of `test/phase4b-docs.test.js`).
  3. `rules/taste.md` names the line shape; the template has no line under `## Lines`.
  4. `rules/screens.md` names the other three rules, `docs/rules/taste.md`, "draw" and the `paths:` stub with the
     `trickster rule rule:screens` line.
  5. `rules/visual-templates.md` says 2 good choices and `docs/rules/approved-screens.md`; `rules/ux-references.md`
     names the line shape.
Agent texts: ux-reviewer names the four rules and the taste file; builder and test-writer name `rule:screens` and the
  taste file; every agent file stays at 40 lines or less (the old test); ux-reviewer has the picture check, its
  region-by-region comparison with the target, both verdict lines and sends CHANGES to the builder before the look;
  `notice.md` names the picture check before the user's look; `batch.md` taste bullet names `docs/rules/taste.md`.
This repo: `docs/rules/taste.md` has the headings and at least 8 lines of the Line shape, none outside it, plus a
  line naming the #342 pick of 2 choices; `.claude/rules/screens.md` has `paths:` with `scripts/dashboard/**` and
  names `trickster rule rule:screens`; parity rows 345-347 are not `missing` and name their rule file.
  `trickster rule rule:web-design` (and the other four) prints the core file through the CLI.
Config: `test/ui-rules.test.js` is in the docs lane's `command` and `files` (`test/merge-train.test.js` names every
  test file).
Not testable by a test: that the picture check finds a real difference, and how a built screen looks (a screenshot and
  the owner's Look); the real run below.
Test files: `test/ui-rules.test.js`; `test/phase4b-docs.test.js` (RULES list).
The real run: through Claude Code on one screen story of this repo: the builder's build, then the ux-reviewer's
  `Picture check` line with at least one change quoted, and the owner's Look after the fix round.

## Status

Spec written 29-11 (story #364). Tests first: the commit "Tests first: #364 UI rules (failing)" on this branch, right after the spec commit. Built 30-11: the five rule files, the agent lines, notice and batch, this repo's taste file and path rule, parity rows; 59 tests of the affected files green.
