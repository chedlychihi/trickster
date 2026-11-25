<!-- template: spec -->
# Feature spec: a session names its goal first and ends with it met

Feature: every orchestrate session starts with one goal and its plan, confirmed by the user, and ends by reporting that
  goal met or not. A new finding is fixed inside the goal only when it blocks it; otherwise it is parked as one step on
  its story.
Goal: a day's work finishes what the user needed that day instead of drifting. On 25-11 the goal "ship #56, finish
  #59" drifted into a plugin bug, three new specs, a release and eight new stories (#62-#69), with #59 still unmerged.
Who: the owner and every collaborator running orchestrate on their own checkout.
Flow:
  1. Session start → the orchestrator proposes the goal and its plan from the hand-off and the list, inside the one
     start question it already asks ("Resume as saved / change it", or the 3-6 jobs). The goal is not a second
     question. On OK: `trickster story batch set <name> <ids…> --goal "<goal>" --plan "<plan>"`.
  2. The plan is written before any agent starts: the goal's steps, their order and what could go wrong.
  3. Something new turns up (a bug, an idea, a review low) → it blocks the goal ? fix it inside the goal : one step on
     the right story (skill `orchestrate/list.md` fix routing), and back to the goal. When the user's own new request
     doesn't fit the goal, one question: "Change the goal / park it".
  4. New stories: a session adds at most `batch.newStoriesPerSession` (default 2) stories. A further add needs the
     user's OK, given through the question tool and passed as `trickster story add … --owner-ok`. An add without it
     is refused, with a message that names the cap and the flag.
  5. Every completion notice prints the computed goal line: "Goal: <goal> · <done> of <n> · new stories <k> of
     <cap>".
  6. Wrap-up (skill `session-end`) reports the goal met or not and what is left, not the side work.
Who can do what: only the user confirms or changes the goal and gives the OK for an add over the cap. An agent never
  passes `--owner-ok`.
Created / changed: the batch record (`goal`, `plan`, `at`) in the story list; the session hand-off keeps the goal and
  the plan.
Ends / cleanup: a new `batch set` replaces the goal and resets the count; `batch clear` removes them.
Settings: `batch.newStoriesPerSession` (default 2).
Notifications: none; the notice line and the wrap-up are the report.
Touches: skills `orchestrate` (SKILL.md session start, `notice.md`), `session-end`; `scripts/story/cli-cards.js`
  (`batch set --plan`, `batch show`); `scripts/story/cli.js` / `stories.js` (`add --owner-ok`, the cap);
  `scripts/story/orchestrate.js` (`goalLine`, next to `batchLine`); `scripts/lib/config.js`; `README.md`;
  `docs/specs/trickster.md`.
Reuse: the batch record and `--goal` (`cli-cards.js`); `batchLine` in `orchestrate.js`; the question tool; the fix
  routing rule in `skills/orchestrate/list.md`.
Not included: a session id. "This session" means the current batch, since its `at`. No goal is enforced on agents'
  own work.
Open questions: none (the owner's Q&A of 25-11 and the spec review's findings are applied below).

## Spec values

- A session is the current batch: new stories counted = stories whose `addedAt` >= `batch.at`. Without a batch there
  is no cap and the goal line is empty.
- Not counted: intake stories made from GitHub issues at session start, and retro stories.
- In Away (or Night), the saved goal holds. An add over the cap is refused, never asked, and becomes a "later:" step.
- Goal line: `Goal: <goal, cut to 60> · <done> of <n> · new stories <k> of <cap>`. `done` = the batch's stories in
  stage done; "0 of 0" when the batch has no stories left open or listed.
- The refusal: `Refused: this session already added <cap> new stories (batch.newStoriesPerSession). Park it as a step,
  or ask the owner and pass --owner-ok.`

## Test plan

Journey (`test/session-goal.test.js`): `batch set nightly 59 62 --goal "ship #59" --plan "a, b"` → `batch show` names
  the goal and the plan; two `story add` → accepted; a third → refused with the message; the third with
  `--owner-ok` → accepted; a new `batch set` → the count starts again.
Rules (unit tests): `goalLine` (no batch → ""; 0 of 0; done counts; the cap shown; a long goal cut); intake and retro
  adds not counted; the Away refusal; the config key read and its default.
Test files: `test/session-goal.test.js`
The real run: on this repo, start a session through Claude Code, confirm a goal, add three stories (the third asks),
  check the notice line and the wrap-up report.

## Status

Specced 25-11 with the owner (one Q&A round, the answers saved on story #22). Spec reviewed 25-11. The first draft
was lost with its worktree. Rewritten 25-11 from the saved answers and the review's five findings (session = batch,
`--owner-ok`, `--plan` and the config key, one start question, a computed goal line). Not built: tests first, after
#63. Part of area #22 (Orchestrate & stories).
