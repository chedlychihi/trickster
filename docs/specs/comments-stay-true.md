<!-- template: spec v4 -->
Feature: Comments in code stay true (#1304)
Goal: the orchestrator finds its way by comments, so a stale or sloppy one (comment rot) must not slip in.
Who: whoever changes code (builder, test-writer, main conversation, Codex); the card reviewer, at every review.
Flow:
  1. A writer changes code → corrects its comments in the same commit.
  2. The card reviewer reads the comments beside the changed lines → a wrong one is a finding, an unneeded one a low.
Who can do what: a project replaces the rule with its own override of `no-shortcuts`.
Created / changed: text in the files under Touches, one appended section for Codex.
Ends / cleanup: nothing to clean.
Settings: none
Notifications: none
Reuse: `rules/no-shortcuts.md` (the home); `scripts/story/card-rules.js:cloudRules` (one `## ` section cut from a file, here for Codex); the review buckets.
Not included: old comments (audit after the release, #1303); a script; the text of trickster:ci-fixer (the review reads its fix).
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
| 2 | `scripts/story/card-rules.js` | a Codex job's rules end with that section; an override without it adds nothing |
| 3 | agents/card-reviewer.md | joined to step 3's line, within 40 lines and 6 KB (below) |

Item 1, the section:
- Values 1 and 2, with the example. Bad: `// loops over all orders`. Good: `// Oldest first: the bank refuses a newer refund before an older one.`
- A story number stands only beside the reason, never in its place.
- These stay as written: the project's comment style, doc comments (JSDoc), licence heads, lint and type directives, `early:` and `trickster:` marks, `shortcut:` notes.
- Never rewrite comments of code you do not change.

Item 3, the reviewer (Codex reviews read the same text):

| Kept cheap | How |
|---|---|
| Scope | only comments beside changed lines; no extra search or run |
| Wrong against the new code | finding, `file:line` and the true text |
| Unneeded, added or changed by the diff | one low for all places, never CHANGES alone |
| Wording, length, style | not reported |

## Touches
**Files and callers**
- `rules/no-shortcuts.md`: read by the builder, test-writer and card reviewer texts; `scripts/codex/review.js` pins it.
- `scripts/story/card-rules.js`, `rules()`: called by `scripts/codex/jobs.js` and `scripts/story/cli-cards.js`.
- agents/card-reviewer.md: `scripts/codex/review.js` pins it.

**Gone or changed**: changed `Codex job rules` (one section more); (Comments)

**Old tests**: none to change; test/docs/card-texts.test.js and test/docs/fewer-tokens.test.js stay green.
**Lanes**: the docs lane, plus the lanes the files select.
**Build items**: 3
**In flight**: #1298, #689 and #1186 hold agents/card-reviewer.md, agents/builder.md or skills/orchestrate/job-card.md; all three merge first. This story edits only the first.

## Alternatives and non-goals
| Choice | Options (chosen first) | Why |
|---|---|---|
| Home | no-shortcuts; job-card.md; a new rule file | writers on Claude already read it; job-card.md is full; a new file needs new pointers |
| Codex | append the section; a second copy in the Codex rules | a build job reads no rule file today; a copy drifts |
| Script | none now; warn on a gone path in changed files; block in the check | measured: 640 names, about 1 wrong (story job card, not re-run); it cannot see a wrong reason |

The header comments in trickster's own code (7,745 comment lines, 28 over 200 characters; not re-counted) are not touched here.

## Design probe
Uncovered: a comment far from the change that made it wrong: follow-up #1303.
General form: one rule section, read by every writer and reviewer.
Wins: new comments are trustworthy now; the audit has a yardstick.
Cost: a few lines of reading per review; no run, no script.
Changeability: the `## Comments` section.
Loop: none: a standing rule, checked at every review

## Rollout
No config or state change. The pinned copy gets the text with the next `trickster update`; a revert undoes it.

## Contract
Changed: the text of a Codex job's rules. No flag, key or output line changes.

## Test plan
Journey comments rule (`test/docs/comments-stay-true.test.js`, added to its lane):
  1. The section holds both values, the example and the kept kinds.
  2. A Codex job's rules hold the section; an override without it adds nothing and does not fail.
  3. The reviewer text names the finding and the low, within 40 lines and 6 KB.
Test files: `test/docs/comments-stay-true.test.js`

## Status
- Done: spec drafted. Next: critic, owner's yes, build after #1298, #689, #1186. Open: none.
