# Retro intake: tests plan, first real run, parity row (#395)

The behaviour: `retro-intake.md`.

## Tests plan (failing first)

One journey file `test/journeys/retro-intake.test.js` (fake `gh`, fake lanes, temp folders with spaces and non-ASCII
letters, every child stopped, cleanup that never throws), plus the files each signal's code already has. Commit:
`Tests first: #395 retro intake`.

1. Log type: `retro` without `--signal`, `--subject` or `--evidence` refuses naming the missing one; `story log
   --type retro` refuses naming `story retro log`; `count`, `lastAt`, `closed` pass through `typedEntry`.
2. `recordProblem`: a story id → the entry on it; none → one "[Retro] Session problems …" story with the latest
   hand-off's `session`, reused by the next; after a new `story handoff session` → a second story; 12 problems on one
   story all recorded (no cap).
3. Repeat: same signal and subject while open on the same story → one entry, count 2, newest evidence, first cause
   kept; the same key on another story → its own entry; after close → a new entry with count 1.
4. Check: a red lane with `--story` → `red-check` on that story with the lane, failing test and log path; a green run
   → none; with `--light` → recorded too.
5. Ship: a sync conflict → `merge-conflict` (files); a red check inside ship → `red-ship`.
6. Train / `merge <pr>`: a red PR → `merge-gate` on its story.
7. `story fact <id> <kind> --force "<why>"` and `story set --force` → `forced-fact` with the fields and reason;
   `story undo` → no entry.
8. agents-status: a bad fact line → `fact-line`; a builder start the gate refuses → `brief-refused`; a card-reviewer
   CHANGES once → nothing, twice → `review-round`, three times → `round-cap`.
9. `trickster hook <name>` with a fake hook that exits 2: with `agent_id` → `blocked-tool`, exit 2 and stderr
   unchanged; without `agent_id` → no entry.
10. guided-collab: each correction word or phrase of Spec values → the reminder line; a question, a plain request and
    "now" or "know" (no whole word) → no line.
11. Gather: `gatheredAt`, open entries in `problems` with `count` and `lastAt`, `numbers.problems` /
    `problemRepeats`; closed ones left out; an open old "[Retro] Session problems" story without entries in
    `oldProblemStories`.
12. Close: `retro close --report` closes the entries the report covered only; one recorded after the gather stays
    open; the line counts both.
    12b. An entry that repeated after the gather (count and `lastAt` changed) stays open; the report names its gather
    file and copies `gatheredAt`, `count` and `lastAt`.
    12c. A session retro story whose entries are all closed and no step open → done with `closed by retro <date>`; one
    with an open entry, and an old problems story, stay.
13. known-errors: a failed command matching an entry → `failed-command` with the entry's id; a failure no entry
    matches → no entry; the hook's own output unchanged.
14. A subagent's `story retro log` (input with `agent_id`) → recorded through the same writer, repeat rule included.
15. A recording failure (store file locked or unreadable) → the check's exit code and output unchanged, one stderr
    line.
16. Keys kept: a store with a `retro` entry and a `session` story key, written through `story set`, `story step`,
    `story log` and a fact sync → `session`, `count`, `lastAt`, `closed` unchanged; `story show`, `story list`, the
    story panel and `doctor --specs` read it without error.
17. Two processes record a problem with no story at once → one session retro story holding both entries.
18. Clip: a 1000-character evidence and cause → 300 each; a long failed command → 120 in the evidence.
19. Hooks never block for the writer: `known-errors`, `agents-status` and `hook()` with the store's lock held by a live
    process → exit code unchanged (0, or the hook's own 2), within 2000 ms plus a margin, one stderr line.
20. `hook()` passthrough without `agent_id`: a 200 kB stdin reaches the hook whole; its stdout and stderr come back byte
    for byte; its exit code (0, 1, 2) is kept.
21. Sizes: `scripts/hooks/agents-status.js` and every touched file <= 260 lines (the existing size audit).
22. Parity: the counts line of `docs/parity.md` equals the rows counted (core rows, done rows, per section).

## First real run

In this repo, through Claude Code, on the next story built after the merge: a builder's red `trickster check` and a
second card-review CHANGES leave a `red-check` and a `review-round` entry on its story; one owner correction leaves a
`correction` entry from the orchestrator; `trickster story retro gather` lists the three with their counts; after the
picks, `retro close` marks them closed, the session's retro story goes to done when it is empty, and the next gather
shows none.

## docs/parity.md row

New row under Skills, after "retro" (in the spec's commit): `| Retro intake: problems recorded as they happen,
gathered and closed by the retro | .claude/skills/session-end/SKILL.md:18; orchestrate/batch.md:33 | partial
skills/session-end/SKILL.md:21-22 (Inbox ideas linked from a "[Retro] Session problems" story; gather leaves them
out; steps capped at 10) | #395 | Spec docs/specs/retro-intake.md. |`, and the counts line one core row more (196 of
278; Workflow 141 of 172). Built: the row becomes `done` with the new files' lines.
