# Feature spec: agree on behaviour before code

Every new feature or behaviour change starts with a short spec, decided **with the user in deep question rounds** (question tool, never a wall of text) and approved **before any code**; which bug fix needs one: skill `orchestrate`, `notice.md`, "Small fix".

## The rounds

- **Read first**: code, notes, specs. `Concepts:` takes only the sides that apply, established names (problem: layout shift; design: progressive disclosure; code: shared component), else `none known`, never a made-up name.
- **When**: as the story's turn comes, live with the user; for a night run or an Away block in its preparation. By day: the first story above the line not started, held or waiting, once a builder is free. No spec is written ahead. The other builder keeps going during the rounds.
- **Deep rounds**: no limit on questions or rounds (a round may take several question-tool calls). If the story has it:
  - goal and better concept: what the user really wants, comparable tools, what can be simpler or go;
  - design choices: smallest version or dropping the story; the recommended design (what the user gets, loses, pays); a third only if really different; what stays out;
  - daily use and screens: steps, what the user sees, rough looks, small comforts;
  - edge cases and failures: who may do what, settings, start and end.

  Recommended first "(Recommended)", one sentence per option. A change to something agreed is shown as old and new.
- **The end**: each round digs into the last answers, until no open decision is left and the user has nothing to add (the last round asks that, with no summary of its own: the spec file shows the decisions). On "enough" the open ones are shown once with their recommended answers: one yes makes them the user's answers, or the story is saved. An open round is the story's `--needs` line, cleared with its answer.
- **Who decides**: with the user there, Claude decides alone only technical details (files, structure, wording); all that changes what the user sees, gets or pays is asked.
- **Record**: `story log <id> --kind note` per round; when the rounds are finished: `story log <id> --kind decision --first-round --source "<their words>" "<what>"`.
- **Who gets them**: a story whose answers change what the user gets; any other gets "one way only: X, say no to discuss", recorded as its first round.
- **Idea**: recorded at once; its rounds end with "spec now or save" (front of the line, or the Inbox with its answers).
- **Groups**: related stories get their rounds together; a big or risky story also gets rounds of its own. Answers may come early, the spec never; at the turn Claude checks them against merges since and asks only what changed, old and new.
- **Assess and references**: offered in one line of a round only when they pay off, with the reason. A yes starts skill `assess` (approach before the build and before the spec's yes; screen or result after), also a step on the story, for fixes too: "Assess the approach", "Assess the screen" or "Assess the result".
- **Order: rounds, draft, critic, yes**: the draft is committed on the story's branch; `trickster:spec-reviewer` (critic) reads it in full, at most 8 findings. A finding that changes what the user gets is a round of its own before the yes. `trickster story spec-ready <id> --agreed` writes `Owner: agreed <dd-mm>, values <hash8>, main <sha9>`; no job card, test-writer, builder or Codex job starts before it. Changed `## Spec values` ask one question (risky: critic first). Stale (`spec-ready <id> --changes`): nothing affected → `--still-right "<why>"`; else ask again.
- **Findings**: under `## Critique` a head `Critic: spec-reviewer <model> at <sha>, <n> findings`, then a line per settled finding (`- 1: <finding> → Spec value <n>`, `declined: <reason>` or `owner: <answer>`). Only lines under the newest head count, if it names the recorded read's commit and number; any "- " line counts. A risky spec whose answers added or reversed a value is read once more, then one round at most.
- **Unattended (night run or Away)**: unfinished rounds wait, no spec, no build, also with a first round answered. After finished rounds a finding of the critic takes the recommended answer, a "Chosen for you" line (only unattended), named in the recap; risky still waits for the yes. Line: `Owner: recommended answers, unattended <dd-mm>, values <hash8>` (`spec-ready <id> --unattended`).
- **In the draft**: `## Use cases` and `## User journeys` from the code, the request and the answers. A bug fix states one
  `Use case:` line in its head: the use case it breaks.
- **Anything users see**: a drawing shown with a round's questions, at `docs/specs/pictures/<spec>-N.png`, then
  saved with `trickster story drawings save <spec> <file>…` (never committed; the line takes the piece it prints);
  the spec's `Targets:` line carries its SHA when the owner confirms. A screen story without a target or reference:
  `trickster:ux-reviewer` before the spec is final: section sheets, plus `ui.reference`'s screen when set; way: `orchestrate/ux-draw`. Never ship a mock-up as product code.
- The yes: a line per template section and on what the tests check, `## Parts`, journeys, reuse and screens, the spec file and pictures sent (rule `chat-messages`, point 3): build it / change something.
- The question tool also outside a spec: two designs, a risky action (live data, a deletion, someone else's branch), review findings.

## Workflow

`trickster:spec-writer` writes specs, small ones you may
1. **Spec** from the rounds' answers, written by rule `doc-templates`, saved as `docs/specs/<feature>.md`: the filled
   template (`## Spec values`: the user's values, word for word; a shared spec's first heading lists its stories as `(#12, #13)`). A fix keeps every heading: one use case, and `none: <reason of at least 4 words>` for each journey or Design probe label that does not apply; Touches and Contract are filled in full.
   A screen change: compare first; EVERY difference to a target in one Q&A round; answers in `## Compare list`.
2. **Critic and checklist** (below) on the spec (skill `feature-build` step 3).
3. **Tests first**: before any feature code the Test plan becomes failing journeys and rule tests, the branch's
   **first commit**, a later part's when that part starts ("Tests first: <feature> (failing)": the subject, or a body line under a project's subject form; refused: BLOCKED).
   On the normal route (and a tiny-route card) the builder writes the failing tests first; risky routes keep `trickster:test-writer`.
   Git order is the proof, no fact line.
   At `builders` 0 the main conversation builds; `check --light` and ship record `built`, no forced fact.
   Codex jobs keep the test-writer.
   A visual-only value is screenshot-checked and measured against its target, never unit-tested by reading CSS;
   behaviour still gets tests first.
4. **Build** until those tests pass; affected tests on the PC first, plus the final check when `builderCheck` says so. the card names PC or GitHub.
5. **Preview at the end**: Claude reads every screen or output itself first and fixes what reads wrong; then the
   user's look (a UI).
   Something a person uses gets **one real run** their way (from the release, through Claude
   Code, a fresh project for an install) before it is done: a fake terminal never replaces it.
6. **PR** at `built`, a feature's too. One feature in flight; never a PR built on another open PR.

## Template

```
<!-- template: spec v4 -->
Feature: <name>
Targets: docs/specs/pictures/<spec>-1.png@<sha7>, -2.png@<sha7> (owner confirmed); reference <page path>; under it `Way:`, `States:`, `Components:` (rule `component-sheet`)
Goal: <one sentence, the user's problem; it and `Feature:`: no quote, date or story number>
Concepts: problem <name>; design <name>; implementation <name>; code <name>
What it is: <a whole sentence that says what the reader gets; the story window shows these four>
Why: <what is wrong today>
How it works for you: <what you do and see>
What changes: <what is better after; the four follow the spec>
Who: <who uses it, how often>
Use case: <a fix only: the one use case the bug breaks>
Flow:
  1. <who> does <what> in <where> → <exactly what they see>
Who can do what: <each action: who may do it; what anyone else gets>
Created / changed: <data, files, messages, and at which step (nothing before a confirmation?)>
Ends / cleanup: <when each thing created goes; jobs; the feature off>
Settings: <name, default, where>   (none = say none)
Notifications: <who is told, how often, never in which case>
Reuse: required, before the rounds, from `trickster map parts <folder>`: per piece, the function it extends (file:function, the variant as data) or "new: none exists" + the folder
Not included: <what this deliberately does not do>
Open questions: <the 2-3 decisions for the user>
Chosen for you: <unattended only: answers taken for the critic; shown with the yes>
```

```
## Use cases   (1-15 lines, from the code and the rounds; `->` works for `→`; an indented line continues the one above)
- <who> wants <goal> when <situation> → Spec value <n> | Not included | follow-up #<id>

## User journeys   (the four labels, once each, in order; a line per journey)
First and daily:
- 1. <step> 2. <step> → test: <name of a "Journey <name>" in the Test plan>
Failure and recovery: <journeys, or none: <reason of at least 4 words>>
Another person or machine: <journeys, or none: same as First and daily above>
Leaving and off: <journeys, or none: <reason>>
(at most 30 lines, 600 characters a label)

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
<2-3 options weighed in the rounds, why one won, what is left out>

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
`**/*.{html,css,scss,jsx,tsx,vue,svelte}`, plus a job whose spec has a `Targets:` line. Read every named picture and verify the first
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
`TRICKSTER_PARENT_PID`). Same selectors and viewport on own/reference pages;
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

- **Abuse**: who can trigger it; a false claim, spam, someone else's item?
- **Races**: two users, or one twice, or a scheduled job, at the same second.
- **Lifecycle**: everything created ends; a sweep catches orphans.
- **Interactions**: what else edits or sweeps the same state.
- **Permissions and settings**: refusals say why and where; defaults safe on a live system.
- **Failure**: a service fails halfway: what is left or retried?
- **Migration**: data that already exists.
- **Tests**: every flow step, refusal, race and cleanup has its Test plan line; test files in backticks.
- **Design probe**: rule design-probe.
- **Docs**: the notes the change touches (`runtime.docsMap`).
