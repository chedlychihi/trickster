<!-- template: spec v4 -->
# Reviewers share one verdict line format (#830)

Feature: every agent report has one shape, written once in rule `agent-reports`: one status vocabulary, one verdict way, one length cap of 15 lines. Agent files point to the rule and carry no copy.
Targets: none (no screen changes: the dashboard maps the new words to strings it already has; `scripts/dashboard/assets/app.js` is not rebuilt).

## Goal

- Owner 10-12: agent and Codex hand-offs are 40-60 lines (proof checklists, concerns, per-test lists). Wanted: a final report of at most ~15 lines; details in the hand-off file; briefs ask for the short form.
- Today `agents/card-reviewer.md:37` is one 663-character line with two vocabularies (first line `APPROVED`/`FIXES`; command word `APPROVED`/`CHANGES`; `BLOCKED` text only). Six agents say `DONE|DONE_WITH_CONCERNS|BLOCKED`, `qa-runner` says `GREEN`/`RED <n>`, the rest start with a count or a link.
- Merged from #831: `qa-runner` can say GREEN with files skipped (needs `PARTIAL`); the builder's `BLOCKED` folds a stuck build and a question for the owner (needs `NEEDS_CONTEXT`).
- Facts: 8 lines is already in 17 agent files and tested (`test/fewer-tokens.test.js`, `reportGaps`, ~line 75), so the problem is copies and per-test lists. Three lists of status words exist and must stay equal: `OUTCOMES` (`scripts/lib/agent-runs.js:13`), `VERDICTS` and the `REPORT` regex (`scripts/story/log-types.js:7,23`, which gate `story log --kind report --verdict`), and `outcome()` (`scripts/dashboard/story-data.js:9`, which maps any unknown word to `done`: today a `RED` run shows as done). Nothing parses `FIXES`; an agent saying it is logged `ended` and shown `done`.

## Who

The orchestrating main conversation (reads every report, routes it), the agents (write it), the owner (reads the result). Product for every user: `rules/`, `agents/`, `skills/`, `scripts/`. This repo only: the team-playbook line, the change fragment, the tests.

## Use cases

- A reviewer ends and the orchestrator reads one first word to route it → Spec value 4
- A qa-runner skipped a file or a lane did not run and says `PARTIAL`; a failing run is `RED` and shows as not done → Spec value 1
- A builder needs an owner answer, not a fix: `NEEDS_CONTEXT: <question>` is routed to the owner → Spec value 1
- The owner reads a report and it fits one screen (15 lines total) → Spec value 3
- A new agent author reads one place for the grammar, the verdict command and the cap → Spec value 3

## User journeys

First and daily:
- 1. card-reviewer finishes 2. runs `trickster verdict APPROVED --sha <40>` 3. report line 1 is `APPROVED`, the command's word → test: agent-reports-grammar
- 1. a builder is stuck on a question 2. line 1 `NEEDS_CONTEXT: <question>` 3. `story log --kind report --verdict NEEDS_CONTEXT` is accepted and the run log shows it as blocked (waits on the owner) → test: agent-reports-grammar
Failure and recovery:
- 1. qa-runner reports `RED 3` 2. the run log and dashboard show it as changes, never done → test: agent-reports-grammar
- 1. an older pinned agent writes `FIXES` 2. it is logged `ended`, as today; nothing parses it and nothing is added for it → test: agent-reports-grammar
Another person or machine:
- 1. a project's own agent reads the same rule 2. an unknown first word stays `ended`, as today → test: agent-reports-grammar
Leaving and off:
- 1. a project on an older pinned copy keeps the old words until `trickster update`; every old word still reads → test: agent-reports-grammar

## Spec values

1. Status words: `DONE`, `DONE_WITH_CONCERNS`, `PARTIAL` (done, part skipped: files or lanes named), `NEEDS_CONTEXT` (a question for the owner after a colon), `BLOCKED` (an obstacle no answer solves); reviewers `APPROVED`, `CHANGES`, `BLOCKED`; qa-runner `GREEN`, `RED <n>`, `PARTIAL`. Dashboard mapping, no new string: `PARTIAL`, `RED` and `CHANGES` show as `changes`; `NEEDS_CONTEXT` and `BLOCKED` as `blocked`; `GREEN`, `DONE*`, `APPROVED` as `done`.
2. Line 1 is one status word, optionally `: <one clause>`. Role exceptions, listed in the rule: spec-reviewer, module-reviewer, ux-reviewer, screens-checker (count), pr-shipper (PR link), docs-checker (PR link), tracker (Needs you), retro, researcher; prompt-reader (JSON array only) and explore-cheap (30-line list) have no cap of 15.
3. One cap, stated once in the rule: a report is at most 15 lines in total, including the probe line, `Processes left:` and the `fact:` lines; no hook enforces it. Details go to the hand-off file.
4. Only the command records a verdict: `trickster verdict <APPROVED|CHANGES> --sha <full 40-character head sha>` with `--classes`, `--design-fix` and `--low` as today; the report's first line equals the command's word; `BLOCKED` is text only. The rule's `Verdicts` section holds these sentences, moved out of `card-reviewer.md:37`: the command and the full-sha rule (a short sha or a `verdict:` text line records nothing), `--classes` reusing the hook's spellings, `--design-fix` for a repeat class at round 2, `--low` after `--sha`. The reviewer files keep only their own checks and a pointer.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Status words in the rule and the three lists: rule `Status words` section, `OUTCOMES`, `log-types.js`, `outcome()` (plus the drift test) | 4 |
| B | One verdict way: `FIXES` goes; the rule's `Verdicts` section; card-reviewer and security-reviewer Report paragraphs shrink (their "8 lines" stays until Part C) | 3 |
| C | One cap of 15, the only part touching `fewer-tokens`: `reportGaps` edited first with the rule's cap line and exceptions; 17 agent Report paragraphs point to the rule; `skills/codex/SKILL.md` gets a cap line (it has none); the `docs-neutral` assertion | 4 |
| D | Brief line: `docs/rules/team-playbook.md` ("Agents and cost") and `docs/changes/830-agent-report-grammar.md` | 2 |

## Touches

Product: `rules/agent-reports.md` (A, B, C); `scripts/lib/agent-runs.js` (`OUTCOMES`: add `PARTIAL`, `NEEDS_CONTEXT`, `GREEN`, `RED`); `scripts/story/log-types.js` (`VERDICTS`, `REPORT`: add `PARTIAL`, `NEEDS_CONTEXT`; A); `scripts/dashboard/story-data.js` (`outcome()` per value 1; A); `agents/card-reviewer.md`, `agents/security-reviewer.md` (B, C); `agents/qa-runner.md`, `builder.md`, `test-writer.md` (A words, C); `agents/ci-fixer.md`, `docs-checker`, `module-reviewer`, `pr-shipper`, `researcher`, `retro`, `screens-checker`, `spec-reviewer`, `tracker`, `ux-reviewer`, `prompt-reader` (C); `skills/codex/SKILL.md` (C: add a cap line).
This repo only: `docs/rules/team-playbook.md` ("Agents and cost"), `docs/changes/830-agent-report-grammar.md`, tests.
Not touched: `scripts/story/verdict.js`, `scripts/hooks/agent-gates.js`, `scripts/story/fact-lines.js`, `scripts/hooks/built-gate.js` (`saysDone` is `DONE` only, already false for the new words), `scripts/dashboard/assets/app.js` (generated from `dashboard-src/`; it renders the `changes`/`blocked`/`done` strings that exist; no rebuild, no screen change; `scripts/dashboard/**` is `ui.files`, but with no screen change no owner-confirmed `Targets:` is needed). `scripts/hooks/fact-refusals.js` keeps its own "last 8 lines" (unrelated to the cap).

## Alternatives and non-goals

- Not included: the hook trap on `classes=none` and stray lines after the verdict (owner 21-12: dropped unless reproduced; `classesOf`, `scripts/story/fact-lines.js:76`, already drops `none`); changing what a verdict records or who may record one.
- Rejected: a hook that refuses long reports (owner 21-12); a read alias for `FIXES` (nothing parses it today); a new dashboard string or screen for `partial`.

## Design probe

Uncovered: Codex job hand-offs (outside `agents/`; covered by the cap line added to `skills/codex`), agents a project adds, the exceptions above.
General form: a report is `<STATUS word>[: <clause>]`, a few lines, the probe line, `Processes left:`, the `fact:` line last; the grammar is one rule and three lists kept equal by one test.
Wins: one place to change; the same word in the report and the command; partial and asked-owner states are visible; a RED run no longer shows as done.
Cost: 17 Report paragraphs edited once; three small lists gain words.
Changeability: a new word is one rule line plus its three list entries; the drift test names the missing one.

## Rollout

Next version; no config or state migration. Pinned copies change by `trickster update`; until then old words (`FIXES` included) read as today.

## Contract

The rule's status words equal `OUTCOMES`; `VERDICTS`/`REPORT` hold the words a report can be saved with (a subset plus the two new ones); `outcome()` maps every rule word to `done`, `changes` or `blocked`. A new word never grants an approval or a `built` fact.

## Test plan

Stay green: `test/docs-neutral.test.js:108` (until C), `test/story-fact-lines.test.js`, `test/switch-part-d-log.test.js`, `test/unit/builder-end-check-hook.test.js`, `test/journeys/verdict-command.test.js`.
Journey agent-reports-grammar (`test/journeys/agent-reports-grammar.test.js`), new, first as the `Tests first:` commit; each fails for the right reason:
- `outcomeOf` reads `PARTIAL`, `NEEDS_CONTEXT`, `GREEN`, `RED 3` (fails: `ended`); `PARTIAL` is no prefix match of a longer word.
- `story log --kind report --verdict NEEDS_CONTEXT` and `PARTIAL` are accepted (fails: 400 "verdict is one of").
- `outcome()`: `RED`, `PARTIAL`, `CHANGES` give `changes`, `NEEDS_CONTEXT`, `BLOCKED` give `blocked` (fails: `RED` gives `done`).
- Drift: every status word of the rule is in `OUTCOMES` and has an `outcome()` mapping; `VERDICTS` holds the rule's reviewer and report words (fails: rule section missing).
- `saysDone` false for the new words (guard, passes today).
- Reviewer files: no `FIXES`; each Report paragraph at most 400 characters (measured today: card-reviewer 1124 from its `Report` line to the end, security-reviewer 542; fails today), after Part B.
- Part C, `test/fewer-tokens.test.js` edited before any agent file: `reportGaps` requires "first line", "hand-off" and "agent-reports" and no `at most <n> lines` number except in `REPORT_EXEMPT` (`explore-cheap`; prompt-reader keeps its own sentence); a new test reads the cap from the rule (`15`) and finds the rule's exception list equal to the agent files naming a role exception; `skills/codex/SKILL.md` contains the cap pointer (fails: none today). `docs-neutral.test.js:108` changes to match `agent-reports` instead of `8 lines`.

## Open questions

None (all answered, see Status).

## Critique

Critic: spec-reviewer critic at 3c313912, 8 findings

The critic's eight findings, each with its outcome:
- Finding 1: Taken: `log-types.js` is in Touches and Part A; one drift test covers the three lists.
- Finding 2: Taken: qa-runner keeps `GREEN`/`RED` as role words plus `PARTIAL`; `RED` and `PARTIAL` map to `changes`; a test shows `RED` is not done.
- Finding 3: Taken: no new string, no `app.js` rebuild, no screen change, `Targets: none` (the strings are the existing `changes` and `blocked`); `story-life.js` does not exist in the tree.
- Finding 4: Taken: the alias claim and the removal note are gone (nothing parses `FIXES`; no alias).
- Finding 5: Declined: the critic recommended keeping 8; the owner (21-12) chose 15 lines total in one rule.
- Finding 6: Taken: the moved sentences are listed in Spec value 4; Report paragraphs measured (1124 and 542 characters; there is no isolation-reviewer on main).
- Finding 7: Taken: `reportGaps` is edited first, 17 agent files mention "8 lines", `skills/codex` gets a cap line (an add), C is the only part touching `fewer-tokens` (D, the playbook line, follows).
- Finding 8: Taken: `REPORT_EXEMPT` holds only `explore-cheap`; prompt-reader keeps its own sentence and is listed as a rule exception.

## Status

Draft 21-12, revised after the critic. Owner answers 21-12: cap 15 lines total in one rule including probe, `Processes left:` and fact lines, role exceptions listed in it; no hook enforces the cap; spec-reviewer and pr-shipper first lines stay as listed exceptions; `NEEDS_CONTEXT` for a question to the owner, `BLOCKED` for an obstacle; the `FIXES` alias is dropped. Spec only; no code, no tests yet.
