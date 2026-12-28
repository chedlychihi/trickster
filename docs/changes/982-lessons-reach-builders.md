# A mistake found twice becomes one line the next builder reads (#982)

- A reviewer's class is now the cause: why the mistake was made, in words that fit another story.
- `trickster story lessons` also counts causes (from 28-12) and lists the marked lines: open, `ask` (at most 3), came back.
- A reviewer is handed the causes and lesson lines at its start. `lessonMin` 0 turns both off.
- Your yes writes a line ending `(lesson: <cause>, <date>)`; your no is the decision `no lesson: <cause>`.

Spec: `docs/specs/lessons-reach-builders.md`.
