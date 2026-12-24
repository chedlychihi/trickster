<!-- template: spec v4 -->
# Comments in code stay true (#1304)

Feature: Comments in code stay true (#1304)
Goal: the orchestrator finds its way by comments, so a stale or sloppy one (comment rot) must not slip in.
Who: whoever changes code (builder, test-writer, main conversation, Codex); the card reviewer, at every review.
Flow:
  1. A writer changes code → corrects its comments in the same commit.
  2. The card reviewer reads the comments beside the changed lines → a wrong one is a finding.
Who can do what: a project replaces the rule with its own override of `no-shortcuts`.
Created / changed: text in the files under Touches.
Ends / cleanup: nothing to clean.
Settings: none
Notifications: none
Reuse: `rules/no-shortcuts.md` (the home); the writing line in `skills/codex/codex-prompt-rules.md` and its test; the review buckets.
Not included: old comments (audit after the release, #1303); a script.
Open questions: none

## Use cases
- The orchestrator wants to trust a comment when it looks for a place → Spec value 1
- A writer wants to know what a comment is for → Spec value 1
- The owner wants a changed line never to keep an old comment → Spec value 2

## User journeys
First and daily:
- 1. Writer reads the rule 2. Changes code and comment 3. Reviewer compares both → test: comments rule
Failure and recovery: a wrong comment stays, the review returns CHANGES, the builder fixes it.
Another person or machine: same as First and daily above
Leaving and off: none: a rule in text, a project override replaces it

## Parts
| Part | One concern | Build items |
|---|---|---|
| Comments | rule and its check | 3 |

## Spec values
1. A comment says only what the code cannot show (why it is this way, a limit, a trap), one or two short lines, no history, no retelling of the code.
2. Whoever changes code corrects its comments in the same commit; the reviewer checks exactly that; a wrong comment counts as a fault.

## What changes
| # | File | Text |
|---|---|---|
| 1 | `rules/no-shortcuts.md` | new `## Comments` section (below); "Read by" also names Codex |
| 2 | `skills/codex/codex-prompt-rules.md`, skills/feature-build/SKILL.md | Codex: one line in its own words. Line 10: building yourself, read the rule before the first line of code; shorten there, the file is near its limit |
| 3 | agents/card-reviewer.md | one short clause in step 3, within 40 lines and 6 KB |

The section, for writers:
- Values 1 and 2, with the example. Bad: `// loops over all orders`. Good: `// Oldest first: the bank refuses a newer refund before an older one.`
- A story number stands only beside the reason, never in its place.
- Value 1 does not judge the project's own comment style, a file's opening line that says what it is for, doc comments, licence heads, lint and type directives, `early:`, `trickster:` and `shortcut:` notes.
- Value 2 holds for all of them: one your change makes wrong is corrected.
- Never rewrite comments of code you do not change.

The section, for the reviewer:

| Case | Result |
|---|---|
| Scope | only comments beside changed lines; no extra search or run |
| Wrong against the new code | a fault met in natural use, in a file the story changes: finding in the one batch, `file:line` and the true text |
| Found after that batch | a low, unless the fix made it wrong |
| Unneeded, wording, length, style | not reported |

trickster:ci-fixer reads the rule through skill `ci-failure`, so its text stays.

## Touches
**Files and callers**
- `rules/no-shortcuts.md`: read by the builder, test-writer and card reviewer texts and skill `ci-failure`; `scripts/codex/review.js` pins it.
- `skills/codex/codex-prompt-rules.md`: `scripts/story/card-rules.js` puts it into each Codex job.
- skills/feature-build/SKILL.md: the main conversation.
- agents/card-reviewer.md: `scripts/codex/review.js` pins it.

**Gone or changed**: none: only lines are added, no text or command goes

**Old tests**: none to change; test/docs/card-texts.test.js and test/docs/fewer-tokens.test.js stay green.
**Lanes**: the docs lane, plus the lanes the files select.
**Build items**: 3
**In flight**: #1298, #689 and #1186 hold agents/card-reviewer.md, agents/builder.md, skills/orchestrate/job-card.md or skills/feature-build/SKILL.md; all three merge first.

## Alternatives and non-goals
| Choice | Options (chosen first) | Why |
|---|---|---|
| Home | no-shortcuts; job-card.md; a new rule file | writers on Claude already read it; job-card.md is full; a new file needs new pointers |
| Codex | own line in its rules; code that appends the section | no code; a project that overrides `no-shortcuts` changes that line too |
| Script | none now; warn on a gone path; block in the check | measured: 640 names, about 1 wrong (story job card, not re-run); it cannot see a wrong reason |

The header comments in trickster's own code (7,745 comment lines, 28 over 200 characters; not re-counted) are not touched here.

## Design probe
Uncovered: a comment far from the change that made it wrong: follow-up #1303.
General form: one rule section; Codex jobs carry a short line of it.
Wins: new comments are trustworthy now; the audit has a yardstick.
Cost: a few lines of reading per review; no run, no script.
Changeability: the `## Comments` section, and the Codex line.
Loop: none: a standing rule, checked at every review

## Rollout
No config or state change. The pinned copy gets the text with the next `trickster update`; a revert undoes it.

## Contract
Changed: the text of a Codex job's rules. No flag, key or output line changes.

## Test plan
Journey comments rule (`test/docs/comments-stay-true.test.js`, added to its lane):
  1. The section holds both values, the example, the kinds not judged and the reviewer cases.
  2. The Codex rules and the feature-build line name comments and the rule.
  3. The reviewer clause names a wrong comment, within 40 lines and 6 KB.
Test files: `test/docs/comments-stay-true.test.js`

## Critique
Critic: spec-reviewer 24-12 at 3a502d27, 5 findings
- Kept kinds were exempt from correction too → taken, value 1 does not judge them, value 2 holds.
- A low for an unneeded comment invites nit hunting → taken, not reported.
- A wrong comment had no place in the buckets → taken, one batch, then a low; no new bucket.
- Code to feed Codex is not needed → taken, one line in its rules.
- The main conversation in Light mode never met the rule → taken, feature-build line 10.
Owner: agreed 24-12, values 70682ba4, main 7dbc0b448

## Status
- Done: spec agreed 24-12, built (rule section, Codex line, feature-build and card-reviewer clauses). Next: review and merge. Open: none.
