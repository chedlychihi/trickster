# Story writing

Read this rule before writing to the story list. It also applies to the dashboard's labels, empty states and messages.
Run the `story …` commands below with `trickster`.

- Keep one idea per line, in plain, human words; no jargon or filler.
- Keep the user's words. The user's own text is never rewritten silently: propose a rewrite in the question.
- Aim for titles of at most 80 characters (guidance); a step and each "Done when" line are at most 120 characters.
- Keep a story's description to 2 sentences; put longer text in `details`, never cut silently.
- Write notes by the writing rule: rule `doc-templates`, `## Writing`.
- Start a step with a verb: it is a to-do that fits the story's "Done when".
- New ideas, review follow-ups and findings start in the Inbox (`story idea "<text>"`), never as steps.
- Before a problem or lesson is filed, compare it with what is built: not there, a new point; there but it failed, a
  new point with the case that shows it, never "already built".
- A story or note for a problem that holds work up starts with `Root cause:` (why it happened), then `Improve:` (the
  rule, gate, prompt or code to change), then `Fix:` (today's case); unknown cause: `Root cause: unknown, find it`.
- Scope, order, lesson home and the question rounds before the test-writer: rule `playbook-loop`.
- Story shape: `Root cause`, `Improve` (names the rule, gate, prompt or code changed and the lesson's home), `Fix`, in that order; a story never closes while `Root cause` is empty.
- Decisions, agent reports and notes go to the log (`trickster story log <id> --kind <kind> "<text>"`).
- In Away, proposals and questions are `later` log entries; a choice covered by the spec is a `decision` entry.
- A story ends by its merge, or `story put <x> into <y>`, or `story end <id> answered|dropped --why "<text>"`; a step is ticked, moved or dropped with a reason; nothing is deleted.
- When skill `humanizer` is installed, run it over your text before saving; propose any change to the user's text.
- Without it, check: one idea per line, the user's words kept, plain words, no filler, verb first in steps, limits met.
- The migration keeps old text; long steps keep the whole in `details`.
