# Retro intake: every problem is recorded when it happens and gathered by the retro (#395)

Feature (parity with the first project). Today the problems of a session reach the retro only at session end: skill
`session-end` step 4 files each one as an Inbox idea and links it from the owner's "[Retro] Session problems <date>"
story; `trickster story retro gather` leaves those stories out (only the retro agent reads them); nothing records a red
check, a forced fact or a refused brief by itself; and a busy session's problems story hits the 10-open-steps cap
(`scripts/story/steps.js:7`). The first project records each problem as one step with its cause and fix, its gather
lists them and the retro closes the ones it covered.

## Owner answers (01-12)

1. Each problem is a `retro` log entry on the story it happened on (the session's retro story when there is none),
   with its cause and evidence. No step cap (a log entry is not a step). The retro gathers every open entry since the
   last retro and closes them.
2. Auto signals: a red check, ship or merge gate (lane, test, log path); forced facts and hook blocks (`fact --force`,
   "fact line not recorded", a refused brief, a blocked tool call in an agent); rounds and conflicts (CHANGES past round
   1, the round cap, a merge conflict left by ship); owner corrections, logged by the orchestrator in the same turn (the
   prompt hook reminds it).
3. Repeats: the same signal and subject add one to the open entry's count and replace its evidence with the latest.

## Behaviour

### The entry

A new log type `retro` in `scripts/story/log-types.js` (`TYPES.retro: { needs: ["signal", "subject", "evidence"] }`;
`kind` stays `retro`, as every type keeps its own name there). Its text is the cause, one line.

```
{ at, by, type: "retro", kind: "retro", text: "<cause>", signal: "<signal>", subject: "<subject>",
  evidence: "<log path, file:line, PR or command line, 300 characters at most>", count: 1, lastAt, closed: null }
```

- `signal`: one of the names below (a closed list, so the gather can count by signal); `subject`: what failed, from
  the signal's own data (the lane, the hook, the fact kind, the reviewer role); together they are the repeat key.
- `count` starts at 1; a repeat sets `count + 1`, `lastAt` and the newest `evidence` (cause text kept from the first).
- `closed`: `{ at, by: "retro <date>" }` once a retro took it; a closed entry is never counted again, and the next
  problem with the same key opens a new entry.
- One writer for every signal: `recordProblem(store, { story, signal, subject, cause, evidence, by })` in a new
  `scripts/story/retro-log.js`, under the store's lock. It finds the story (`story` is an id or a clone ref; none, or
  not found in this clone: the session's retro story), looks for an open entry with the same key (see Questions, 4),
  and writes or updates it. It never throws: a failure is one stderr line `retro entry not recorded: <why>` and the
  caller's exit code is unchanged.
- The session's retro story: "[Retro] Session problems <YYYY-MM-DD>" (local date), stage Inbox, kind other, created by
  the first entry that needs it and reused after (the title session-end already uses).
- By hand: `trickster story retro log [<id>] --signal <s> --subject <s> --cause "<text>" --evidence "<text>"` (no id:
  the session's retro story). `story log <id> --type retro` refuses with that command named (one writer, one repeat
  rule).

### The signals and the code that records each

| Signal | Recorded by | Subject | Evidence |
|---|---|---|---|
| `red-check` | `scripts/lanes/check.js`, where it appends a red run (`appendRun`, line 134) | each red lane, `<lane>` | the lane's first failing test and the run's log path |
| `red-ship` | `scripts/ship/ship.js` red run (line 133), check red inside ship included | the red lane, or the ship step that stopped | the run's log path and its reason line |
| `merge-gate` | `scripts/ship/train.js` `red` fact (line 74) and `merge <pr>` refusals (`merge-gate.js`) | `PR #<n>` lane or reason | the reason and the gate's log path |
| `merge-conflict` | `scripts/ship/ship.js:77` (sync conflict), `merge-gate.js:77` | the base branch | the conflicting files |
| `forced-fact` | `scripts/story/cli.js:183` (`fact --force`), `scripts/story/typed-set.js:37` (`set --force`) | the forced fields (`stage`, `agent`, `pr`) | the forced reason and who forced it |
| `fact-line` | `scripts/hooks/agents-status.js:223` ("fact line not recorded"), beside its finding | the fact kind of the bad line | the line and its why |
| `brief-refused` | `scripts/hooks/agents-status.js:80` (gate refusal) and the in-flight cap refusal after it | the role started | the refusal line |
| `blocked-tool` | `bin/trickster.js` `hook()`, when a hook exits 2 and its input has an `agent_id` | the hook name | the agent's role and the first stderr line |
| `review-round` | `agents-status.js` `stop()`, a reviewer's CHANGES when that role already said CHANGES on the story | the reviewer role | round number and the verdict sha |
| `round-cap` | the same place, the CHANGES after 2 fix rounds (the "Round cap" question of `work-router.md`) | the reviewer role | the open findings line |
| `correction` | the orchestrator, `story retro log`, in the turn the owner corrected it | the rule or skill it ran on | the owner's words, one line, and the fix (file or story) |

- The story of a signal: the run's or command's `--story`, else the story linked to the current branch
  (`link.branch`), else the hook's story (agents-status already resolves it), else the session's retro story.
- `blocked-tool` needs `hook()` to pipe stdin and read stderr instead of `stdio: "inherit"`; it still writes the input
  through and the stderr back unchanged, so the refusal Claude Code shows is the same. The main conversation's own
  blocked calls are not recorded (owner answer 2: "in an agent").
- Light mode records the signals too (a problem is a problem in any mode); recording writes only the story log, never
  a fact, so it changes no stage, agent or gate.

### Corrections: the orchestrator and the prompt reminder

- Skill `orchestrate` ("The playbook loop"): when the owner corrects a result, the same turn runs `trickster story
  retro log <id> --signal correction …` on the story in play (none: the session's), then fixes the rule as today.
  Its own brief errors (a brief the hook refused is already recorded) follow the same line.
- The prompt hook `scripts/hooks/guided-collab.js` adds one context line when the prompt reads as a correction (its
  pattern: see Questions, 3): `Owner correction? Log it now: trickster story retro log <id> --signal correction
  --subject <rule> --cause "<what went wrong>" --evidence "<their words>"`. It never blocks, like the rest of the hook.

### Session end, gather, retro, close

- `session-end` step 4 changes: the session's problems are already on their stories; the step only checks the
  conversation-only ones (corrections, wrong briefs) were logged with `story retro log`, then cleans up as today. No
  Inbox ideas and no linking.
- `trickster story retro gather` adds `problems`: every open `retro` entry of this clone's stories, each `{ story,
  signal, subject, cause, evidence, count, at, lastAt }`, sorted by count then `lastAt`; and to `numbers`:
  `problems` (open entries) and `problemRepeats` (the sum of counts), both fewer-is-better. The period line names
  them: `Gathered since <date>: … , <n> open problems`.
- Skill `retro` step 1 reads `problems` from the gathered file (no separate story reading); a finding may cite an entry
  as `#<id> <signal> <subject> x<count>`. Agent `retro` stays read-only.
- Closing: `trickster story retro close --report <file>` (see Questions, 1) marks every entry the report's gather
  listed `closed: { at, by: "retro <date>" }`; an entry recorded after the gather stays open for the next retro. The
  line: `Retro <date>: <n> problems closed`.
- Old "[Retro] Session problems <date>" stories whose steps or Inbox links predate this: see Questions, 6.

## State format

No format bump: `retro` is a new log type beside the others, the store's shape is the same, and an older pinned copy
only validates a log entry when it writes one, so it reads the entry as one more log line (test 14 checks it). So no `migrations.js` step unless the
owner wants the old problems stories converted (Questions, 6); that step would be state-only, `to: 8` with
`config.js` `FORMAT = 8`, and its test in `test/story-migration.test.js`.

## Failure modes

- Recording fails (store locked past the lock's wait, bad JSON, disk full): one stderr line, the check, ship, merge,
  hook or command keeps its own exit code and output. A hook never blocks for it.
- A signal with no story and no date's retro story yet: the story is created in the same lock as the entry; two
  processes at once create one story (the lock holds the check-and-create).
- A clone ref of another clone: not in this store, so the session's retro story takes it, the ref in the evidence.
- A noisy loop (the same lane red 30 times): one entry, count 30, the newest evidence.
- Evidence text from a test or hook output: clipped to 300 characters, escaped wherever a page shows it (the
  dashboard's story panel shows log entries already escaped); the store stays local state, never committed.
- The retro story itself in the gather: its entries are gathered like any other; the story is not a problem.

## Known limits

- Retro entries live in `stories.json` only, not the facts log: `doctor --restore` rebuilds stories without them.
- Each clone records and gathers its own problems; a retro on the owner's clone does not see another clone's.
- Signals outside trickster (a test run by hand with `node --test`, a GitHub run) are not recorded; the orchestrator
  logs them by hand if they matter.
- The correction pattern can miss a correction worded softly, or remind on a prompt that is not one; the reminder is
  one line and costs nothing when ignored.
- No transcripts or failed shell commands are read by the gather (the first project's `--transcripts`): see
  Questions, 7.

## Tests plan (failing first)

One journey file `test/journeys/retro-intake.test.js` (fake `gh`, fake lanes, temp folders with spaces and non-ASCII
letters), plus the existing files each signal's code already has. Commit: `Tests first: #395 retro intake`.

1. Log type: `retro` without `--signal`, `--subject` or `--evidence` refuses naming the missing one; `story log
   --type retro` refuses naming `story retro log`.
2. `recordProblem`: a story id → the entry on it; none → "[Retro] Session problems <date>" created once, reused by the
   next; 12 problems on one story all recorded (no cap).
3. Repeat: same signal and subject while open → one entry, count 2, newest evidence, first cause kept; after close →
   a new entry with count 1; another subject → its own entry.
4. Check: a red lane with `--story` → `red-check` on that story with the lane, failing test and log path; a green run
   → none.
5. Ship: a sync conflict → `merge-conflict` (files); a red check inside ship → `red-ship`.
6. Train / `merge <pr>`: a red PR → `merge-gate` on its story.
7. `story fact <id> <kind> --force "<why>"` and `story set --force` → `forced-fact` with the fields and reason.
8. agents-status: a bad fact line → `fact-line`; a builder start the gate refuses → `brief-refused`; a card-reviewer
   CHANGES once → nothing, twice → `review-round`, three times → `round-cap`.
9. `trickster hook <name>` with a fake hook that exits 2: with `agent_id` → `blocked-tool`, exit 2 and stderr
   unchanged; without `agent_id` → no entry.
10. guided-collab: a correction prompt → the reminder line in its context; a question → no line.
11. Gather: open entries in `problems` and `numbers.problems` / `problemRepeats`; closed ones left out.
12. Close: `retro close --report` closes the gathered entries only; one recorded after the gather stays open.
13. A recording failure (store file locked or unreadable) → the check's exit code and output unchanged, one stderr
    line.
14. A store holding `retro` entries: `story show`, `story list`, the dashboard's story panel and `doctor --specs` read
    it without error.

## Touches

- New: `scripts/story/retro-log.js` (the writer and repeat rule), `test/journeys/retro-intake.test.js`.
- `scripts/story/log-types.js` (the type), `scripts/story/retro.js` (gather's `problems`, `log`, `close`; at 179 lines,
  `close` and `log` may go to `retro-log.js` to stay under 260), `scripts/story/cli.js`, `scripts/story/typed-set.js`.
- `scripts/lanes/check.js`, `scripts/ship/ship.js`, `scripts/ship/train.js`, `scripts/ship/merge-gate.js`.
- `scripts/hooks/agents-status.js` (259 lines: the round count and the two calls need room; `handoffOf` and
  `branchHead` move to a helper first), `scripts/hooks/guided-collab.js`, `bin/trickster.js` (`hook()`).
- `skills/session-end/SKILL.md` step 4, `skills/retro/SKILL.md` steps 1 and 3, `agents/retro.md`,
  `skills/orchestrate/SKILL.md` (the playbook loop line).
- `docs/specs/trickster.md` `## Status`, `README.md` (the retro line), `docs/parity.md` (the row below).

## First real run

In this repo, through Claude Code, on the next story built after the merge: a builder's red `trickster check` and a
second card-review CHANGES leave a `red-check` and a `review-round` entry on its story; one owner correction in the
session leaves a `correction` entry from the orchestrator; `trickster story retro gather` lists the three with their
counts; the retro's `close` marks them closed and the next gather shows none.

## docs/parity.md row

New row under Skills, after "retro": `| Retro intake: problems recorded as they happen, gathered and closed by the
retro | .claude/skills/session-end/SKILL.md:18; orchestrate/batch.md:33 | partial skills/session-end/SKILL.md:21-22
(Inbox ideas linked from a "[Retro] Session problems" story; gather leaves them out; steps capped at 10) | #395 | Spec
docs/specs/retro-intake.md. |`, and the counts line one core row more (196 of 278; Workflow 141 of 172); both are in
this spec's commit. Built: the row becomes `done` with the new files' lines.

## Questions for the owner

1. When are entries closed: by a new `retro close --report <file>` the main conversation runs after the picks
   (the retro agent stays read-only), or inside `retro pick` (then a retro with no pick closes nothing)?
2. The field name for the problem's kind: `signal` (proposed, since every log entry already has a `kind` equal to its
   type), or `kind` as the decision words it, renaming the log's own `kind` for this type?
3. The prompt reminder: only on prompts that read as a correction (a pattern such as "no,", "wrong", "I said", "not
   what I asked", "you should have"), or one short line on every prompt while a story is in play?
4. Repeat key scope: the same signal and subject on the same story only (proposed), or across every story (one entry
   for "lane unit red" wherever it happens, the story of its first time)?
5. May a subagent write `story retro log` itself (a builder that meets a broken tool), or only hooks, tools and the
   main conversation?
6. Existing open "[Retro] Session problems <date>" stories: leave them for the next retro to read by hand and close
   (no migration), or a state migration (`to: 8`) that turns their steps and linked Inbox ideas into `retro` entries?
7. Gap 3 of the details: should gather also read failed shell commands (the `known-errors` hook's
   PostToolUseFailure) or transcripts as signals, or stay with the listed signals for now?
8. `forced-fact`: also for `story undo` (a forced fact the owner's Undo writes), or only `--force` typed in a
   command?
9. The session's retro story is per local date (a session past midnight gets two): keep, or key it to the session's
   hand-off instead?
