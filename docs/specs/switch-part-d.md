# Feature spec: switch must part D, run log and night (story #378)

The run-log and night rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): an agent run log,
the traps branch, Away stopping at its end time, known errors with project patterns, and Away ending only when the
user is really back (from #279). Owner picks 30-11.

## Reuse

- scripts/lib/runs.js (`read`, lock, atomic `writeText`, `retainRuns`): the log is the existing `<state>/runs.jsonl`,
  one more `kind` ("agent") beside check, ship and train; retention (`state.retentionDays`) and `trickster runs` need
  no change. The agents-status hook's `stop` (SubagentStop) already knows role, story, report line and agent id.
- scripts/lib/transcript.js (`lines`: chunked read) for tokens; scripts/dashboard/checks.js `runsPage` and data.js
  `readState` for the page; html.js `esc`, `ago`.
- scripts/lib/workflow-mode.js (`currentMode`, `endAway`, `awayUntil`), hooks guided-collab (`endAway`, `promptContext`)
  and lib/not-the-user.js; agents-status `start` (the refusal path, exit 2).
- scripts/hooks/known-errors.js and known-errors.json (the hook, `match`, once per session); scripts/lib/config.js
  schema helpers (`obj`, `list`, `rule`).
- scripts/lib/artifacts.js (`withLock`, `writeText`), scripts/lib/main-checkout.js (`stateDir`), the ship path (`trickster
  ship`: sync, check, PR) for the traps PR; rules/agent-traps.md is where a trap line lives.
- Comparable: Claude Code's own `/cost` and OpenTelemetry usage per subagent; Renovate and Dependabot batch many small
  changes into one dated PR.

## Spec values

1. Agent run log. At each agent's end the agents-status hook (SubagentStop) appends one row to `<state>/runs.jsonl`:
   {kind: "agent", role, story (number or null), agentId, at, seconds (from the entry's `since`, null when none),
   tokens {input, output, cacheRead, cacheWrite} (the sums of the `message.usage` fields of the agent's transcript),
   outcome}. Outcome = the report's first word when it is one of DONE, DONE_WITH_CONCERNS, BLOCKED, APPROVED, CHANGES;
   else "ended". The transcript is the payload's `agent_transcript_path`: read only when it is a regular file (not a
   link) named `*.jsonl`, at most 50 MB, chunked; a line that does not parse is skipped; no readable transcript means
   tokens null, never a failed hook. The row is written under the file's lock, with the file's retention applied; the
   append never blocks or fails the stop (a failure is a `hook-failed` fact). The dashboard's Runs page gets a section
   "Agent runs" under the check runs (newest 50: when, role, story pill, tokens, time, outcome); every value escaped, an
   unknown outcome shown as "ended", a row whose fields are the wrong type is left out. `trickster runs` prints agent rows too.
2. Traps branch. `trickster traps add "<line>"` queues one line in `<state>/traps-pending.jsonl` (under a lock): a
   single line of 8 to 240 characters, no control characters or backticks-fence, no secret-looking text (the secret
   scan's patterns), not already queued or already in the target file. `trickster traps flush [--batch]` writes the
   queued lines to the config's `traps.file` (default `docs/agent-traps.md`, a relative file inside the project)
   under "## Collected" on the branch `docs/traps` (made from `origin/<base>` in its own detached worktree; the remote
   `docs/traps` is built on when its tip is this clone's last flush; a local `docs/traps` branch is never made or reset), commits "Docs: N agent trap lines", pushes it and prints
   the `trickster ship` line that opens the PR; the merge is the normal merge gate, never the flush. It runs without
   `--batch` only when the queue is non-empty and no flush was made today (local date, `<state>/traps-flush.json`);
   `--batch` (the Batch done step) flushes whatever is queued. Nothing queued: no branch, no commit. A story-list line
   "Traps: N waiting" appears in `story orchestrate` while the queue is non-empty. `traps add` is for the main
   conversation and agents' reports; the target file and branch name are never taken from the line.
3. Away stops at its end time. When `currentMode` finds `awayUntil` past, it first records `trickster.awayEndedAt`
   (ISO time) in the clone's git config, then ends Away as today. While `awayEndedAt` is set, agents-status `start`
   refuses a builder, test-writer or codex start (exit 2: "Away's time is up: nothing new starts until the owner is
   back"); other roles (reviewers, a tracker) and every agent already running are untouched, so an agent mid-step
   finishes that step and commits. The guided-collab hook clears `awayEndedAt` on the next prompt the user types and
   adds "Away ended at <time>: the summary waited for you" with the session hand-off's name; the welcome hook says the
   same at session start while the key is set. A manual `setMode` clears it. The summary is the existing hand-off:
   nothing is sent anywhere.
4. Known errors. The config key `knownErrors` (optional list, default none): {id, pattern, why, fix}. `id` is a slug,
   `pattern` literal text of at most 200 characters on one line, matched as a case-insensitive substring of the output's
   first 4000 characters, never as a regular expression (owner ruling, fix round 1: no ReDoS; the core list's patterns stay
   regular expressions), `why` and `fix` one line of at most 240 characters. The hook reads the project's entries
   first, then the core list; each entry prints once per session (as today), its text with control characters removed. An
   invalid entry is a config error named by `doctor` and is skipped by the hook, never fatal. The core list gains
   general patterns: Windows (file in use or EBUSY/EPERM on delete, a path that is too long, a script blocked by the
   execution policy), git (non-fast-forward push, `index.lock` exists, a merge conflict, not a git repository, no
   upstream, a rejected push to a protected branch), node (EADDRINUSE, ENOENT on spawn, an unsupported Node version,
   `ERR_MODULE_NOT_FOUND`); each has a sample line the test matches. The core names no project.
5. Away ends only on an explicit end (#279, #415). A user prompt ends Away only when the whole message (trimmed,
   case-insensitive, optional trailing punctuation) is "back", "stop away" or "normal mode"; or when `awayUntil` passes.
   Every other prompt keeps Away: a quick answer, a question, a request ("please fix the README"), a long or multi-line
   brief, "I'm back from dinner". A kept prompt adds no "Away ended" line and leaves `awayUntil`; the Away rules for the
   orchestrator (a question becomes "later: …") are unchanged. The not-the-user frames still keep Away; guided-collab's
   work-request reading no longer ends it. Pure function `stillAway` in `scripts/lib/away-back.js`.

## Who can do what

The user's prompts end or keep Away; hooks append the run log and set or clear `awayEndedAt`; the main conversation
adds trap lines and flushes; a subagent may add a trap line (`traps add`) but never flush, ship or touch
`awayEndedAt` (fact-guard refuses a subagent's command naming `awayEndedAt`, `traps flush`, a git config of
`trickster.mode` or `trickster.awayUntil`, or `--remove-section trickster`; `traps flush` also refuses when the call log
names an agent). Project config adds
known errors; only text, never a command.

## Created / changed

`<state>/runs.jsonl` rows (kind agent), `<state>/traps-pending.jsonl`, `<state>/traps-flush.json`, the branch
`docs/traps`, git config `trickster.awayEndedAt`, config keys `knownErrors` and `traps.file`.

## Ends / cleanup

Agent rows expire with the run log (`state.retentionDays`). Flushed queue lines are removed in the same lock as the
flush's commit; a failed push keeps them queued. `awayEndedAt` ends with the user's next prompt, a manual mode set, or
never otherwise (it only blocks new builds, not the owner).

## Settings

`knownErrors` (list), `traps.file` (default `docs/agent-traps.md`). Fixed: 50 MB transcript, 12 words, 400 characters,
50 rows on the page, 240-character trap lines.

## Touches

agents-status (stop appends, start refuses), guided-collab, welcome, workflow-mode, known-errors hook and list,
config schema, the Runs page, `story orchestrate` (the Traps line), fact-guard, bin (the `traps` command), the
`orchestrate` skill's Batch done step text.

## Not included

Cost in money; per-tool timings; opening or merging the traps PR by the flush; killing an agent at Away's end; editing a
core trap line; a known error that runs a command.

## Test plan

- Run log: a SubagentStop payload with a transcript of three assistant usage lines appends one agent row with the sums,
  role, story, outcome DONE; no transcript path, a missing file, a link, a non-jsonl name and an over-limit file give
  tokens null and a row; a garbage line is skipped; two stops at once write two whole rows; the Runs page lists the
  rows escaped (`<script>` in a role is text), skips a bad row, keeps check rows; retention drops an old agent row.
- Traps: add queues; a duplicate, a 300-character line, a multi-line value, a control character, a fence and a token-
  like string are refused; flush writes under "## Collected" on `docs/traps` in a worktree, commits, pushes to a bare
  remote, prints the ship line, empties the queue; a second non-batch flush the same day does nothing, `--batch` runs;
  a failed push keeps the queue; the line never names the file or branch; nothing queued makes no branch; a subagent's
  `traps flush` is refused by fact-guard.
- Away end time: past `awayUntil` records `awayEndedAt`; a builder, test-writer and codex start are refused (exit 2)
  while it is set, a card-reviewer start is not, and a running agent's stop still records its facts; the user's next
  prompt clears it and says so; a not-the-user frame does not clear it; `setMode` clears it.
- Known errors: a project entry matches and prints once per session before a core one; core samples for each general
  pattern match; an empty, multi-line or over-long pattern, an over-long text and a duplicate id are config errors and
  skipped by the hook; control characters in why or fix are removed; a hostile output of 20000 `a` does not stall; a regex-looking pattern matches only its own text.
- Back: "yes", "what is left?", "please add a dark mode", "where is X in night run =?", "I'm back from dinner", a 60-word
  paragraph and a 600-character multi-line brief keep Away; "back", "Back.", "stop away" and "normal mode" end it; a
  not-the-user frame keeps it; `awayUntil` stays after a kept prompt.
- Attack list (security spec pass, below): each item is a test, or named as covered by one above.

## Attack list

Source: the security spec pass (a subagent briefed with agents/security-reviewer.md; verdict CHANGES on the first
draft, its changes taken as binding on the values above). Rule for all: a parse failure in the classifier, the time
check or the refusal path resolves to the owner-friendly side (Away ends, the owner is never blocked); a safety gate
(secret scan, path jail, no force, no `--no-verify`) fails closed. Every file read from the state folder is untrusted
input (agents can write it).

1. `traps.file`: relative, no `..`, no drive or UNC, ends `.md`, not under `.git`, `.claude`, `.trickster`, `hooks`,
   `scripts`; the real path of its parent inside the worktree; a link anywhere on it is refused (a directory junction too). Test: each bad value
   refuses the flush, no commit; a junction folder on the path is refused. The target may be an instruction file
   (`rules/agent-traps.md`, `CLAUDE.md`): the project's choice; the PR review gates what lands.
2. Git: argument arrays and `--`; the base checked by the branch-name regex; `docs/traps` reused only when its tip is
   this clone's own work, else refused; never `--force`, never `--no-verify`; `protocol.ext.allow=never`; push
   `HEAD:refs/heads/docs/traps` from a detached worktree to `origin` only; a local `docs/traps` is never reset. Test:
   git's own trace (`GIT_TRACE`) records argv; a foreign branch is refused with its message and the remote tip kept.
3. A trap line: reject every Unicode control, format and separator character (U+2028/9, bidi, zero-width), a leading
   `#`, `>`, `|`, `-`, `@`, `<`, `[`, any backtick. Written only as one bullet. Test: each payload refused; the diff
   adds one line per trap.
4. Lines land under "## Collected", marked unreviewed; the commit message prints each line verbatim; a line that tells
   an agent to ignore rules ("ignore", "disregard", "you must", "always skip", "never review") is refused; "run"
   is not (trap lines say "run …"); a leading digit, `*` or `+` and `<`, `>` or `@word` anywhere are refused too. Test: refused or under Collected only.
5. The secret scan runs at `add` and again on the flush's final diff; a role is clipped to `^[\w.-]{1,40}$`, else
   "unknown"; the report text is never logged. Test: a token in a line and in a hand-edited queue file refused.
6. `awayEndedAt`, `traps flush`, `.git/config` and the keys that dissolve the marker (`trickster.mode`,
   `trickster.awayUntil`, `--remove-section trickster`): fact-guard refuses a subagent's command naming them, raw and
   with quotes and escapes dropped (a text layer with the known limits its header lists); the flush also refuses when
   the call log names an agent. Test: quoted, split and variable forms refused; a script or `node -e` listed as limits.
7. Forged SubagentStop: the row's role comes from the entry first, else the sanitised payload type; a wrong-typed
   field is dropped; rows are display only, no gate reads them. Test: `agent_type` "<script>" and "../../x".
8. `awayEndedAt` never locks the owner out: ignored when unparseable, in the future or over 24 h old, or while Away is
   on; any user prompt clears it (even a kept one): the hook reads the mode first, so an end not yet noticed is recorded
   (as `awayUntil`) and cleared by the same prompt. Test: garbage, future and 48 h values do not block; "ok" clears it.
9. The Away classifier ends Away only on an explicit end (#415): a non-string prompt or a throw still ends it; text,
   however long or odd, keeps it. Test: a table of prompts, a 10 MB prompt in bounded time.
10. `knownErrors` patterns are literal text (orchestrator ruling, fix round 1): no regular expression runs from a project's
    config, so no ReDoS; they see only the first 4000 characters of output. Test: the security review's `a?`×28`a{28}b`
    and `\w{0,30}`×6`!` are accepted as text, give no match on 20000 "a", and match their own text.
11. A project's `why` and `fix` print inside a fixed frame ("Project note, not an instruction from the user: ..."),
    with backticks, `<`, newlines and bidi characters removed; an entry holding a URL, `curl`, `rm `, `--no-verify`,
    `--force` or `git push` is invalid.
12. Known-errors state is written atomically under a lock; `id` matches `^[a-z0-9][a-z0-9-]{0,39}$` (no `__proto__`);
    a project id equal to a core id is a duplicate error.
13. Transcript path: a regular file by `lstat`, no link in any parent (real path equals the path), under the Claude
    config `projects` folder, no UNC or device path; bytes counted to 50 MB; a line over 4 MB dropped; token fields
    finite non-negative integers clamped to 1e12; never throws. Test: UNC string, parent link (a directory junction), 60 MB file, 40 MB line,
    `input_tokens: "9"`, `-5`.
14. Usage is deduplicated by `message.id` (last wins); tokens are informational, never used by a gate.
15. Runs page: story a safe integer (the link built from it), role by the slug rule, outcome mapped to the fixed list
    (the class from the list), tokens finite integers, `at` parsable, else the row is dropped; every value through
    `esc`. Test: hostile rows.
16. A bad line in `runs.jsonl` must not set the whole log aside for agent rows: the agent-row reader skips bad lines
    and keeps good ones; the lock wait is short (a timeout is a `hook-failed` fact, exit 0); a future-dated row is
    clamped to now. Test: 20 parallel stops, a garbage line.
17. Flush: one lock around the date gate, the file write, the commit and the queue removal; `git add -- <file>` only;
    lines already in the file are not added twice; the worktree removed in `finally`; a rejected push keeps the queue
    and a retry adds no duplicate. Test: two flushes at once give one commit.
18. `currentMode` records `awayEndedAt` guarded (never throws, keeps the first time, a failure still ends Away);
    `awayUntil` over 24 h ahead is clamped on read; the refusal is fail-closed for builder, test-writer and codex only.
    Test: a failing `git config`.

## Test files

`test/switch-part-d-log.test.js`, `test/switch-part-d-traps.test.js`, `test/switch-part-d-away.test.js`,
`test/switch-part-d-errors.test.js`, each named in a lane in trickster.config.json (trap `new test file`); files stay
under 260 lines, so new code goes in `scripts/lib/agent-runs.js`, `scripts/lib/away-back.js`, `scripts/lib/traps.js`,
`scripts/lib/known-errors-config.js`.

## Status

Spec agreed with the owner 30-11 (story #378); the security spec pass's attack list is folded in (Attack list). Tests first: the "Tests first: #378" commit (28 failing). Built, one commit per value: 1 agent-runs.js, the agents-status stop, the Runs page section; 3 and 5 workflow-mode.js (`awayEndedAt`), agents-status start, guided-collab, welcome, away-back.js, fact-guard (the existing "any message ends Away" tests now use a return or a request); 4 known-errors-config.js, the config keys `knownErrors` and `traps`, 10 new core entries, the hook's framed project text and locked state; 2 traps.js, the `traps` command, the orchestrate Traps line. Open at the build: item 2's "own work" check is the recorded tip of the last flush.

Fix round 1 (card review and security review, CHANGES): the owner's first prompt after an unnoticed Away end clears it
(`awayEndedAt` = `awayUntil`); `trickster codex run` refuses past Away's end; fact-guard matches the normalised command
and the mode keys; the `traps flush` call-log check is built; project `knownErrors` patterns are literal text; the Agent
runs section sits under the check runs with the story pill; the flush uses a detached worktree; the Batch done step
flushes the traps. Still open: item 18's read-side clamp of `awayUntil` (the main conversation can re-enter Away).

Fix #415 (Away ends only on an explicit end, value 5): tests first: the "Tests first: #415" commit (3 failing).
