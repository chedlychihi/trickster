# Story writing

Read this rule before writing to the story list. It also applies to the dashboard's labels, empty states and messages.
Run the `story …` commands below with `trickster`.

- Keep one idea per line, in plain, human words; no jargon or filler.
- Keep the user's words. The user's own text is never rewritten silently: propose a rewrite in triage.
- Aim for titles of at most 80 characters (guidance); a step and each "Done when" line are at most 120 characters.
- Keep a story's description to 3 sentences; put longer text in `details`, never cut silently.
- Start a step with a verb: it is a to-do that fits the story's "Done when".
- New ideas, review follow-ups and findings start in the Inbox (`story idea "<text>"`), never as steps.
- A story or note for a problem that holds work up starts with `Root cause:` (why it happened), then `Improve:` (the
  rule, gate, prompt or code to change), then `Fix:` (today's case); unknown cause: `Root cause: unknown, find it`.
  Once the root cause is fixed, the lesson goes where agents read it: a line in the project's team playbook (or the owner playbook), or a trap that stops the mistake (`trickster rule rule:agent-traps`, `scripts/lib/traps.js`), in the same PR as the fix.
- Scope: anything that held work up (a gate refusal, a review round, a failed or stuck agent, a redundant step, a bug met while working); a plain feature request is not in scope.
- Order: a blocker gets the smallest unblock now; its story stays open until the root cause is found, improved and the lesson is recorded.
- Lesson home: if a script can detect the mistake, a trap stops it; else one playbook line. The orchestrator proposes the home, the owner says yes, it lands in the fix's PR.
- Every new story or behaviour change, an owner-dictated rule included, gets one Q&A round before its test-writer.
- Story shape: `Root cause`, `Improve` (names the rule, gate, prompt or code changed and the lesson's home), `Fix`, in that order; a story never closes while `Root cause` is empty.
- Decisions, agent reports and notes go to the log (`trickster story log <id> --kind <kind> "<text>"`).
- In Away, proposals and questions are `later` log entries; a choice covered by the spec is a `decision` entry.
- Resolve every story and step with a reason: `done`, `moved`, `duplicate`, `wont-do` or `parked`; nothing is deleted.
- When skill `humanizer` is installed, run it over your text before saving; propose any change to the user's text.
- Without it, check: one idea per line, the user's words kept, plain words, no filler, verb first in steps, limits met.
- The migration keeps old text; long steps keep the whole in `details`.
