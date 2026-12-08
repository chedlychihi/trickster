<!-- template: spec -->
# Feature spec: a checkpoint hand-off before the context runs out

Feature: a long session is warned once before its context is full and told the better way on: `/compact` while work is
  live, a hand-off and `/clear` between stories. Any compact (auto or manual) first saves a checkpoint, and the
  compacted session gets it back. Every session hand-off also carries "Milestones this session" and "Next" lines.
Goal: today a hand-off is only written at wrap-up (skill `session-end`). A long session hits Claude Code's auto-compact
  first, and its summary loses the plan, the in-flight branches and the agents' state. Prompted by a reel (29-11): the
  usual tip is "compact, or save a HANDOFF file and clear". Trickster already has that hand-off; it only lacks the
  mid-session trigger.
Who: every person running a trickster session (main conversation; agents are not warned).
Terms:
  - Live: an agent is running (the agents-status record), or a story is in stage `tests`, `building` or `checks` with
    an open step.
  - Checkpoint: a hand-off written by a hook from the state alone, no model call.
Flow:
  1. Each prompt, hook `guided-collab` (UserPromptSubmit) reads the context size from the transcript: the last
     main-thread assistant entry (`isSidechain` not true) with a `usage` whose sum
     `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` is above 0. It reads the file's last 256 KB
     only and skips a partial last line.
  2. No line while Claude Code's autocompact is on (#384): the PreCompact checkpoint covers it. Claude Code records it
     as `autoCompactEnabled` in its global config `.claude.json` (in `CLAUDE_CONFIG_DIR` when set, else the home
     folder); a missing file or key reads as on. The window comes from the model of the entry the size was read from, or
     Claude Code's settings model (`ANTHROPIC_MODEL`, else `model` of the local, project or user settings, the user's in
     `CLAUDE_CONFIG_DIR` when set): `[1m]` in either is 1,000,000 tokens, else 200,000; no model on the entry → no line. The limit is the percent of that
     window: this clone's `git config trickster.compactAt` (an integer 1-100, set from the chat as the mode is; any
     other value is ignored), else `handoff.warnPercent` (default 40). Size at or over the limit and no warning since
     this session's last compact → one added-context line:
     - live → "Context <n>k: run /compact now (work is live; a checkpoint is saved first)."
     - otherwise → "Context <n>k: save the hand-off (`trickster story handoff session …`), then /clear and orchestrate."
     The mark is `<state>/context-warned.json`, `{ "<session id>": "<at>" }`, one session kept and overwritten as
     `reload-seen.json` is. The checkpoint hook clears it, since a compact keeps the session id.
  Steps 3-5 are superseded (#698 part 2, value 22 of `status-and-tracks-parts.md`): a compact writes `status.md`.
  3. Hook `checkpoint` (PreCompact, `manual` and `auto`) saves the checkpoint, at most 4000 characters, as:
     ```
     Checkpoint (<auto|manual> compact, <at>)
     Goal: <batch goal or "none">
     Path left: #<id> (<title>), …
     In flight: #<id> (<title>): <stage>, <branch or "no branch">, next: <first open step or "none">
     Agents: <agent> on #<id>, … | none
     ```
     One "In flight" line per in-progress story. Over 4000: titles go first, then the last "In flight" lines become
     "+<n> more (trickster story list)". Never refused for length.
  4. The checkpoint goes into `session.json`'s own `checkpoint` field (`{ text, at, trigger }`) and replaces the last
     checkpoint only. It never touches `text` (the person's hand-off) or `history`, which keep human hand-offs only.
  5. After the compact, hook `welcome` (SessionStart, `source: "compact"`) already runs `story orchestrate`. That command
     prints the person's hand-off, then the checkpoint when it is newer. On `compact` the welcome skips its first-run and
     non-owner lines.
  6. Skill `session-end` step 5 writes the hand-off with a "Milestones this session: …" line and a "Next: …" line on top of
     its five. A person's hand-off newer than the checkpoint makes orchestrate leave the checkpoint out.
Who can do what: hooks only warn and save; the person chooses compact or clear. A hook never runs /compact or /clear.
Created / changed: `session.json` gains the optional `checkpoint` field (old files read as today; no migration);
  `<state>/context-warned.json` (one entry, overwritten).
Ends / cleanup: the warning mark holds one session and is overwritten; the checkpoint is replaced by the next one.
Settings: `handoff.warnPercent` (integer 1-100, default 40; #384 replaced `handoff.warnTokens`), overridden per clone
  by `git config trickster.compactAt <percent>`; `handoff.checkpoint` (boolean, default true; false turns off steps
  3-4). The section and its defaults live in `scripts/lib/config-handoff.js` (as `config-learn.js`; `config.js` is at
  259 lines). Config FORMAT 6: migration `to: 6` drops an old `handoff.warnTokens` with a notice naming
  `handoff.warnPercent` (`scripts/lib/migrations.js`).
Notifications: the one warning line. A hook failure exits 0 and is logged as the other hooks log theirs.
Touches: `hooks/hooks.json` (PreCompact → `checkpoint`); `scripts/hooks/guided-collab.js` plus a small
  `scripts/hooks/context-size.js`; `scripts/hooks/checkpoint.js` (new); `scripts/hooks/welcome.js` (the `compact` source);
  `scripts/story/handoffs.js` (`saveCheckpoint`, `readSession` unchanged); `scripts/story/orchestrate.js` (prints the
  checkpoint); `scripts/lib/config-handoff.js`; skills `session-end` (step 5), `orchestrate` (a checkpoint resumes as
  a hand-off); `README.md`; `docs/specs/trickster.md` `## Status`. #384: `scripts/hooks/context-size.js`,
  `scripts/lib/workflow-mode.js` (exports `gitConfig`), `scripts/lib/config-handoff.js`, `scripts/lib/config.js` (FORMAT 6), `scripts/lib/migrations.js` (`to: 6`).
Reuse: `writeJson` (atomic) and the `session.json` file (`handoffs.js`); the `reload-seen.json` pattern
  (`guided-collab.js`); the agents-status record; `batchLine` and the in-progress list (`orchestrate.js`); `WIP_STAGES`
  (`retro-lenses.js`); the config section pattern of `config-learn.js`.
Not included: a `HANDOFF.md` mirror; a model-written checkpoint summary; warning agents; changing Claude Code's own
  compact threshold.
Open questions: none. The spec review (29-11) checked the PreCompact and SessionStart `compact` payloads from what it
  knows of the docs. The real run confirms them.

## Spec values

- `handoff.warnPercent`: integer 1-100, default 40 (80000 tokens of a 200k window, 400000 of a [1m] one).
  `git config trickster.compactAt`: integer 1-100, else ignored. `handoff.checkpoint`: boolean, default true.
- Window: the entry's model id or the settings model containing `[1m]` → 1,000,000; else 200,000; no model on the
  size's entry → no line.
- Autocompact: `autoCompactEnabled` of `<CLAUDE_CONFIG_DIR or home>/.claude.json`; missing file or key → on → no line.
- A broken `.claude.json` (not JSON) counts as autocompact on → no line; a broken settings file is skipped (the next source).
- Context size: `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` of the last main-thread entry
  with usage; the transcript's last 256 KB only.
- Warning lines: "Context <n>k: run /compact now (work is live; a checkpoint is saved first)." and "Context <n>k: save the
  hand-off (`trickster story handoff session …`), then /clear and orchestrate."; <n> is the size over 1000, rounded.
- Checkpoint: at most 4000 characters, the template of Flow 3; `history` keeps human hand-offs only.
- Hand-off lines added to session-end step 5: "Milestones this session: …" and "Next: …".

## Test plan

- Window (#384; every warning test sets its own `CLAUDE_CONFIG_DIR`, autocompact off): a 200k model at 79999 → no
  line, 80000 → the line; a `[1m]` model at 399999 → none, 400000 → the line; no model at 190000 → none.
- Percent: `handoff.warnPercent` 10 → 19999 none, 20000 the line; `trickster.compactAt` 50 → 80000 none, 100000 the
  line; compactAt 0, 101, abc or 40.5 → the config's percent.
- Autocompact: `autoCompactEnabled` true, the key missing or no `.claude.json` → no line; false → the line.
- Size: the last usage sums to 79999 → no line; 80000 → the line once; a second prompt → none; after a checkpoint
  (same session id) → again; a new session id → again. No usage entry, a zero-usage entry, a partial last line, or a
  newer sidechain entry with a larger usage → the main-thread size is used (or no line), exit 0.
- Live: an agent running → the /compact line; a story in `building` with an open step → the /compact line; a story in
  `spec` only, or none → the hand-off + /clear line.
- Checkpoint: a PreCompact payload (auto) → `checkpoint.text` follows the template with the batch goal, each in-progress
  "#id (title)", its branch, its next step and each running agent; `text` and `history` are unchanged. A second
  checkpoint replaces the first. 60 in-progress stories → at most 4000 characters, ending "+<n> more (trickster story
  list)". `handoff.checkpoint: false` → nothing written.
- Resume: orchestrate prints the checkpoint after the hand-off when it is newer; a newer human hand-off → no checkpoint
  printed. SessionStart `source: "compact"` → no first-run or non-owner lines; `startup` → as today.
- Session end: step 5's hand-off has the "Milestones this session:" and "Next:" lines (a test on the skill's text).
- Hooks file: `hooks/hooks.json` has a PreCompact entry running `pinned.js checkpoint`.
- Failure: an unreadable state folder or a broken `session.json` → exit 0, a log line, no output.
- Concurrency: two checkpoint saves at once → `session.json` stays valid JSON with one checkpoint.
- Config: `handoff.warnPercent` 1, 40, 100 accepted; 0, -5, 101, 40.5 or "40" refused naming the key;
  `handoff.warnTokens` is an unknown key; a config without `handoff` → the defaults. Migration `to: 6` (FORMAT 6)
  drops `warnTokens`, keeps `checkpoint`, notices both key names, leaves a config without it alone.
- Real run: one long session through Claude Code with autocompact off and `trickster.compactAt 1`: the warning shows,
  `/compact` saves the checkpoint, and the compacted session shows it.

## Status

Built on branch `feature/a-249-session-checkpoint`; tests first: 1293b63. Hooks `checkpoint` (PreCompact) and the
context warning in `guided-collab` (`scripts/hooks/context-size.js`), the text in `scripts/story/checkpoint.js`,
`saveCheckpoint` in `handoffs.js`, orchestrate and welcome (source `compact`), keys in `scripts/lib/config-handoff.js`,
skills `session-end` step 5 and `orchestrate`. Readings settled with the owner's builder brief: "In flight" lines are
the stages `tests`, `building` and `checks` (as Live); a checkpoint with no hand-off makes a `session.json` holding only
`checkpoint`; a broken `session.json` logs a `hook-failed` fact naming `checkpoint`; "Context 120k" is the size over
1000, rounded; Agents lines read "<role> on #<id>"; a person's hand-off (`saveSession`) drops the checkpoint. Over 4000
characters the "Path left" titles go first, then the last "In flight" lines become "+<n> more (trickster story list)".
Not run yet: the real run of the Test plan.
#384 (Context warning: percent of the window, off with autocompact): built on branch `fix/a-384-context-warning`;
tests first: 4f3cf95. `context-size.js` reads the entry's model, the settings model, `.claude.json` and
`git config trickster.compactAt` (read by `workflow-mode.js`'s `gitConfig`); `handoff.warnPercent` in
`config-handoff.js`; config FORMAT 6 with migration `to: 6`. Not run yet: the real run with autocompact off.
