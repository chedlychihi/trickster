<!-- template: spec v4 -->
# Trickster understands a loosely described wish, for every user (#1179)

Feature: one sentence at every session start and one hint, so the result does not depend on how well a user can phrase a wish.
Targets: none (no screen change).
Goal: every user gets what he means, with no more questions than today.
Done when: "wdym" and "not what i meant" get a new wording with an example, and the rules ship to every project.
Who: every user in chat, a beginner first.
Reuse: `scripts/hooks/guided-collab.js:promptContext` and its correction line, `scripts/story/workflow-map-print.js:text`, the rule print in `scripts/hooks/welcome.js`, `story retro log`; new: none.
Not included: explaining trickster's own words at first use (no counted case); guessing a wish from keywords; other languages in the hook; a reply checker.

## What a user already gets

| What | Where |
|---|---|
| An idea is played back as a table, then asked; nothing is built before | `skills/orchestrate/idea.md:6-10` |
| A hint for that, on fixed English openers or a text over 600 characters | `scripts/hooks/guided-collab.js:37-40` |
| Short Q&A rounds on a draft; setup asks the goals in his words | `rules/feature-spec.md:18,20`, `skills/setup/SKILL.md:31` |
| Plain words, the question last, one per message | `rules/chat-messages.md:5-6` |
| The proper name for a loose concept | only this repo's `docs/rules/owner-playbook.md:23` |

## Evidence

All 137 `correction` entries, grouped by hand, each counted once: 36 are about understanding, 101 are technical or process slips.

| Group | Count | Stories | This spec |
|---|---|---|---|
| A word or goal with two readings ("away", "local checks", "speed first") | 8 | #666 twice, #672, #738, #749, #865, #1005, #1027 | helps: values 1, 2 |
| Asked what it could decide | 3 | #934, #1119, #1172 | helps: "a default settles it: go on" |
| The finished thing shown late or without its details | 4 | #405, #680, #873, #965 | helps #680, #965 (value 3); not #405, #873: design steps skipped |
| Acted or decided before asking | 8 | #339, #817, #866, #873, #966, #973, #1025, #1119 | not covered: play-back and Q&A rules exist and were not followed |
| An earlier answer forgotten | 7 | #631, #752 twice, #883, #884, #957, #977 | not covered: story "Lessons reach builders" (#982) |
| The reply used a bare number | 6 | #446, #657, #752, #897, #966, #1027 | not covered: the title-first rule exists |

- **13 of 36 can be helped, 23 stay uncovered here.**
- **Blind spot:** "wdym", "not what i mean" and "did you understand" are in no entry. The hook was run on them: no hint, no log request. The real count is unknown.

## Use cases
- A user describes a known concept without its name → Spec value 1
- His words fit two different results → Spec value 2
- He cannot picture the result → Spec value 3
- He says he did not follow, or was not followed → Spec value 5
- He says so in another language → Spec value 4
- He is away, and two readings fit → Spec value 6

## User journeys
First and daily:
- 1. a loose wish 2. the reply names it, with one example of the result 3. the question that was due anyway → test: understand-texts
Failure and recovery:
- 1. "not what i meant" 2. other words, an example, nothing new started 3. one log entry → test: understand-hint
Another person or machine:
- 1. a clone without an owner playbook 2. its session start carries the sentence → test: understand-start
Leaving and off: none: texts and a hint, no state

## Spec values
1. **Name it.** The next reply gives the concept's proper name with a few plain words, once per concept.
2. **Two readings.** Only when they lead to different results: both side by side, each with what the user would get, and which one. One clear reading: say it in the first sentence and go on.
3. **One example.** The play-back table in `idea.md` gets the row "When it is finished": you do this, you see that.
4. **At every session start**, in rule `workflow`, word for word (1,085 of 1,100 bytes):
   `A loose wish: name the concept; if two readings give different results, show both and ask which; give one example of the result. One clear reading or a default settles it: go on, don't ask. Not understood, in any language: say it another way and log it.`
   The agent logs the miss itself; the hook only reminds. The log command stands in rule `chat-messages` with values 1 and 2.
5. **The hint**, for the user's own messages, replaces today's correction line when both match:
   `Not understood? Only if it is about your last message: say it another way with one example of the result; two readings: show both, ask which. Start nothing new before the answer. Log it: trickster story retro log <id> --signal correction --subject understanding --cause "<what was misread>" --evidence "<their words>"`
   - Whole phrases, any case, `'` or `’`: `wdym`, `what do you mean`, `what does that mean`, `not what i mean`, `not what i meant`, `not what i wanted`, `did you understand`, `you misunderstood`, `i don't understand`, `i didn't understand`, `i don't get it`, `wym`; the apostrophe may be missing.
   - `don't understand` or `didn't understand` followed by `why` or `how`: no hint.
6. **Not more questions.** Name and example go inside the reply or question that comes anyway. For an idea, the two readings and "spec now or save" stand in the same question-tool call. Round sizes stay. Unattended: the recommended reading, named in the report.
7. A rewording after "not understood" joins the cases in `chat-messages` that are never shortened.
8. `chat-messages` stays within its 25 lines: its first example moves into rule 1, which frees the lines for the new rule.

## What a script can check

| Value | Support | Not checkable |
|---|---|---|
| 1, 2, 3 | the texts reach every session start (test) | if the name is right, a second reading exists, the agent did it |
| 4, 5 | the phrase list; entries can be counted | a user who says nothing; a miss the agent does not log |

Measure: the `understanding` entries. They rise first: today none are logged.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A loose wish is understood | 4 |

One PR. Items: 1 the sentence and rule `chat-messages` (1, 2, 4, 7, 8) · 2 the hint (5) · 3 `idea.md` (3, 6) · 4 owner line out, change note.

## Touches
**Files and callers**: `rules/chat-messages.md`, `scripts/story/workflow-map-print.js` (writes `rules/workflow.md`), `rules/workflow.md` (printed by hook welcome), `scripts/hooks/guided-collab.js` (hook UserPromptSubmit), `skills/orchestrate/idea.md`, `docs/rules/owner-playbook.md`, `docs/changes/1179-understands-the-wish.md` (new)
**Old tests**: `test/docs/short-messages-texts.test.js` (25 lines; 1,100 bytes), `test/unit/workflow-map.test.js`, `test/docs/fewer-tokens.test.js` (no sentence twice)
**Lanes**: docs, story, unit
**Build items**: 4
**In flight**:

| Story | Order |
|---|---|
| #934 | first: it changes `scripts/hooks/guided-collab.js` |
| #1174 | after this one: it measures again on the new main |
| #1172, #895, #973 | no shared file, no wait |

## Alternatives and non-goals
- Declined: more idea openers in the hook (guessing); a scan of replies (false alarms); a new skill (it can be forgotten).

## Design probe
Uncovered: a user who stays silent when he is not understood → Not included
General form: the existing message rule and prompt hook; no new part.
Wins: the owner's own rule reaches every user.
Cost: 254 bytes per session start.
Changeability: one phrase list, one sentence.

## Threat model
- The hint is fixed text, never the user's words. Agents' reports are skipped, as today.
- A false match costs one hint; the line itself says when to ignore it. It blocks nothing.
- Logged words keep today's secret check and 300-character cut.

## Rollout
No config or state change; it comes with the next update. A project's own override of rule `workflow` keeps its text. Undo: revert the PR.

## Contract
New: one hook line, one sentence in rule `workflow`. Nothing removed.

## Test plan
Journey understand-hint (`test/story/phase4-orchestration.test.js`), the hook run as a child process with a payload on stdin:
  1. Each phrase of value 5, in capitals, with `’` → the exact line, once
  2. "no, that's not what i meant" → the hint, no second log request
  3. "i don't understand why it fails", "what does this function mean", an agent's report holding "wdym" → no hint
Journey understand-start (`test/story/phase4-orchestration.test.js`):
  1. `welcome.js` run in a project without an owner playbook → its context carries the sentence of value 4
Journey understand-texts (`test/docs/short-messages-texts.test.js`):
  1. `chat-messages` holds values 1, 2 and 7 and the log command in 25 lines; `workflow.md` stays under 1,100 bytes
  2. `idea.md` has the "When it is finished" row and one question-tool call
Test files: `test/story/phase4-orchestration.test.js`, `test/docs/short-messages-texts.test.js`

## Decisions
| Point | Decided |
|---|---|
| The naming line in the owner playbook | goes with this PR: one home, the product rule (orchestrator, 22-12) |
| Explain trickster's words at first use | dropped with its value: no counted case (orchestrator, 22-12) |

## Critique
Critic: spec-reviewer 22-12 at e71e8dce, 8 findings
- Finding 1: the session-start sentence and who logs → Spec value 4
- Finding 2: uncovered cases named in Evidence, words at first use dropped, smallest set → Spec value 1
- Finding 3: no wait for #1174, room made by shortening → Spec value 8
- Finding 4: the exact hint with cause and evidence → Spec value 5
- Finding 5: more phrases, "about your last message", why and how skipped → Spec value 5
- Finding 6: rewording exempt (value 7), one question-tool call → Spec value 6
- Finding 7: hook run as a child process, a test of the session start → Spec value 4
- Finding 8: Reuse line, Lanes row, closed lists → Spec value 5
Owner: recommended answers, unattended 22-12, values afb09e49, main 2e4a88fd3

## Status
Revised 22-12 after the critic. Next: the Q&A, then tests first. Waits only for #934.
