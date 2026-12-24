# Feature spec: agree on behaviour before code

Every new feature or behaviour change starts with a short spec the user approves **before any code**; a bug
fix gets a short spec and one Q&A round.

The spec is built **with the user in a Q&A session** (question tool), never a wall of text; the template is Claude's checklist.

## Q&A rules

- **First read what's there**: code, notes, specs, and where the concept already exists.
- **Something a person uses** (an install, an update, a command, a page): the first round asks how comparable tools do
  it, and the spec follows that unless the user decides otherwise.
- **Scope round (a Feature only)**: before its draft, one question-tool round of at most 3 questions on the goal, who it is for and what stays out of scope; what the request already answers is not asked, and with nothing left to ask there is no round. A Fix has no scope round.
- **Order: draft, critic, Q&A**: the main conversation drafts the spec from the code, the request and the scope answers, commits it on the story's branch; the `trickster:spec-reviewer` (critic) reads that commit, reports at most 8 findings, its stop records the `critiqued` fact; each finding gets a line in `## Critique` (`→ Spec value <n>`, `declined: <reason>` or `owner: <answer>`); then the Q&A round (one for a fix, full for a feature or risky work), its open points from those lines. The owner's yes is written down with `trickster story spec-ready <id> --agreed`: it adds `Owner: agreed <dd-mm>, values <hash8>, main <sha9>`, commits it and records the fact. The agreeing round shows `## Parts`, journeys, reuse and screens; `spec-ready <id>` lists what would stop a build. A value added or reversed after the critique gets a last read by a new `trickster:spec-reviewer`. No job card, test-writer, builder or Codex job starts before it; a changed `## Spec values` asks the critic and one question, before and after. Stale (a merge since `main` touched its area: `spec-ready <id> --changes`): nothing affected → `--still-right "<why>"`, no question; else a round.
- **Unattended (night run or Away)**: the critic still runs, open points take the recommended option, the line reads `Owner: recommended answers, unattended <dd-mm>, values <hash8>` (`trickster story spec-ready <id> --unattended`); the return report lists those points.
- **Draft first**: before round 1, draft `## Use cases` and `## User journeys` from the code and the request; round 1
  shows the draft and asks what is wrong or missing. The owner never writes them from scratch. A bug fix states one
  `Use case:` line in its head: the use case it breaks.
- **Short rounds of 3-4 questions** (fewer for a small change, more for a shared concept): goal and daily use; flow
  and screens; who may do what, abuse, races; lifecycle, settings, notifications; reuse and refactor; edge cases and
  failures; for a UI, a UX round (rough looks beside 3-5 references of the same use case) and a quality-of-life
  round. The spec review's picks come in the last round. Options: 2-4, the recommended first "(Recommended)", one
  sentence each on what it changes.
- **Anything users see**: a drawing shown with that round's questions, at `docs/specs/pictures/<spec>-N.png`, then
  saved with `trickster story drawings save <spec> <file>…` (never committed; the line takes the piece it prints);
  the spec's `Targets:` line carries its SHA when the owner confirms. A screen story without a target or reference:
  `trickster:ux-reviewer` before the spec is final: section sheets, at
  `docs/specs/pictures/<spec>-N.png`, plus `ui.reference`'s screen when set; way: `orchestrate/ux-draw`. The owner says what is off in Q&A. Never ship a mock-up as product code.
- **Never ask** what the rules decide, technical choices or exact wording: pick the default, name it in the summary.
- After the rounds: a summary of one line per template section, one line on what the tests will check (the Test
  plan, decided from the answers, never asked), the spec file and its pictures sent (rule `chat-messages`, point 3), and one last question: build it / change something. The last round
  also asks "you'd accept when…" (multi-select): the picks go into the spec and the card's `Done when`.
- Same Q&A outside a spec: two designs, before a risky action (live data, a migration, a
  deletion, someone else's branch), after each refine round, and to pick review findings (multi-select).

## Workflow

`trickster:spec-writer` writes specs, small ones you may
1. **Spec** from the Q&A rounds, written by the writing rule (rule `doc-templates`), saved as `docs/specs/<feature>.md` (`<!-- template: spec v4 -->` first): the filled
   template, `## Use cases`, `## User journeys`, `## Spec values` (the exact values the user fixed, word for word; a shared spec's first heading lists its stories as `(#12, #13)`), `## Touches`, `## Alternatives and
   non-goals`, a `Design probe` section, `## Rollout`, `## Contract`, `## Test plan`, `## Status`. A fix fills Touches and Contract only; the
   others are for a feature. Older `spec`, `spec v2`, `spec v3` markers stay valid.
   A screen change: compare first, today's screen measured side by side against every target; EVERY difference in
   one Q&A round (take target, keep today's, or a value); answers in `## Compare list`, one line per element/property.
2. **Critic and checklist** (below) on the spec: the critic always runs, the refinement readers are an offer (skill `feature-build` step 3); risky routes keep
   the security spec review.
3. **Tests first**: before any feature code the Test plan becomes failing journeys and rule tests, the branch's
   **first commit** ("Tests first: <feature> (failing)"). They fail because the feature is missing, never a typo.
   Form: that line stands as the subject. A project whose commit rule asks another form gets a subject in its form and a
   body line "Tests first: <what>"; the gate counts the line anywhere in the message. Refused with the body line too:
   report BLOCKED, never `--no-verify`.
   On the normal route the builder writes the failing tests first; risky routes keep `trickster:test-writer`.
   The hook records its last report line `fact: tests-written …` with the failing count; normal and tiny-route cards open before it.
   In Light mode the main conversation builds; `check --light` and ship record `tests-written` and `built`, no forced fact.
   Risky cards and builder briefs require the test-writer's fact; Codex jobs keep the test-writer.
   A visual-only value is screenshot-checked and measured against its target, never unit-tested by reading CSS;
   behaviour still gets tests first. Missing/unconfirmed Targets: refuse before tests or code.
4. **Build** until those tests pass; affected tests on the PC first, plus the final check when the work profile's `builderCheck` says so. the card names PC or GitHub (#956).
5. **Preview at the end**: Claude reads every screen or output itself first and fixes what reads wrong; then the
   user's look (a UI). A behaviour refinement starts with its test; a visual one uses screenshots.
   Something a person uses gets **one real run** their way (from the release, through Claude
   Code, a fresh project for an install) before it counts as done: a fake terminal never replaces it.
6. **Status**: at each session's end `## Status` says what is done, next and open, enough to continue from.
7. **PR** at `built`, a feature's too (trickster ships; "How it was tested": the Test plan's journeys). One feature
   in flight; never a PR built on another open PR.

## Template

```
<!-- template: spec v4 -->
Feature: <name>
Targets: docs/specs/pictures/<spec>-1.png@<sha7>, -2.png@<sha7> (owner confirmed); reference <page path>; under it `Way:`, `States:`, `Components:` (rule `component-sheet`)
Goal: <one sentence, the user's problem; it and `Feature:`: no quote, date or story number>
Who: <who uses it, how often>
Use case: <a fix only: the one use case the bug breaks>
Flow:
  1. <who> does <what> in <where> → <exactly what they see>
Who can do what: <each action: who may do it; what anyone else gets>
Created / changed: <data, files, messages, and at which step (nothing before a confirmation?)>
Ends / cleanup: <when each thing created goes; jobs; the feature off>
Settings: <name, default, where>   (none = say none)
Notifications: <who is told, how often, never in which case>
Reuse: required, before the Q&A, from `trickster map parts <folder>`: per piece, the function it extends (file:function, the variant as data) or "new: none exists" + the folder
Not included: <what this deliberately does not do>
Open questions: <the 2-3 decisions for the user>
```

```
## Use cases   (1-15 lines, drafted before round 1; `->` works for `→`; an indented line continues the one above)
- <who> wants <goal> when <situation> → Spec value <n> | Not included | follow-up #<id>

## User journeys   (the four labels, once each, in order; a line per journey)
First and daily:
- 1. <step> 2. <step> → test: <name of a "Journey <name>" in the Test plan>
Failure and recovery: <journeys, or none: <reason of at least 4 words>>
Another person or machine: <journeys, or none: same as First and daily above>
Leaving and off: <journeys, or none: <reason>>
(at most 30 lines, 600 characters a label; `work.profiles.<name>.specCases` `block` | `warn`: light warns)

## Parts   (`| Part | One concern | Build items |`; over 8 items the spec may suggest part PRs)

A spec whose `Grouped in:` line names a story that still stands alone is refused with the command (`story put <x> into <y>`).

## Spec values   (the user's exact values, numbered `1. `)

## Touches   (from `trickster map touches <files>`; the spec-reviewer re-runs it)
**Files and callers**: the files and functions the change edits, each with its callers
**Gone or changed**: `gone|changed \`<thing>\` (<part>); …` or `none: <why>`
**Old tests**: `| Test file | Do | What, or into which test | Part |`, Do update/drop/merge/keep (`trickster tests old <id>`; may sit in `<spec>-data.md`)
**Lanes**: those the files select
**Build items**: the count (night size)
**In flight**: open stories and PRs changing the same files (story list, `gh pr list`); which lands first

## Alternatives and non-goals
<2-3 options weighed at the Q&A, why one won, what is left out>

## Design probe
Uncovered: <use cases the spec misses; each ends: Spec value n | Not included | follow-up #<id>>
General form: <the shared model or code it uses, or the follow-up that creates one; what else could reuse it>
Wins: <the small step that pays now; what this makes possible or cheaper later>
Cost: <time, tokens, CI minutes, owner attention: where the waste is and what removes it>
Changeability: <the one place the next change goes; what is data, not code; what would make it heavy>
Loop: <what opens it, closes it, who notices it open | none: <reason>>

## Rollout
<pin window: can the pinned copy read the new config or state; the migration step; what undoes it>

## Contract
<CLI flags, config keys, output lines and messages users, hooks or tests depend on: kept, changed or removed; the readers of a changed or removed one go in Touches>

## Test plan
Journey <name> (<test file>):
  1. <who> <does what> → <effect to assert>
  2. Refused: <who / when> → <what they're told>, nothing created
  3. Race: <two at the same second> → <exactly one result>
  4. Cleanup: <time passes / the feature off> → <what is gone>
Rules (unit tests): <pure functions and their edge cases>
Test files: `<file>`, … (each in backticks)

## Status
<per session: done, next, open questions>
```

## Screen comparison

Without `ui`, this flow is off. A screen change has planned/changed files matching `ui.files` when set; otherwise
`**/*.{html,css,scss,jsx,tsx,vue,svelte}`, plus a job whose spec has a `Targets:` line. The builder uses the card's File column;
the test-writer uses the spec's Targets, Touches and Test plan paths. Read every named picture and verify the first
7 characters of `git hash-object <picture>` against its confirmed SHA (including `-N.png` shorthand).
Missing line, picture or matching SHA: BLOCKED, `screen change without an owner-confirmed target picture: <spec path>`
plus `no Targets line`, `<picture> missing` or `<picture> changed since confirmed`, and the screen files. No tests/code.
Only the owner confirms a target or decides; never redraw a target to match the build or call an unfixed
difference same. The spec-reviewer flags `not buildable: no target` until confirmed.
Words only: `Words: "<old>" → "<new>"; … (owner confirmed)` replaces `Targets:` (visible text); ship and merge refuse any other change.

`## Compare list`, after `## Spec values`, holds each answer word for word:
`- <element> <property>: today <value>, target <value> → <agreed value> (owner DD-MM)`; `no difference` when none.
The card brief carries it verbatim; when missing, warn `no compare list: compare first was skipped` and continue.

Builder and reviewer each compare every text block, glyph/icon, pill, button, row and column head. Section sheets: rule `component-sheet`. Whole page:

- glyph: character/icon and presence; colour: `color`, `background-color`, `border-color`;
- size: `font-size`, `font-weight`, width, height, `padding`, `gap` (px);
- row layout: shared row, order, alignment, wrapping.

Use the screenshot lane child `node shoot.js measure <root> <fake|-> <url> <selector>…` (pass the parent pid in
`TRICKSTER_PARENT_PID`); it resolves the project's Playwright. Same selectors and viewport on own/reference pages;
`ui.reference.pages` pairs by path with `ui.screenshotLane.pages` (an entry's `path`), defaulting to those same paths.
Never start the reference page; if absent or silent, measure your page and read the picture, Source `picture`, never
BLOCKED. Same means equal glyph/layout; measured colours equal hex with alpha kept, picture colours named only,
never hex; measured sizes within 1px, picture sizes within 2px at 1x. Compare font-weight exactly.
Fix obvious differences and remeasure; unclear pictures, disagreeing targets or conflicting spec values become
owner decisions. Each remaining reviewer difference is a finding (the usual 2 fix rounds) or a decision.
Both hand-off and review have one table per target:

```
## Matches the targets
Target: docs/specs/pictures/<spec>-2.png | reference <url><page> (measured) | own page <url><page>
| Element | Property | Target | Built | Source | Result |
| <element> | <property> | <target value> | <built value> | measured/picture | same / fixed <commit> / decision: <one-line question for the owner> |
Checked: <n> elements, <n> same, <n> fixed, <n> decisions.
```

The short report carries the Checked line; the main conversation asks once about decisions, then the UX round
(`ui.uxReviewer`, skill `orchestrate`: `ux-built.md`) and the user's look (`ui.lookStep`). The builder serves its first visible change as a live
preview on a free port (never the owner's dashboard port, never `--restart`), posts the address as a story step for
the dashboard agent line; self-stop after 30 minutes or job end. Stop preview/measure children before reporting.
With the brief line `Look: first` it also stops there for the owner's first look (skill `orchestrate`, `notice.md`).

## Checklist (on every spec)

- **Abuse**: who can trigger it? What stops a false claim, spam, or an action on someone else's item?
- **Races**: two users, or the same one twice, at the same second; a scheduled job at the same time.
- **Lifecycle**: everything created has an end, and a sweep catches orphans.
- **Interactions**: what else edits, refreshes or sweeps the same state; search for its keys.
- **Permissions and settings**: refusals say why and where; defaults safe on a live system.
- **Failure**: an outside service or the database fails halfway: what is left, retried or cleaned?
- **Migration**: what happens to data that already exists when this deploys.
- **Tests**: every flow step, refusal, race and cleanup has its Test plan line; the test files named in backticks.
- **Targets**: a screen change names owner-confirmed pictures with matching SHAs and a `## Compare list`.
- **Design probe**: rule design-probe.
- **Use cases and journeys**: every use case ends in a Spec value, Not included or a follow-up; every journey has its test.
- **Docs**: the notes the change touches (`runtime.docsMap`).
