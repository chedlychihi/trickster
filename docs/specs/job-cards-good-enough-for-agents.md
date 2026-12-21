<!-- template: spec v4 -->
# Job cards and docs trickster writes, structured and short (#895, with #1091)

Feature: one short job card for every work profile, and one writing rule for everything trickster writes.
Targets: none (no screen changes).

## Goal

- Today a card is 8 sections of text, 1 to 5 KB, and copies its spec.
- Specs, hand-offs and reports are walls of text (owner 19-12, 21-12).

## Use cases

- A builder reads the goal, the reason and the finish in 3 lines → Spec value 3
- A builder works row by row: change, file, test → Spec value 3
- A builder reads exact values in the spec the card links → Spec value 4
- A builder reads the project's playbook before the job → Spec value 6
- An orchestrator saves a card with a gap and is told the gap → Spec value 5
- An owner opens a spec, hand-off or report and can scan it → Spec value 2
- A clone on any work profile writes the same card → Spec value 1

## User journeys

First and daily:
- 1. orchestrator writes the card 2. `card save` accepts it 3. builder reads card, traps, playbook and the linked spec sections → test: card-gaps
Failure and recovery:
- 1. a brief line, or a step's file or test, is missing 2. save names each gap and writes nothing 3. the fixed card saves → test: card-gaps
Another person or machine:
- 1. a clone on profile `light` saves 2. same shape, same refusals → test: card-gaps
Leaving and off:
- 1. a card saved in the old shape 2. `card show` prints it; `card review` and `codex run` ask to save it again → test: card-gaps

## Spec values

The owner's words:

1. 21-12: "One card structure in every mode ; but should be simpler as in \" trickster writes docs structured brief and smart\""
2. 21-12: "yes every doc/handoffs/files should be structured and written smartly , not just bunch oif text (i saw this is multiple docs you use)"
3. 21-12, approved shape: three brief lines (goal, why now, done when), one table of steps (change, file, test), one small "Know this" table.
4. 21-12, approved: the spec is linked, never copied; exact values live only there.
5. 11-12: "story card save refuses a card missing the brief, numbered steps with files, traps or worktree, naming what is missing"; 21-12 shape: a "Know this" row only when it applies.
6. 21-12: "Builders read the playbook". 11-12: reviewers' redundant or important findings feed it or a trap (#893 rule, owner yes).

## Card shape

```
# <title> (#<id>)
Goal       <what changes for the user>
Why now    <root cause or owner decision>
Done when  <the finish>

| # | Change | File | Test |
| Know this | |
```

| Part of the card | Content | Save refuses |
|---|---|---|
| Brief | the three lines, each with text | a missing or empty line, named |
| Steps | numbered rows; Change names the function; old tests to update are rows too | no row; a row with no file, or no test (`none: <why>` counts) |
| `Know this` | rows only when they apply: `Spec` (path, sections), `Reuse`, `Traps`, `Don't touch`, `Work in` (branch, worktree), `Targets` (screen job), `Probe` | nothing |
| Risk table `Can fail`, `Test` | only a risky job: the five failure modes for a `runtime.protected` file, `First real run` on the risky route | a missing required row, named |

- Gone: the 8 sections, `Extras`, copied spec values, copied "You'd accept when" (its picks go into the spec and `Done when`).
- `card brief` still appends the spec's `## Compare list` for a screen job, generated, never typed.
- A Codex job drops the `Work in` row; a cloud build ignores it.
- The test-writer drafts the step rows where it runs; else the orchestrator writes them.

## Readers of the card

| Reader | File | From the new shape |
|---|---|---|
| parse, check | `card-shape.js` (new), `cards.js` | replaces `SECTIONS`, `sectionsOf`, `check` |
| `card review` | `cards.js` | unmet: a step whose File did not change (the Test column never meets it); allowed: File and Test; barred: `Don't touch` |
| screen targets | `cards.js` `targetComparison` | screen files from File; specs from `Spec` |
| route, night size, failure modes | `route.js`, `cards.js` | files from File; size is the row count; "N changed lines" from Change |
| start overlap, ship's undeclared files | `cli-cards.js`, `overlap.js` | File column |
| spec clashes, story branch rule | `specs.js`, `extras.js` | File column; `FORMAT n` from Change |
| Codex kind and Targets | `codex/kinds.js`, `ready-check.js` (passes a file list) | File column; `Targets` row |
| Codex run | `codex/jobs.js` | new check; drops `Work in` |
| first use | `first-use.js` | `First real run` row, else the spec's section |
| cloud brief, Codex review, presence | `card-rules.js`, `codex/review.js`, `story-data.js`, `store.js` | no change: whole text or presence |
| people and agents | `job-card.md`, `builder.md`, `card-reviewer.md`, `notice.md`, `feature-spec.md`, `design-probe.md` | texts name the new rows |

Cards already saved: no converter, no second parser. Only the file list falls back to an old `## Files`, so overlap stays protected.

## Writing rule

One home: `rules/doc-templates.md`, new `## Writing`. It binds what trickster writes or asks an agent to write, never a user's own words.

- Answer first.
- Two or more attributes: a table. Else bullets, or numbered steps.
- No paragraph over two sentences.
- Each fact once; link, never copy.

| Document | Points to the rule from |
|---|---|
| hand-offs, agent reports (first) | `rules/agent-reports.md` (every agent file already points there after #830) |
| job cards, change notes | `job-card.md` |
| specs | `rules/feature-spec.md` template |
| story notes | `rules/story-writing.md` |
| session reports | `skills/session-end/SKILL.md` |
| Codex answers | `codex-prompt-rules.md` (one line: a sandbox may not reach the rule) |

## Reading the playbook

| Reader | Reads with the traps |
|---|---|
| builder, Codex job | `playbook.team`, when the file exists; then only the card and its `Spec` sections |
| test-writer | the same: playbook lines bind test files |

A class seen twice in verdicts, or an important finding, goes to the lesson home (`playbook-loop`). Automation stays in #982.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The new card: parse, check, review, route | 4 |
| B | Other code readers | 3 |
| C | Card and agent texts | 4 |
| D | Writing rule | 3 |
| E | Tests and note | 2 |

One branch, one PR, 16 items.

## Build items

| Item | Build |
|---|---|
| A1 | `scripts/story/card-shape.js` (new): parse and gaps; it joins the router's risky paths (`config-router.js`) |
| A2 | `cards.js`: drop the section code; `review`, `targetComparison`, a `filesOf` with the old `## Files` fallback |
| A3 | `route.js`: files, line count, step count, risk rows |
| A4 | `cli-cards.js`: `check` and `save` use the parser; `Probe` row replaces the `Probe:` note |
| B1 | `overlap.js`, `specs.js`, `extras.js` use `filesOf` |
| B2 | `codex/kinds.js`, `ready-check.js` |
| B3 | `first-use.js`, `codex/jobs.js` (old shape refused, `Work in` dropped) |
| C1 | `job-card.md`: the shape, rules lines, playbook, cloud line |
| C2 | `builder.md`, `test-writer.md`, `codex-prompt-rules.md`: playbook, step rows |
| C3 | `card-reviewer.md`, `notice.md`: steps and the linked spec, not card sections |
| C4 | `feature-spec.md` (accept picks), `design-probe.md` (`Probe` row), `playbook-loop.md` (lesson line) |
| D1 | `doc-templates.md` `## Writing` |
| D2 | `agent-reports.md` pointer: hand-offs and reports |
| D3 | pointers in `feature-spec.md`, `story-writing.md`, `session-end/SKILL.md`, `job-card.md`, `codex-prompt-rules.md` |
| E1 | `test/helpers/card.js` (new): one builder of a valid card; fixtures use it |
| E2 | lane entry, `docs/changes/895-job-cards.md` |

## Touches

| What | Files |
|---|---|
| Code | `scripts/story/{card-shape,cards,route,cli-cards,overlap,specs,extras,first-use,ready-check}.js`, `scripts/codex/{kinds,jobs}.js`, `scripts/lib/config-router.js` |
| Texts | `rules/{doc-templates,agent-reports,feature-spec,design-probe,playbook-loop,story-writing}.md`, `agents/{builder,test-writer,card-reviewer}.md`, `skills/orchestrate/{job-card,notice}.md`, `skills/session-end/SKILL.md`, `skills/codex/codex-prompt-rules.md` |
| Old tests | about 33 files and helpers with cards in the old shape: fixtures rebuilt, assertions on section names rewritten |
| Size limits | `builder.md` and `notice.md` are over the 6 KB limit: each may grow 400 bytes at most |
| Lanes | `story`, `unit`, `codex` |
| #830, lands first | shares `agent-reports.md`, `builder.md`, `test-writer.md`, `card-reviewer.md` |
| #934 | shares `feature-spec.md`, `notice.md`: other lines; merge main before shipping |
| #1135, merges last | shares `cards.js`, `cli-cards.js` and moves tests; it moves the new tests too |

## Alternatives and non-goals

- Not chosen: parsing both shapes (two readers for cards that live days).
- Not chosen: an off switch for the check (one structure for all).
- Not included: rewriting existing documents; a check on a user's prose; checking that trap lines are the right ones.

## Design probe

Uncovered: a fix with no spec has no `Spec` row, so its exact values sit in Change cells.
General form: one parser, one writing rule; every reader and every document points at them.
Wins: shorter cards and reports now; later #982 can fill the `Traps` row.
Cost: about 33 test files once; the playbook read on each builder and test-writer start (here 7 KB).
Changeability: a new row is one line in `card-shape.js` and one in `job-card.md`.

## Rollout

No config or state change. An older pinned copy reads new cards' files as none, so save a card again after going back.

## Contract

- `card check`, `card save`: new shape and new `Card is missing: …` names.
- `card review`: `Unmet step <n>` lines replace unmet bullets.
- `card brief`: unchanged first line.

## Test plan

Journey card-gaps (`card-gaps.test.js`), new, real CLI in a temp project with spaces and non-ASCII letters:
1. A valid card saves and shows, on `normal` and `light` alike.
2. Refused: each missing brief line; a row with no file; a row with no test; nothing written.
3. A protected file without its five risk rows, and a risky card without `First real run`, are refused.
4. Old card: `show` prints; `review` and `codex run` ask to save again; overlap still sees its files.
5. Codex job input has no `Work in` row.
Rules (unit tests):
- `review`: unmet when only the test file changed.
- route, step count, kind and Targets read the new shape; `\|` inside a cell.
- agent and Codex texts name the playbook; each document's source points to the writing rule.
Test files: `card-gaps.test.js`

## Open questions

1. Should save still refuse a card with no `Traps` or `Work in`? Recommended: no, as the 21-12 shape says; the card rules ask a builder card to carry `Work in`.
2. Add a `doctor --audit` warning, never a refusal, for a spec paragraph over two sentences (`## Spec values` and quotes skipped)? Recommended: later, as its own story; it is not in the 16 items.

## Critique

## Status

- Redesigned 21-12 to the owner's shape; spec only, no code, no tests.
- Old critic findings: 2 and 6 still apply and are covered; 3 applies to `Work in` only; 5's off switch stays declined; 1, 4, 7, 8 are settled.
