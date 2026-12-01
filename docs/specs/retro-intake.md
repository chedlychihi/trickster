# Retro intake: every problem is recorded when it happens and gathered by the retro (#395)

Feature (parity with the first project). Today the problems of a session reach the retro only at session end: skill
`session-end` step 4 files each one as an Inbox idea and links it from the owner's "[Retro] Session problems <date>"
story; `trickster story retro gather` leaves those stories out (only the retro agent reads them); nothing records a red
check, a forced fact or a refused brief by itself; and a busy session's problems story hits the 10-open-steps cap
(`scripts/story/steps.js:7`). The first project records each problem as one step with its cause and fix, its gather
lists them and the retro closes the ones it covered. Comparable tools group errors the same way (one issue per
fingerprint with a count and a last-seen time).

The tests plan, the first real run and the parity row: `retro-intake-tests.md`.

## Owner answers (01-12)

1. Each problem is a `retro` log entry on the story it happened on (the session's retro story when there is none),
   with its cause and evidence. No step cap (a log entry is not a step). The retro gathers every open entry since the
   last retro and closes them.
2. Auto signals: a red check, ship or merge gate (lane, test, log path); forced facts and hook blocks (`fact --force`,
   "fact line not recorded", a refused brief, a blocked tool call in an agent); rounds and conflicts (CHANGES past round
   1, the round cap, a merge conflict left by ship); owner corrections, logged by the orchestrator in the same turn (the
   prompt hook reminds it).
3. Repeats: the same signal and subject add one to the open entry's count and replace its evidence with the latest.

## Owner answers 01-12 (spec questions)

1. Closing: `trickster story retro close --report <file>`, run by the main conversation after the picks, closes every
   entry the report covered.
2. The field is `signal` (the log's own `kind` stays the type name).
3. The prompt reminder only on prompts with correction words.
4. Repeats count on the same story only.
5. Subagents may write `story retro log`, through the same writer (security pre-check: `correction` entries only,
   see Who can do what).
6. No migration: old "[Retro] Session problems" stories stay as they are and the gather lists them.
7. Failed shell commands seen by the `known-errors` hook are a signal now; transcripts come later.
8. `forced-fact` only for a typed `--force`, not for `story undo`.
9. The session's retro story is per session hand-off, not per date.

## Reuse

- `appendRun` (`scripts/lib/runs.js:15`) is the one place both check (`check.js:134`) and ship (`ship.js:133`) write a
  run with its status, lanes and reason: one recording call there covers `red-check` and `red-ship`.
- `store.record` (`scripts/story/store.js:119`): `fact --force` (`cli.js:183`) and `set --force` (`typed-set.js:37`)
  both reach it with `via: "forced"`; one call there covers both and any later forced path. `story undo` writes
  `why: "undo"` in the fact's data (`moves.js:44`) and is skipped there (answer 8).
- Gather's `forced` list (`retro.js:111`, `check-invariants.js:75`) stays: it is every forced fact of the period, undo
  included, for `story check`. The `forced-fact` entry is kept beside it (owner answer 2) because it carries the
  per-story count and is closed by the retro; the retro reads the entries, not both.
- `typedEntry` (`log-types.js:28`) builds the entry: `TYPES.retro` gets `needs: ["signal", "subject", "evidence"]`,
  `also: ["count", "lastAt", "closed"]` and a `cli` refusal, so the writer passes those fields through it.
- The store's `change` lock (`withLock`, `scripts/lib/artifacts.js:87`) with its `timeoutMs`; `withItem` and
  `logEntry` (`management.js:46`) for the write; `saveSession`'s hand-off file (`handoffs.js:62`) for the session time.

## Behaviour

### The entry

```
{ at, by, type: "retro", kind: "retro", text: "<cause>", signal: "<signal>", subject: "<subject>",
  evidence: "<log path, file:line, PR or command line>", count: 1, lastAt, closed: null }
```

- `signal`: one of the closed list below; `subject`: what failed, from the signal's own data. Together they are the
  repeat key, on one story only (answer 4).
- `count` starts at 1; a repeat sets `count + 1`, `lastAt` and the newest `evidence` (the first cause text kept). A
  repeat by a different writer (`by`) than the entry's keeps the earlier evidence: only count and `lastAt` change.
- Secrets: the writer runs `subject`, cause and evidence through the secret scan (`scanText`, as
  `scripts/story/learn.js:22`) before clipping; a flagged field is stored as `[redacted]`. Every page that shows an
  entry escapes all its fields (the story panel, `scripts/dashboard/panel-log.js`, escapes before decorating).
- `closed`: `{ at, by: "retro <date>" }` once a retro took it; a closed entry is never counted again, and the next
  problem with the same key opens a new entry.
- One writer: `recordProblem(store, { story, signal, subject, cause, evidence, by }, { lockMs })` in a new
  `scripts/story/retro-log.js`. It finds the story (an id or a clone ref; none, or not in this clone: the session's
  retro story), finds an open entry with the same key on it, and writes or updates it in one `store.change`. It never
  throws: a failure is one stderr line `retro entry not recorded: <why>` and the caller's exit code is unchanged.
- The session's retro story (answer 9): a session runs from one `story handoff session` to the next. The first entry
  that needs a story after the latest hand-off creates "[Retro] Session problems <YYYY-MM-DD HH:MM>" (local time of
  creation), stage Inbox, kind other, with `session: <the latest session hand-off's `at`, or null>`; later entries reuse
  the open story whose `session` equals it. A new hand-off starts a new one.
- By hand: `trickster story retro log [<id>] --signal <s> --subject <s> --cause "<text>" --evidence "<text>"` (no id:
  the session's retro story). `story log <id> --type retro` refuses, naming that command.

### The signals and the code that records each

| Signal | Recorded by | Subject | Evidence |
|---|---|---|---|
| `red-check` | `appendRun` with kind `check` and status red | each red lane | the lane's first failing test and the run's log path (an optional `red` detail check.js passes) |
| `red-ship` | `appendRun` with kind `ship` and status red | the red lane, or the ship step that stopped | the reason line and the log path |
| `merge-gate` | `train.js:74` (`red` fact), `merge <pr>` refusals (`merge-gate.js`) | `PR #<n>` | the lane or reason and the gate's log path |
| `merge-conflict` | `ship.js:77` (sync conflict), `merge-gate.js:77` | the base branch | the conflicting files |
| `forced-fact` | `store.record`, a fact with `via: "forced"` and no `why: "undo"` | the forced fields (`stage`, `agent`, `pr`) | the reason and who forced it |
| `failed-command` | `known-errors.js`, only when it matches an entry | the entry's id (`<id>` or `project:<id>`) | the command's first 120 characters and the matched line |
| `fact-line` | `agents-status.js:223`, beside its finding | the fact kind of the bad line | the line and its why |
| `brief-refused` | `agents-status.js:80` (gate refusal) and the in-flight cap refusal after it | the role started | the refusal line |
| `blocked-tool` | `bin/trickster.js` `hook()`, a hook exiting 2 on an input with `agent_id` | the hook name | the agent's role and the first stderr line |
| `review-round` | `agents-status.js` `stop()`: a reviewer's CHANGES when that role already said CHANGES on the story | the reviewer role | round number and verdict sha |
| `round-cap` | the same place, the CHANGES after 2 fix rounds ("Round cap", `work-router.md`) | the reviewer role | the open findings line |
| `correction` | the orchestrator, `story retro log`, the turn the owner corrected it | the rule or skill it ran on | the owner's words and the fix (file or story) |

- The story of a signal: the run's or command's `--story`, else the story linked to the current branch
  (`link.branch`), else the hook's story (agents-status resolves it), else the session's retro story.
- `failed-command`: no match, no entry (a failed grep or test run is not a problem by itself). The hook already
  names each entry once per session, so a repeat counts once per session.
- Hooks (`known-errors`, `agents-status`, `hook()`) share one 2000 ms lock deadline per hook run, not per signal:
  the run's signals go into one `store.change` where they can, and after the first "not recorded" line the rest of
  the run's signals are skipped. Tools (check, ship, merge, `story`) use the lock's default wait; check records all of
  a run's red lanes in one `store.change`.
- `blocked-tool`, fail closed: `hook()` pipes stdin, stdout and stderr (`spawnSync` with `maxBuffer` 64 MiB). It
  settles the child's exit code and output first (on `ran.error` with status 2 the 2 is kept) and writes stdout and
  stderr back byte for byte; then the whole recording step (parsing the input for `agent_id`, the require of
  `retro-log.js`, the write) sits in one try/catch that can never change that exit code or output, only add one
  "retro entry not recorded" line after the hook's stderr. This matters because `hooks/pinned.js:156` turns any exit
  other than 2 into 0, which lets a refused call through. The main conversation's own blocked calls are not recorded
  (answer 2: "in an agent").
- Light mode records too; recording writes only the story log, never a fact, so it moves no stage, agent or gate.

### Corrections: the orchestrator and the prompt reminder

- Skill `orchestrate` ("The playbook loop"): when the owner corrects a result, the same turn runs `trickster story
  retro log <id> --signal correction …` on the story in play (none: the session's), then fixes the rule as today.
- `scripts/hooks/guided-collab.js` adds one context line only when the prompt has a correction word or phrase (Spec
  values): `Owner correction? Log it now: trickster story retro log <id> --signal correction --subject <rule> --cause
  "<what went wrong>" --evidence "<their words>"`. It never blocks, like the rest of the hook.

### Session end, gather, retro, close

- `session-end` step 4: the problems are already on their stories; the step only checks the conversation-only ones
  (corrections, wrong briefs) were logged with `story retro log`. No Inbox ideas, no linking.
- `retro gather` writes `gatheredAt` and `problems`: every open `retro` entry of this clone, each `{ story, signal,
  subject, cause, evidence, count, at, lastAt }`, sorted by count then `lastAt`; `numbers.problems` (open entries)
  and `numbers.problemRepeats` (sum of counts), both fewer-is-better; and `oldProblemStories: [{ id, title,
  openSteps }]`, every open "[Retro] Session problems" story with no `retro` entry (answer 6). Its line ends
  `, <n> open problems`.
- Skill `retro` step 1 reads `problems` and `oldProblemStories` from the gathered file; a finding cites an entry as
  `#<id> <signal> <subject> x<count>`. Agent `retro` stays read-only.
- `retro report --findings <file> [--gathered <file>]` (default `<state>/retros/gathered.json`) copies `gatheredAt`
  and each gathered entry's `{ story, signal, subject, at, count, lastAt }` into the report as `problems`.
- `retro close --report <file>` (answer 1), main conversation only, after `retro pick`: closes each report entry whose
  current `count` and `lastAt` still equal the gathered ones; an entry that repeated or appeared after the gather stays
  open. Line: `Retro <date>: <n> problems closed, <m> left open (repeated after the gather)`.

## Who can do what

- Hooks and tools record their signals; nobody types a `retro` entry with `story log`.
- The main conversation writes `story retro log` with any signal. Subagents (answer 5, narrowed by the security
  pre-check) write only `--signal correction`; any other signal under `TRICKSTER_AGENT` is refused, since the hook and
  tool signals belong to their recorders and an agent could otherwise overwrite the record of its own blocked call.
- Only the main conversation runs `retro close` (the retro agent never changes stories): `story retro close` is
  refused when `caller()` names an agent (`TRICKSTER_AGENT`, as `cli.js` refuses forced facts), and the `fact-guard`
  hook refuses a subagent's Bash or PowerShell `story retro close` with exit 2, as it refuses `story undo`. Both fail
  closed: nothing is closed. The owner closes old "[Retro] Session problems" stories by hand.

## Ends / cleanup

- An entry ends when a retro closes it; its story keeps it in the log as history.
- `retro close` then moves each session retro story (one with a `session` key) whose `retro` entries are all closed
  and which has no open step to done, through the path `story done <id>` uses, with the note `closed by retro <date>`.
- Old problems stories (no `session` key) are never moved by `close`.

## Not included

Transcripts (answer 7, later); other clones' problems; entries in the facts log; a dashboard view of problems; the
main conversation's blocked tool calls; `story undo`; failed commands no known-errors entry matches; proposals made
from entries without the retro.

## Spec values

- Signals (closed list): `red-check`, `red-ship`, `merge-gate`, `merge-conflict`, `forced-fact`, `failed-command`,
  `fact-line`, `brief-refused`, `blocked-tool`, `review-round`, `round-cap`, `correction`.
- Correction words (case-insensitive, whole words, English only): a prompt starting with `no`, `nope`, `wrong`,
  `stop`; or containing `that's wrong`, `that is wrong`, `not what I asked`, `I said`, `I told you`, `you should
  have`, `why did you`, `don't do that`, `you forgot`, `that's not right`. Other languages: not matched.
- Hook lock wait: 2000 ms. `failed-command` command clip: 120 characters.
- Writer's choices, for the owner to confirm at review: the retro story title "[Retro] Session problems <YYYY-MM-DD
  HH:MM>" (local time); the evidence and cause clip at 300 characters each; `closed.by` as `retro <date>`; the entry's
  `by` as the hook's or tool's name (`hook`, `check`, `ship`, `merge`, `story`), the agent's role, or `claude`.

## State format

No format bump. `retro` is a new log type, and the retro story's `session` an optional item key. Every write keeps
keys it does not know: `store.change` writes the whole list back, item edits spread `...item` (`management.js:5`,
`stories.js:129`) and log appends spread the old log (`management.js:40`, `:46`), so an older pinned copy's writes
keep `session` and the entry's fields (test 16). An older copy only validates a log entry it writes. No
`migrations.js` step (answer 6).

## Failure modes

- Recording fails (lock wait passed, bad JSON, disk full): one stderr line; the check, ship, merge, hook or command
  keeps its exit code and output.
- Two processes need the session's retro story at once: the check-and-create runs inside one `store.change`, so one
  story is created (test 17).
- No session hand-off yet in this clone: `session` is null and every entry before the first hand-off shares it.
- A clone ref of another clone: not in this store, so the session's retro story takes it, the ref in the evidence.
- A noisy loop (the same lane red 30 times): one entry, count 30, the newest evidence.
- Evidence from test or hook output: clipped (Spec values), escaped wherever a page shows it (the story panel escapes
  log entries already); the store stays local state, never committed.
- A retro story's own entries are gathered like any other; the story is not a problem.

## Known limits

- Entries live in `stories.json` only: `doctor --restore` rebuilds stories without them.
- Each clone records and gathers its own problems.
- Signals outside trickster (a test run by hand, a GitHub run) are not recorded; the orchestrator logs them by hand.
- The correction list misses a softly worded correction and can remind on a prompt that is not one.
- `failed-command` sees only Bash and PowerShell failures, once per known-errors entry per session.
- Recording in `hook()` runs after the child exited, so it adds up to 2 s inside `pinned.js`'s 15 s hook budget; a
  gate that already takes near 13 s could time out (Claude Code treats a timeout as non-blocking). Accepted while the
  gates stay fast; the alternative is a detached recorder.
- A hook that denies through JSON stdout (`permissionDecision: deny`) with exit 0 is not recorded as `blocked-tool`.
- The secret scan catches what `scanText` knows; an unknown token shape can still reach an entry (local state only).

## Touches

- New: `scripts/story/retro-log.js` (writer, repeat rule, `log`, `close`), `test/journeys/retro-intake.test.js`.
- `scripts/story/log-types.js`, `scripts/story/retro.js` (gather, report), `scripts/story/store.js` (`record`),
  `scripts/story/cli.js` (the `retro log` / `close` words), `scripts/story/handoffs.js` (the latest session time).
- `scripts/lib/runs.js`, `scripts/lanes/check.js` (the `red` detail), `scripts/ship/train.js`,
  `scripts/ship/merge-gate.js`, `scripts/ship/ship.js` (conflict).
- `scripts/hooks/agents-status.js` (259 lines: `handoffOf` and `branchHead` move to a helper first, so it stays
  <= 260), `scripts/hooks/guided-collab.js`, `scripts/hooks/known-errors.js`, `bin/trickster.js` (`hook()`),
  `scripts/hooks/fact-guard.js` (refuses `story retro close`), `scripts/dashboard/panel-log.js` (if it shows new fields).
- `skills/session-end/SKILL.md` step 4, `skills/retro/SKILL.md` steps 1 and 3, `agents/retro.md`,
  `skills/orchestrate/SKILL.md` (playbook loop line).
- `docs/specs/trickster.md` `## Status`, `README.md` (the retro line), `docs/parity.md` (row in the spec's commit).

## Status

Spec agreed 01-12 (owner answers above); spec review round 1 fixed (gather link and close race, settled values,
reuse, template sections, tests); security pre-check fixes (`hook()` fails closed, close and non-correction
signals refused for agents, evidence kept across writers, secret scan and escaping, one lock deadline per run). Built
(01-12, #395): `scripts/story/retro-log.js` and `retro-record.js`, the signals in `runs.js`, `merge.js`, `train.js`, `ship.js`, the hooks and `hook()`.
