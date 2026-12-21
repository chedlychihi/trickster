<!-- template: spec v4 -->
# Reviewers share one verdict line format (#830)

Feature: every agent report has one shape, written once in rule `agent-reports`: one status vocabulary, one verdict way, one length cap. Agent files point to it and carry no copy.

## Goal

- Owner 10-12: agent and Codex hand-offs are 40-60 lines (proof checklists, concerns, per-test lists). Wanted: a final report of at most ~15 lines (status, branch/sha, counts, blockers, the fact line); details in the hand-off file; briefs ask for the short form.
- Today `agents/card-reviewer.md:37` is one 663-character line with two vocabularies (first line `APPROVED`/`FIXES`; command word `APPROVED`/`CHANGES`; `BLOCKED` text only). Six agents say `DONE|DONE_WITH_CONCERNS|BLOCKED`, `qa-runner` says `GREEN`/`RED <n>`, the rest start with a count or a link.
- Merged from #831: `qa-runner` can say GREEN with files skipped (needs `PARTIAL`); the builder's `BLOCKED` folds a stuck build and a question for the owner (needs `NEEDS_CONTEXT`).
- Facts found: the cap "at most 8 lines" already exists in 16 agent files and is tested (`test/fewer-tokens.test.js`, `reportGaps`, line 75), so the problem is copies and per-test lists, not a missing cap. `outcomeOf` (`scripts/lib/agent-runs.js:13-16`) knows only DONE_WITH_CONCERNS, DONE, BLOCKED, APPROVED, CHANGES; the dashboard `outcome()` (`scripts/dashboard/story-data.js:6`) the same; `saysDone` (`scripts/hooks/built-gate.js:85`) matches `DONE` only.

## Who

The orchestrating main conversation (reads every report, routes it), the agents (write it), the owner (reads the result). Every user of trickster gets it: all changed files below are product, except the ones marked this-repo.

## Use cases

- A reviewer ends and the orchestrator reads one first word to route it (approve, fix round, ask the owner) → Spec value 4
- A qa-runner skipped a file or a lane did not run and says `PARTIAL` instead of GREEN → Spec value 1
- A builder needs an owner answer, not a fix: `NEEDS_CONTEXT: <question>` is routed to the owner, not counted as a failed build → Spec value 1
- The owner reads a report and it fits one screen → Spec value 3
- A new agent author reads one place for the grammar and the cap, not 18 files → Spec value 3

## User journeys

First and daily:
- 1. card-reviewer finishes 2. runs `trickster verdict APPROVED --sha <40>` 3. report line 1 is `APPROVED`, the command's word → test: agent-reports-grammar
- 1. a builder is stuck on a question 2. line 1 `NEEDS_CONTEXT: <question>` 3. the run log and dashboard show "asks the owner", not a done or failed build → test: agent-reports-grammar
Failure and recovery:
- 1. an older pinned agent writes `FIXES` as line 1 2. the run log reads it as `CHANGES` for one release → test: agent-reports-grammar
- 1. a report runs 40 lines 2. nothing is refused and no verdict is lost; the rule and the tests are the check (open question 2) → test: agent-reports-grammar
Another person or machine:
- 1. a project's own agent (config extension) reads the same rule 2. an unknown first word stays `ended`, as today → test: agent-reports-grammar
Leaving and off:
- 1. a project on an older pinned copy keeps the old words until `trickster update`; all old words still read → test: agent-reports-grammar

## Spec values

1. Status words: `DONE`, `DONE_WITH_CONCERNS`, `PARTIAL` (done, part skipped: files or lanes named), `NEEDS_CONTEXT` (needs an owner answer, question after a colon), `BLOCKED` (an obstacle no answer solves); reviewers `APPROVED`, `CHANGES`, `BLOCKED`.
2. Line 1 of a report is one status word, optionally `: <one clause>`; roles with a count or link first line keep it, as the rule lists.
3. One cap number, stated once in the rule (open question 1); then `Processes left:`, the `fact:` line last for builder and test-writer.
4. Only the command records a verdict; the report word equals the command word.

## Parts

| Part | One concern | Steps |
|---|---|---|
| A | Status words: `PARTIAL` and `NEEDS_CONTEXT` join the grammar and the parsers that read it | rule `agent-reports` section `Status words`; `OUTCOMES`; dashboard `outcome()`; `qa-runner` (PARTIAL) and `builder`, `test-writer` (NEEDS_CONTEXT) say when |
| B | One verdict way: reviewers' line 1 is the command's word (`APPROVED`/`CHANGES`/`BLOCKED`); `FIXES` goes; `card-reviewer.md:37` becomes a pointer plus its own specifics (`--classes`, `--design-fix`, `--low`) | rule section `Verdicts` (the command line once); `card-reviewer`, `isolation-reviewer`, `security-reviewer` |
| C | One cap and a short form: the number stands once in the rule; each Report paragraph points to it; per-test lists and proof checklists stay in the hand-off | rule line; 16 agent files; `skills/codex`; the brief line in team-playbook; `fewer-tokens` test reads the rule |

## Touches

Product: `rules/agent-reports.md` (A, B, C); `agents/card-reviewer.md`, `agents/isolation-reviewer.md`, `agents/security-reviewer.md` (B, C); `agents/builder.md`, `agents/test-writer.md`, `agents/qa-runner.md` (A, C); `agents/ci-fixer.md`, `docs-checker`, `module-reviewer`, `pr-shipper`, `researcher`, `retro`, `screens-checker`, `spec-reviewer`, `tracker`, `ux-reviewer` (C; `prompt-reader` stays exempt); `scripts/lib/agent-runs.js` (OUTCOMES); `scripts/dashboard/story-data.js` (`outcome()`); `skills/codex/SKILL.md` (one brief line).
This repo only: `docs/rules/team-playbook.md` ("Agents and cost" brief line), `docs/changes/830-agent-report-grammar.md`, this spec's Status, tests under `test/`.
Not touched: `scripts/story/verdict.js` (command words stay `APPROVED|CHANGES`), `scripts/hooks/agent-gates.js`, `scripts/story/fact-lines.js`, `scripts/hooks/built-gate.js` (`saysDone` already false for the new words).

## Alternatives and non-goals

- Not included: the hook trap on `classes=none` and stray lines after the verdict (owner 21-12: dropped unless reproduced; `classesOf`, `scripts/story/fact-lines.js:76`, already drops `none`, and `strayOf` already names stray lines); changing what a verdict records or who may record one; Codex briefs beyond one line.
- Rejected: a hook that refuses long reports (open question 2); a second verdict command word `FIXES`.

## Design probe

Uncovered: Codex job hand-offs (outside `agents/`), agents a project adds, `prompt-reader` (JSON-only report, exempt), `module-reviewer`/`spec-reviewer`/`ux-reviewer`/`tracker`/`retro` whose line 1 is a count or a list, not a word.
General form: a report is `<STATUS word>[: <one clause>]`, a few lines, the probe line, `Processes left:`, and the `fact:` line last; the grammar is one rule read by every agent and mirrored by the parsers.
Wins: one place to change; the same word in the report and the verdict command; partial and asked-owner states become visible.
Cost: 16 Report paragraphs edited once; `OUTCOMES` and the dashboard map gain two words; roles with count first lines keep them.
Changeability: a new status word is one rule line plus one `OUTCOMES` entry (a drift test keeps both equal).

## Rollout

Next version; no config or state migration. `FIXES` stays readable as `CHANGES` in `outcomeOf` for one release. Pinned copies in projects change by `trickster update`.

## Contract

The rule's status words equal `OUTCOMES` and the dashboard map (drift test). A new word never grants an approval or a `built` fact.

## Test plan

Stay green: `test/fewer-tokens.test.js` (line 150), `test/docs-neutral.test.js:108`, `test/story-fact-lines.test.js`, `test/switch-part-d-log.test.js`, `test/unit/builder-end-check-hook.test.js`, `test/journeys/verdict-command.test.js`.
New, first as the branch's `Tests first:` commit; each fails for the right reason:
Journey agent-reports-grammar (`test/journeys/agent-reports-grammar.test.js`), with its rule tests:
  - `outcomeOf` reads `PARTIAL` and `NEEDS_CONTEXT` (fails: returns `ended`); `PARTIAL` is not a prefix match of a longer word.
  - the dashboard `outcome()` maps `PARTIAL` to a partial state and `NEEDS_CONTEXT` to asks-owner (fails: unknown word).
  - `saysDone` is false for both new words (guard, passes today; named so it stays).
  - every status word of `rules/agent-reports.md` is in `OUTCOMES` and the other way (fails: the rule has no section).
  - `FIXES` as line 1 reads as `CHANGES` (fails: returns `ended`).
  - the three reviewer files have no `FIXES` and no Report paragraph over 300 characters (fails: card-reviewer line 37 has 663).
- `test/fewer-tokens.test.js`, changed first: each Report paragraph says "first line", "hand-off" and rule `agent-reports`, and the cap number appears only in the rule (fails: it is in 16 files).

## Open questions

1. Cap number: keep 8 (already stricter than the owner's ~15, tested today) or raise to 15? Recommended: one number in the rule, 15 lines total including probe, `Processes left:` and fact line (so reports of 8 body lines pass), because the owner named 15 and 8 plus the mandatory lines is about 11.
2. Does a hook enforce the cap (a finding on a long report), or only the rule and its test? Recommended: rule and test only; a finding on every long report adds a gate for a style rule.
3. Is `FIXES` kept as a read alias? Recommended: yes for one release in `outcomeOf`, then removed.
4. Non-word first lines (counts of `spec-reviewer`, link of `pr-shipper`)? Recommended: keep them; the rule lists them as the allowed exceptions per role, no forced status word.
5. Does `NEEDS_CONTEXT` replace `BLOCKED` for questions to the owner everywhere (builder, test-writer, ci-fixer, reviewers' stale-head stop)? Recommended: yes for a question, `BLOCKED` stays for an obstacle; reviewers' stale head stays `BLOCKED`.

## Critique

(empty)

## Status

Draft 21-12. Spec only; no code, no tests yet.
