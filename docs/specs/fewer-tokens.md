<!-- template: spec -->
# Feature spec: fewer tokens, each rule said once, every report a status line (story #227)

Feature: one pass cuts the rules the product text says twice (`rules/`, `agents/`, `skills/`); a docs test then fails
  when the same sentence of 8+ words is in 2 product files; every `agents/*.md` says the report's first line is its
  status, at most 8 lines, details in the hand-off file, and a test checks that each agent file says it.
Goal: agents and sessions read less (every agent file and rule is read on each start) and one rule has one home, so a
  change is made once. The owner asked 24-11 "why are we so slow"; the repeats and 12-line reports are part of it.
Who: every agent and the main conversation, as readers of the product text; the maintainers of trickster, whose
  docs test starts failing on a new repeat.
Comparable tools: markdownlint and Vale (a lint over docs, with an ignore list per rule); jscpd (copy-paste detector
  over a size threshold, with ignore globs). Taken: a threshold plus an explicit allow list; not taken: a size budget
  (the owner: cut repeats only).
Flow:
  1. Measure (below), cut the repeats down to their owner, link the others with `trickster rule rule:<name>`.
  2. Put the one report line in 11 agent files (`explore-cheap` is exempt; none has the full form, see Spec values).
  3. The test `test/fewer-tokens.test.js` keeps both true: no repeat, every agent says the report line.
Who can do what: the builder edits the product text; the test is run by `npm test`; no setting, no hook.
Created / changed: `test/fewer-tokens.test.js` (new); `rules/agent-reports.md` (the one home of the report rule);
  `agents/*.md`; the six repeats listed below. No code under `scripts/`, no config key, no migration.
Ends / cleanup: none.
Settings: none.
After: none. Not included: a size budget (owner 28-11); a near-duplicate check (same idea, other words).
Open questions: none (owner answers 28-11).

## Spec values

- Scope: every `*.md` under `rules/`, `agents/` and `skills/` (recursive): 54 files, 131,476 bytes (agents 24,267).
  `CLAUDE.md`, `README.md` and `docs/` are not product text and are not scanned.
- Measure (throwaway script, 28-11, on `origin/main` 6977f69): sentences of 8+ words, normalised (lower case,
  backticks removed, list markers and whitespace folded, front matter dropped), found in 2+ files: **6**, in 16 files.

  - 7 agents (card-reviewer, ci-fixer, docs-checker, pr-shipper, retro, spec-reviewer, tracker): "read the agent
    traps first (trickster rule rule:agent-traps)". Owner `agent-traps`; allow list (a pointer).
  - builder, test-writer: "read first the agent traps and the no-shortcuts rule" (two pointers). Allow list.
  - `rules/agent-reports.md` and `skills/orchestrate/list.md`: "read rule story-writing before writing to the
    list". Owner `agent-reports`; the skill drops it (it already reads `story-writing` in its own step).
  - `rules/workflow.md` and `rules/workflow-block.md`: "the main conversation hands out work and reviews; it doesn't
    build". Owner `workflow`; allow list (the block is the copy `CLAUDE.md` carries).
  - `skills/orchestrate/SKILL.md` and `skills/triage/SKILL.md`: "if gh cannot be read, say so; never call it fine".
    Owner `triage` (the check is its); orchestrate says "as skill `triage`".
  - `rules/story-writing.md` and `skills/triage/SKILL.md`: "run the story ... commands below with trickster".
    Owner `story-writing`; triage links `trickster rule rule:story-writing`.

  So 3 repeats are cut and 3 stay on the allow list. The exact-sentence measure finds little because the text was
  written to link; near duplicates (same idea, other words) are found by the reviewer, not by the test.
- Which rule file owns a rule: the rule file it belongs to (`agent-reports` for reports and hand-offs, `agent-traps`
  for agent mistakes, `story-writing` for story text, `workflow` for the conversation's role). Another file that needs
  it carries one pointer, `trickster rule rule:<name>`, never the sentence.
- The report rule, said once in `rules/agent-reports.md`, which gains it as a bullet (it has none today): "A
  report's first line is its status; at most 8 lines; details go to the hand-off file." Each agent file carries the
  short form in its `Report` line: `Report: first line = <its status words>, at most 8 lines, details in the hand-off
  file: ...`.
- Agents lacking the report line today (checked 28-11; none has "first line" with 8 lines and the hand-off file):
  - no `Report` line at all: `explore-cheap` (says "30 lines at most", a list), `researcher` ("Report the file...",
    no length), `spec-reviewer` (only "Processes: rule `agent-reports`");
  - a length other than 8 (builder, ci-fixer and test-writer already say "first DONE..."): `builder` 12, `ci-fixer`
    12, `docs-checker` 10, `test-writer` 10, `tracker` 10, `ux-reviewer` 10;
  - 8 lines but no "first line = status": `card-reviewer` (APPROVED or FIXES first), `pr-shipper`, `retro`.
  11 files change. `explore-cheap` (tools: Read, Grep, Glob, no Write, so no hand-off file) is exempt from the 8-line
  report: it stays read-only and keeps its `file:line` list at 30 lines at most (overnight choice, the conservative
  one). `researcher` gets the `Report (` form like the others.
- Status words stay per agent (`DONE` / `DONE_WITH_CONCERNS` / `BLOCKED` for builder, ci-fixer and test-writer;
  `APPROVED` / `FIXES` for card-reviewer); an agent without words uses one plain status sentence as line 1.
- The repeat test, `test/fewer-tokens.test.js`: reads the scanned files as above, joins the wrapped lines of each
  paragraph (to the blank line, so a list item or a hard-wrapped sentence is one run), splits at `.`, `!`, `?`, `:`
  followed by a space, normalises, and fails for a sentence of 8+ words in 2+ files, naming the sentence and both
  files. A sentence found only twice in one file is not a repeat.
- The allow list, in the test, each entry `{ sentence, files, reason }`; an entry whose files no longer both hold the
  sentence fails the test (no dead entries). The entries:
  - the two agent-pointer sentences above; reason: "an agent file is a stand-alone prompt; the pointer says where the
    rule is, it does not copy it";
  - `the main conversation hands out work and reviews; it doesn't build` in `rules/workflow.md` and
    `rules/workflow-block.md`; reason: "the block is the part `CLAUDE.md` carries; it must read the same as the rule";
  - nothing else: front matter (`name`, `description`, `tools`, `effort`) is not scanned, so it needs no entry;
    template files under `skills/*/` that are meant to be copied are listed here as they appear (none today).
- The report test: for each `agents/*.md` but `explore-cheap` (the exempt list is in the test, with the reason), the
  paragraph that starts with `Report` (joined as above, to the blank line; it wraps in the files) holds `first line`,
  `8 lines` (`at most 8 lines` or `8 lines at most`) and `hand-off`, case folded; a missing file lists every agent
  that lacks it.
- Size: this change lowers no number; `trickster doctor --audit` and the ratchet (`doc-sizes.json`) stay.
  The agent files gain about 150 bytes each, the cut repeats and 12-to-8 line reports lose
  about as much: no size claim, no budget.
- Files under 260 lines; the test uses only `node:fs`, `node:path`, `node:test`; no dependency.

## Test plan

1. `test/fewer-tokens.test.js`, repeats: the live product text has no sentence of 8+ words in 2 files beyond the
   allow list (red on `origin/main`: 3 repeats, the other 3 are allowed; green once cut).
2. Same file, the detector on a temp folder (spaces and a non-ASCII name): two files with one 9-word sentence differing
   by case, a backtick and double spaces → named as a repeat; a 7-word sentence → not;
   the same sentence twice in one file → not; front matter alone repeated → not; the same sentence wrapped at
   different columns in two files → a repeat; a fragment of 8+ words that is only
   the tail of a wrapped sentence → not.
3. Same file, the allow list: an entry with a reason passes its pair; an entry whose sentence is gone fails ("dead
   entry"); an entry with an empty reason fails.
4. Same file, reports: each `agents/*.md` but `explore-cheap` has `first line`, `8 lines` and `hand-off` in its wrapped
   `Report (` paragraph (red today for all 11); a temp agent without it is named; `explore-cheap` is skipped.
5. `test/docs-neutral.test.js` and `test/phase4b-docs.test.js` stay green (no first-project word, headings and sizes);
   `trickster doctor --audit` on this repo passes with the changed docs.
6. One real run: `npm test` once; then a builder job on a throwaway card reports status first, at most 8 lines, and its
   hand-off file holds the details (the way a person uses it, through Claude Code).

## Status
Spec 28-11, owner Q&A 1 round (the answers: one pass cutting repeats from rules, agents and skills; a docs test on
sentences of 8+ words in 2 product files; every agent file says the report line, checked by a test; repeats only, no
size budget). Choices made without the owner, for the spec review: the allow list (two agent pointers and the workflow
block), the exact-sentence rule only (no near-duplicate detector), status words kept per agent. Review round 1 (28-11)
applied: `explore-cheap` exempt (30 lines), paragraph joins, per-paragraph report match. Order: land #227 before
#313 part 2; if #313 part 2 lands first, rebase #227 and re-run the repeat test (its new text may add repeats).
Tests first: bc1056c. Built 28-11: the three cuts and the report line in 11 agent files. The tests found a 4th repeat,
`agents/test-writer.md` and `skills/reuse-first/SKILL.md` (a spec change to a shared value rewrites the tests); owner
`reuse-first`, the agent drops it. Next: the real run (Test plan 6) at ship.
