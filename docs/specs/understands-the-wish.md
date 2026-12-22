<!-- template: spec v4 -->
# Trickster understands a loosely described wish, for every user (#1179)

Feature: five short rules and one hint, so the result does not depend on how well a user can phrase a wish.
Targets: none (no screen change).
Goal: every user gets what he means, in words he knows, with no more questions than today.
Done when: "wdym" and "not what i meant" get a new wording with an example, and the rules ship to every project.
Who: every user in chat, a beginner first.
Not included: guessing a wish from keywords, other languages in the hook, a reply checker.

## What a user already gets

| What | Where |
|---|---|
| An idea is played back as a table, then asked; nothing is built before | `skills/orchestrate/idea.md:6-10` |
| A hint for that, on fixed English openers or a text over 600 characters | `scripts/hooks/guided-collab.js:37-40` |
| Short Q&A rounds on a draft; setup asks the goals in his words | `rules/feature-spec.md:18,20`, `skills/setup/SKILL.md:31` |
| Plain words, the question last, one per message | `rules/chat-messages.md:5-6` |
| A glossary of 8 words, when asked | `skills/where/SKILL.md:41-51` |
| The proper name for a loose concept | only this repo's `docs/rules/owner-playbook.md:23` |

## Evidence

All 137 `correction` entries, grouped by hand, each counted once: 36 are about understanding, 101 are technical or process slips.

| Group | Count | Stories | Would have prevented it |
|---|---|---|---|
| Acted or decided before asking | 8 | #339, #817, #866, #873, #966, #973, #1025, #1119 | play-back (exists) |
| A word or goal with two readings ("away", "local checks", "speed first") | 8 | #666 twice, #672, #738, #749, #865, #1005, #1027 | both readings side by side, the proper name |
| An earlier answer forgotten | 7 | #631, #752 twice, #883, #884, #957, #977 | the playbook (exists) |
| The reply used a bare number | 6 | #446, #657, #752, #897, #966, #1027 | title first (exists) |
| The finished thing was shown late or without its details | 4 | #405, #680, #873, #965 | one example of the finished thing |
| Asked what it could decide | 3 | #934, #1119, #1172 | asking less |

- **Blind spot:** "wdym", "not what i mean" and "did you understand" are in no entry. The hook was run on them: no hint, no log request. The real count is unknown.
- The owner's bike message got no idea hint either: short, no fixed opener.

## Use cases
- A user describes a known concept without its name → Spec value 1
- His words fit two different results → Spec value 2
- He cannot picture the result → Spec value 3
- A beginner reads "lane" or "track" → Spec value 4
- He says he did not follow, or was not followed → Spec value 5
- He writes in another language → Spec value 6
- He is away, and two readings fit → Spec value 7

## User journeys
First and daily:
- 1. a loose wish 2. the reply names it, with one example of the result 3. the question that was due anyway → test: understand-texts
Failure and recovery:
- 1. "not what i meant" 2. other words, an example, nothing new started 3. one log entry → test: understand-hint
Another person or machine:
- 1. a clone without an owner playbook 2. its session start carries the rule → test: understand-texts
Leaving and off: none: texts and a hint, no state

## Spec values
1. **Name it.** The next reply gives the concept's proper name with a few plain words, once per concept.
2. **Two readings.** Only when they lead to different results: both side by side, each with what the user would get, and "which one?". One clear reading: say it in the first sentence and go on.
3. **One example.** The play-back has the row "When it is finished": you do this, you see that.
4. **Trickster words.** Story, spec, track, lane and the like get their meaning in at most 8 words at first use in a session, unless the user already used the word. The glossary gets the missing ones: Spec, Track, Lane, Local check, Look OK, Plan.
5. **Not understood.** On whole phrases (`wdym`, `what do you mean`, `not what i mean`, `not what i meant`, `did you understand`, `i don't understand`) the hook adds one line: other words, one example, both readings if two fit, no new work before the answer; log it with `--signal correction --subject understanding`. It replaces today's correction line when both match.
6. The rules (1 to 4) stand in rule `chat-messages`; one sentence of them stands in rule `workflow`, which every session start prints. So they need no keyword and work in any language. The hint of value 5 is English only.
7. **Not more questions.** The name and the example go inside the reply or question that comes anyway. Two readings take the place of that message's one question. Round sizes stay. Unattended: the recommended reading, named in the report.

## What a script can check

| Rule | Support | Not checkable |
|---|---|---|
| 1, 2, 3 | the texts reach every session start (test) | if the name is right, a second reading exists, the agent did it |
| 4 | each listed word has a glossary row (test) | first use: "story" and "plan" are normal words too |
| 5 | the phrase list; entries can be counted | a user who says nothing |

Measure: the `understanding` entries. They rise first: today none are logged.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A loose wish is understood | 4 |

One PR. Items: 1 rule and session-start sentence (1, 2, 4, 6, 7) · 2 hook hint (5) · 3 play-back row and glossary (3, 4) · 4 owner line out, change note.

## Touches
**Files and callers**: `rules/chat-messages.md`, `scripts/story/workflow-map-print.js` (writes `rules/workflow.md`), `rules/workflow.md`, `scripts/hooks/guided-collab.js` (hook UserPromptSubmit), `skills/orchestrate/idea.md`, `skills/where/SKILL.md`, `docs/rules/owner-playbook.md`, `docs/changes/1179-understands-the-wish.md` (new)
**Old tests**: `test/docs/short-messages-texts.test.js` (25 lines, already full; 1,100 bytes for `workflow.md`, now 845), `test/unit/workflow-map.test.js`, `test/docs/fewer-tokens.test.js` (no sentence twice)
**Build items**: 4
**In flight**, all first:

| Story | Shared |
|---|---|
| #1174 | rewrites the rule and skill files, lifts the 25-line cap |
| #1172 | `skills/where/SKILL.md` (one address) |
| #934 | `scripts/hooks/guided-collab.js` |
| #895, #973 | no shared file; #895 shapes documents, this one chat |

## Alternatives and non-goals
- Declined: more idea openers in the hook (guessing); a scan of replies for trickster words (false alarms); a new skill (it can be forgotten).

## Design probe
Uncovered: a user who stays silent when he is not understood → Not included
General form: the existing message rule and prompt hook; no new part.
Wins: the owner's own rule reaches every user.
Cost: about 40 tokens per session start.
Changeability: one phrase list, one glossary.

## Threat model
- The hint is fixed text, never the user's words. Agents' reports are skipped, as today.
- A false match ("i don't understand this error") costs one hint, maybe one entry; it blocks nothing.
- Logged words keep today's secret check and 300-character cut.

## Rollout
No config or state change; it comes with the next update. Undo: revert the PR.

## Contract
New: one hook line, one sentence in rule `workflow`. Nothing removed.

## Test plan
Journey understand-hint (`test/story/phase4-orchestration.test.js`):
  1. Each phrase of value 5, any case, also with `’` → the hint, once; with "no, …" in front → no second log request
  2. "what does this function mean", an agent's report holding "wdym" → no hint
Journey understand-texts (`test/docs/short-messages-texts.test.js`):
  1. `chat-messages` holds values 1, 2, 4 and 7; `workflow.md` holds the sentence and stays under 1,100 bytes
  2. `idea.md` has the "finished" row and still one last question; each word of value 4 has a glossary row
Test files: `test/story/phase4-orchestration.test.js`, `test/docs/short-messages-texts.test.js`

## Decisions
| Point | Recommendation |
|---|---|
| Explain a trickster word until when (owner) | at first use in a session, until the user uses it himself |
| The naming line in the owner playbook (owner) | goes: one home, the product rule |

## Critique

## Status
Draft 22-12. Next: critic, then the Q&A. Built after #1174.
