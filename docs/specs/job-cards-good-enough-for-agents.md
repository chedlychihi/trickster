<!-- template: spec v4 -->
# Job cards and docs trickster writes, structured and short (#895, with #1091)

Feature: one short job card for every work profile, and one writing rule for everything trickster writes.
Targets: none (no screen changes).
Threat model: a sloppy card writer. Bug classes: the parser fails open (no or two tables, CRLF, BOM, extra cells, `\|`, a table in a code fence), or a protected or risky file in a shape the File column parser misses and so skips failure modes, route and overlap.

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
- 1. a brief line, a step's file or test, or `Work in` is missing 2. save names each gap and writes nothing 3. the fixed card saves → test: card-gaps
Another person or machine:
- 1. a clone on profile `light` saves 2. same shape, same refusals → test: card-gaps
Leaving and off:
- 1. a card saved in the old shape 2. `card show` prints it; `brief`, `review` and `codex run` ask to save it again → test: card-gaps

## Spec values

The owner's words:

1. 21-12: "One card structure in every mode ; but should be simpler as in \" trickster writes docs structured brief and smart\""
2. 21-12: "yes every doc/handoffs/files should be structured and written smartly , not just bunch oif text (i saw this is multiple docs you use)"
3. 21-12, approved shape: three brief lines (goal, why now, done when), one table of steps (change, file, test), one small "Know this" table.
4. 21-12, approved: the spec is linked, never copied; exact values live only there.
5. 11-12: "story card save refuses a card missing the brief, numbered steps with files, traps or worktree, naming what is missing"; 21-12 shape: a "Know this" row only when it applies.
6. 21-12: "Builders read the playbook". 11-12: reviewers' redundant or important findings feed it or a trap (#893 rule, owner yes).

## Card shape

One full card. This is the grammar:

```
# Cart total rounds wrong (#12)
Goal       The cart shows the total the shop charges.
Why now    Rounding happens per line; customers see a cent too much.
Done when  The total matches the invoice for every cart in the fixtures.

| # | Change | File | Test |
|---|---|---|---|
| 1 | `total()` rounds once, after the sum | `src/cart.js` | `test/cart.test.js` |
| 2 | Change note | `docs/changes/12-total.md` (new) | none: docs |

| Know this | |
|---|---|
| Spec | `docs/specs/cart.md`, Spec values |
| Reuse | `money()` in `src/money.js` |
| Traps | amounts are integers of cents |
| Don't touch | `src/invoice/**` |
| Work in | branch `fix/12-total`, worktree `<scratchpad>/cart-total` |
| Also run | `test/invoice.test.js` |

| Can fail | Test |
|---|---|
| crash halfway | none: pure function |
| stale state | none: no state |
| two at once | none: no state |
| a resumed agent | none: one commit |
| a manual change | `test/cart.test.js` |
| First real run | a dry run on a copied cart |
```

| Part of the card | Grammar | Save refuses |
|---|---|---|
| Brief | one line each, no continuation, before the first table | a missing or empty line |
| Steps | header `# / Change / File / Test`; Change names the function; old tests to update are rows too | no table or row; a row with no File or no Test |
| File cell | one or more backticked paths, folders or globs; `(new)` outside the backticks | no backticked path |
| Test cell | a test file or name, or `none: <why>` | empty, or `none` with no reason |
| `Know this` | header `Know this` and an empty cell; rows `Spec`, `Reuse`, `Traps`, `Don't touch`, `Work in` (branch and worktree only), `Also run`, `Targets`, `Probe`, each only when it applies | no `Work in` on a `builder` or `either` card; an unknown row name |
| Risk table | header `Can fail / Test`; only risky jobs: five failure modes for a `runtime.protected` file, `First real run` on the risky route | a missing required row |
| Any table | each kind at most once; fenced text is not read | a second or unknown table |

- The route reads the File column only, and `card review` allows that column plus test files; a non-test path in a Test cell is refused as "belongs in File".
- Gone: the 8 sections, `Extras`, copied spec values and "You'd accept when" (its picks go into the spec and `Done when`).
- `card brief` still appends the spec's `## Compare list` for a screen job, generated, never typed.
- A Codex job drops the `Work in` row and keeps `Also run`; a cloud build ignores `Work in`.
- The test-writer drafts the step rows where it runs; else the orchestrator writes them.

## Readers of the card

| Reader | File | From the new shape |
|---|---|---|
| parse, check | `card-shape.js` (new), `cards.js` | replaces `SECTIONS` and `check`; `card check` takes `--for` |
| `card review` | `cards.js` | unmet: a step with none of its File paths changed (Test never meets it); allowed: File and test files, a path in any other cell allows nothing; barred: `Don't touch` |
| screen targets, `card brief` | `cards.js` `targetComparison` | screen files from File, specs from `Spec`; an old card: "save it again" |
| route, failure modes | `route.js`, `cards.js` | files from File; "N changed lines" from Change |
| night size | `route.js` `buildItems`, `cli-cards.js` | distinct code files in File (`isCode`: no tests, `docs/`, `*.md`) |
| start overlap, ship's undeclared files | `cli-cards.js`, `overlap.js` | File column |
| spec clashes, story branch rule | `specs.js`, `extras.js` | File column; `FORMAT n` from Change |
| Codex kind and Targets | `codex/kinds.js`, `ready-check.js` (passes a file list) | File column; `Targets` row |
| Codex run | `codex/jobs.js` | new check; drops `Work in` |
| first use | `first-use.js` | `First real run` row; keeps its own heading reader for specs and old cards |
| cloud brief, Codex review, presence | `card-rules.js`, `codex/review.js`, `story-data.js`, `store.js` | no change: whole text or presence |

Old saved cards: no converter, no second parser. Only the file list (an old `## Files`) and `First real run` are still read.

## Writing rule

One home: `rules/doc-templates.md`, new `## Writing`. It binds what trickster writes or asks an agent to write, never a user's own words.

- Answer first.
- Two or more attributes: a table. Else bullets, or numbered steps.
- No paragraph over two sentences, anywhere: `story-writing`'s 3-sentence description becomes 2.
- Each fact once; link, never copy.

| Document | Points to the rule from |
|---|---|
| hand-offs, agent reports (first) | `rules/agent-reports.md` |
| job cards, change notes | `job-card.md` |
| specs | `rules/feature-spec.md` template |
| story notes | `rules/story-writing.md` |
| session reports | `skills/session-end/SKILL.md` |
| Codex answers | `codex-prompt-rules.md` (one line: a sandbox may not reach the rule) |
| everything else: PR bodies, reference and module notes, retro, playbook and rule lines | one line in `rules/workflow-block.md` and in `rules/workflow.md` |

The block reaches `CLAUDE.md` only at setup (`setup.js`), so `workflow.md` carries the line to installed projects.

## Reading the playbook

| Reader | Reads with the traps |
|---|---|
| builder, Codex job | `playbook.team`, when the file exists; then only the card and its `Spec` sections |
| test-writer | the same: playbook lines bind test files |

A class seen twice in verdicts, or an important finding, goes to the lesson home (`playbook-loop`). Automation stays in #982.

## Parts

| Part | One concern | Build items |
|---|---|---|
| F | The new card: parse, check, review, route | 4 |
| G | Other code readers | 3 |
| H | Card and agent texts | 4 |
| I | Writing rule | 3 |
| J | Tests and note | 2 |

One branch, one PR, 16 items. Letters start at F because part steps match by letter (`spec-parts.js`) and the story's old steps hold A to D.

- Before `spec-ready`: resolve those four steps (`story resolve 895.<step> wont-do`, the owner confirms); they then count nowhere.
- `spec-ready --agreed` then adds `Part F` to `Part J` from this table.

## Build items

| Item | Build |
|---|---|
| F1 | `scripts/story/card-shape.js` (new): parse and gaps; it joins the router's risky paths (`config-router.js`) |
| F2 | `cards.js`: drop the section code; `review`, `targetComparison`, a `filesOf` with the old `## Files` fallback |
| F3 | `route.js`: files, line count, code-file count, risk rows |
| F4 | `cli-cards.js`: `check` and `save` use the parser; old card refused by `brief` and `review`; `Probe` row replaces the `Probe:` note |
| G1 | `overlap.js`, `specs.js`, `extras.js` use `filesOf` |
| G2 | `codex/kinds.js`, `ready-check.js` |
| G3 | `first-use.js`, `codex/jobs.js` (old shape refused, `Work in` dropped) |
| H1 | `job-card.md`: the shape, rules lines, playbook, cloud line |
| H2 | `builder.md`, `test-writer.md`, `codex-prompt-rules.md`: playbook, step rows |
| H3 | `card-reviewer.md`, `notice.md` (steps, the linked spec, "over 4 code files") |
| H4 | `feature-spec.md` (accept picks), `design-probe.md` (`Probe` row), `playbook-loop.md` (lesson line) |
| I1 | `doc-templates.md` `## Writing` |
| I2 | `workflow-block.md`, `workflow.md`, `agent-reports.md` pointers |
| I3 | pointers in `feature-spec.md`, `story-writing.md`, `session-end/SKILL.md`, `job-card.md`, `codex-prompt-rules.md` |
| J1 | `test/helpers/card.js` (new): one builder of a valid card; fixtures use it |
| J2 | lane entry, `docs/changes/895-job-cards.md` |

## Touches

| What | Files |
|---|---|
| Code | `scripts/story/{card-shape,cards,route,cli-cards,overlap,specs,extras,first-use,ready-check}.js`, `scripts/codex/{kinds,jobs}.js`, `scripts/lib/config-router.js` |
| Texts | `rules/{doc-templates,agent-reports,feature-spec,design-probe,playbook-loop,story-writing,workflow,workflow-block}.md`, `agents/{builder,test-writer,card-reviewer}.md`, `skills/orchestrate/{job-card,notice}.md`, `skills/session-end/SKILL.md`, `skills/codex/codex-prompt-rules.md` |
| Old tests | about 33 files and helpers with cards in the old shape: fixtures rebuilt, assertions on section names rewritten |
| Guards | `test/docs/fewer-tokens.test.js` (no sentence repeated across product files) |
| Size limits | `builder.md`, `notice.md` and `feature-spec.md` are over 6 KB: each grows 400 bytes at most; `job-card.md` stays under 6 KB |
| Lanes | `story`, `unit`, `codex`, `docs` |
| #830, lands first | shares `agent-reports.md`, `builder.md`, `test-writer.md`, `card-reviewer.md` |
| #934 | shares `feature-spec.md`, `notice.md`: other lines; merge main before shipping |
| #1135, merges last | shares `cards.js`, `cli-cards.js` and moves tests; it moves the new tests too |

## Alternatives and non-goals

- Not chosen: parsing both shapes (two readers for cards that live days).
- Not chosen: an off switch for the check (one structure for all).
- Not included: rewriting existing documents; a check on a user's prose; checking the path in `Work in` or that trap lines are right.
- Later story: a `doctor --audit` warning, never a refusal, for a wall of text.

## Design probe

Uncovered: a fix with no spec has no `Spec` row, so its exact values sit in Change cells.
General form: one parser, one writing rule; every reader and every document points at them.
Wins: shorter cards and reports now; later #982 can fill the `Traps` row.
Cost: about 33 test files once; the playbook read on each builder and test-writer start (here 7 KB).
Changeability: a new row is one line in `card-shape.js` and one in `job-card.md`.

## Rollout

No config or state change. An older pinned copy reads new cards' files as none, so save a card again after going back.

## Contract

- `card check`, `card save`: new shape and new `Card is missing: …` names; `card check` takes `--for`.
- `card review`: `Unmet step <n>` lines replace unmet bullets.
- `card brief`: unchanged first line; refuses an old card.

## Test plan

Journey card-gaps (`test/story/card-gaps.test.js`), new, real CLI in a temp project with spaces and non-ASCII letters:
1. The full card above saves and shows, on `normal` and `light` alike.
2. Refused: each missing brief line; a row with no file or no test; no `Work in`; nothing written.
3. A protected file without its five risk rows, and a risky card without `First real run`, are refused.
4. Old card: `show` prints; `brief`, `review` and `codex run` ask to save again; overlap and first use still read it.
5. Codex job input has no `Work in` row and keeps `Also run`.
Rules (unit tests):
- parser: no table, two tables, CRLF, BOM, extra cells, `\|`, a fenced table, an unknown table or row name, a File cell without backticks.
- `review`: unmet when only the test file changed; night size counts distinct code files.
- route, kind and Targets read the new shape; agent and Codex texts name the playbook; each document's source points to the writing rule.
Test files: `test/story/card-gaps.test.js`, `test/unit/card-shape.test.js`, `test/unit/card-readers.test.js`, `test/docs/card-texts.test.js`

## Open questions

None.

## Critique

Critic: spec-reviewer 895-spec-reviewer at 20d06f7, 8 findings

- Finding 1 (step rows make cards too big): taken: night size counts distinct code files.
- Finding 2 (Codex loses extra tests and commit rules): taken: `Also run` row, `Work in` holds branch and worktree; commit and push stay in the card rules.
- Finding 3 (grammar unsettled): taken: the full card above, header cells, File cell, one-line brief, `First real run` in the risk table.
- Finding 4 (old cards, spec reads, `brief`): taken: `first-use.js` keeps its heading reader; `brief` refuses an old card.
- Finding 5 (no threat model): taken: the `Threat model:` line and parser cases.
- Finding 6 (writing rule reach): taken: a line in `workflow-block.md`, also `workflow.md` for installed projects; two sentences everywhere.
- Finding 7 (size limits): taken: `feature-spec.md` and `job-card.md` named.
- Finding 8 (story record): taken: parts F to J, old steps resolved first; the orchestrator updates Done-when.
Owner: recommended answers, unattended 22-12, values 4d3a6635, main 519d15f47

## Status

- tests first: the branch's `Tests first:` commit; parts F to J built on this branch.
- Decided 21-12 under the owner's standing instruction: `Work in` is required on a builder card; `Traps` appears when it applies; the wall-of-text check is a later story.
