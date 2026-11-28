<!-- template: spec -->
# Feature spec: watch and learn, the session's prompts tell where the workflow fails

Feature: at session end and at Batch done, a read-only cheap agent reads what the owner typed during the session, sorts
  each prompt by why it was typed, and turns repeated patterns into Inbox ideas with their evidence. Nothing changes
  without the owner's yes. The feature is named `learn` in code (`story watch` already means the PR facts watcher,
  story #259); the story keeps its title.
Goal: the owner's prompts are the best signal of where trickster fails them: "is it running?" says the dashboard or the
  notices hid the work; a correction says an agent did it wrong; a workflow struggle says a step is unclear. Today
  this is lost when the session ends (story #329, owner 28-11).
Who: the owner and every collaborator running orchestrate. Under story #33 (self-improvement); #279 stays separate.
Flow:
  1. `session-end` runs it after the hand-off is saved (after step 5), so a failure or timeout never loses the session
     save; `Batch done` (`skills/orchestrate/batch.md`) runs it before its Improvements line. Both run
     `trickster story learn [--transcript <path>]`: it finds the session transcript, extracts the windows, prints
     them as JSON (the "pack") and writes it to `<state>/tmp/learn-<hash>.json`; it files nothing.
  2. The orchestrator hands the pack, inline in the prompt, to the agent `prompt-reader` (model haiku, no tools),
     started in the background; the skill text tells it to wait 60 s, and past that to stop the agent, print "Learn:
     skipped" and remove the pack. The agent labels each window with one category and one short cause and returns JSON;
     it changes nothing.
  3. `trickster story learn --apply <labels.json>` (script, not the agent) validates the labels, adds the counts to
     the session's counts, drops findings under the threshold, drops duplicates, files the rest with `story idea`, and
     removes the pack and labels files.
  4. The findings join the lists that already exist: `batch.md` "Improvements" (up to 3, with evidence) and
     `session-end` step 4 (problems as Inbox ideas), one cap of 3 shared with the manual Improvements list (learn and
     manual ideas together), shown in the same line.
     No third list.
  5. The owner meets each idea in the next sweep (`story sweep`, skill `triage`) and says yes or no; a yes becomes a
     normal story (dashboard, rule or workflow change). The finding itself changes nothing.
Who can do what: the agent only labels. The script files ideas, never stories, never rule or code changes. The owner
  alone accepts an idea. Away and Night: the run still happens and files ideas; nothing is asked.
Created / changed: Inbox ideas (`story idea`); one fact `learned` per apply (`{ pack, windows, counts, filed, refused
}`,
  counts only, no prompt text; `pack` is the pack's hash), a storyless kind; the session counts are read back from
  these facts. The pack and labels files live in `<state>/tmp/`.
Ends / cleanup: `--apply` removes both temp files, also on error; `learn` alone removes a pack older than 1 day.
Settings: `learn.enabled` (default true), `learn.minFindings` (3), `learn.maxIdeas` (3), `learn.tokenCap` (12000),
  `learn.timeoutSeconds` (60). No migration or REPAIRS step: every key has a default, and a pin that predates the keys
  never sees them.
Notifications: the first run prints once: "Learn reads this session's prompts on this machine; off: learn.enabled
  false" (a `learned` fact with `first: true` marks it shown). The wrap-up line: "Learn: <n> ideas filed
  (<categories>)", "Learn: nothing repeated", or "Learn: skipped" (timeout or error).
Touches: new `scripts/story/learn.js` (locate, extract, apply; under 260 lines) and a `learn` case in
  `scripts/story/cli.js` (the `watch` case stays); new `scripts/lib/transcript.js` (the reader); new
  `scripts/lib/config-learn.js` (the `learn` schema keys, since `config.js` is at 259 lines, limit 260) required by
  `config.js`; `scripts/story/facts.js` (`learned` added to KINDS and STORYLESS, as `hook-failed`); new
  `agents/prompt-reader.md`; `scripts/hooks/guided-collab.js` (records `transcript_path`); skills `session-end`,
  `orchestrate/batch.md`; `notTheUser` moved to `scripts/lib/not-the-user.js`, required by guided-collab and learn;
  `README.md`; `docs/specs/trickster.md` Status.
Reuse: `notTheUser` (fix #325); `story idea` and the Inbox; the facts log (`facts.js`, `facts.jsonl`);
  `scanText` in `scripts/checks/secrets.js`; `agents/tracker.md` and `explore-cheap.md` (haiku agents); #26 (run log
  from transcripts) and #269 (skills from repeat work) read the same JSONL and reuse `scripts/lib/transcript.js`.
  No transcript code exists in the repo yet.
Not included: other sessions or other projects; an automatic change of any rule or dashboard; a live (mid-session)
  mode (#26 step 14 covers live logging); the token and time accounting of #26; scoring the owner; counting
  approvals as a signal (the owner 28-11: an approval never counts).
Open questions: none (owner Q&A 28-11 and the spec review of round 1 are applied below).

## Spec values

Locating the transcript:
- Claude Code writes one JSONL per session at `<root>/projects/<folder>/<session-id>.jsonl`; `<root>` is
  `CLAUDE_CONFIG_DIR` or `~/.claude`; `<folder>` is the project path with every character outside `[A-Za-z0-9]`
  replaced by `-` (as `C--work-my-app` for `C:\work\my app`).
- Order: `--transcript <path>`; else the `transcript_path` the guided-collab hook (UserPromptSubmit, the only hook that
  sees the payload) wrote in the state folder (`transcript-path.json`, one small file: a map keyed by the payload's
  cwd, each entry the latest session id and path, so parallel sessions never overwrite each other; the command reads
  the entry of its own cwd); else the newest `*.jsonl` of the cwd's folder (the current session), then of the main
  checkout's folder
  (`scripts/lib/main-checkout.js`), whose mtime is within the batch (`batch.at`) or the last 12 h. None found: print
  "Learn: no transcript found" and exit 0. Not verified: the folder name for paths over about 200 characters.
- The reader streams the file; a line that does not parse is skipped; a missing field is no error.

Extraction (script, deterministic):
- A turn = one user or assistant message that has text. Tool calls count as the tool name inside the turn before;
  tool results and lines with no text are not turns.
- A user message = a line `type: "user"` whose `message.content` is a string or text blocks, not tool results, not
  `isSidechain`, not `isMeta`, not `isCompactSummary`. Skipped: `notTheUser(text)`, slash-command wrappers
  (`<command-name>`, `<local-command`), system reminders, "[Request interrupted by user]", empty text.
- `notTheUser` keeps its frame test only at the start of the text: "Another Claude session sent a message:" or
  `<task-notification>` at the start, or `<agent-message from=` at the start. The move drops the `includes` test of
  guided-collab, so a user's pasted `<agent-message from=` in mid-text is a real prompt (the #328 bug). The move's own
  test is the #325 test, kept and extended.
- Window = the user message, the 2 turns before it, and the story log's facts whose `ts` lies between the first of
  those turns and the message (kind, story, `by`, first 80 characters). Each turn is cut to 600 characters.
- Redaction: `scanText` of `scripts/checks/secrets.js` runs over every turn and fact text in the pack (not only the
  prompt); a turn with a hit becomes `[redacted]`. The scan knows assignment and known-token shapes only: a bare
  pasted password passes. The text of an idea is scanned again before filing.
- The pack is chronological and holds at most 40 windows: more, and the 40 with the longest prompts are kept, the
  rest counted ("skipped 12").

Categories (the agent picks exactly one per window; unclear = `other`):
  `status-question` ("is it running?": the work was not visible), `correction` (the agent did it wrong or against a
  rule), `new-idea` (a request for something new), `workflow-struggle` (the owner is stuck or repeats a step by
  hand), `dashboard-unclear` (a question about what a page or number means), `approval` (yes, ok, go on), `other`.

Findings and threshold (script):
- A finding = one category, other than `approval`, `new-idea` and `other`, with at least `learn.minFindings` (3)
  windows over the session. Counts add over the session: each `learned` fact keeps its per-category counts, and
  `--apply` adds the earlier facts of the same session (since `batch.at`, else 12 h), so 2 + 2 reaches 4. A
  category is filed once per session, then marked; a later run files it again only when its total rose by 3.
- At most `learn.maxIdeas` (3) ideas per run, the most windows first; a tie goes to `correction`. A label count per
  category is capped at the number of windows (an injected "label everything correction" gains nothing).
- Idea: the title (line 1, at most 120 characters, the `story idea` limit) is `Learn <date>: <category> x<n>:
  <cause>`; the details are: line `evidence: "<phrase>", "<phrase>"` (at most 3 phrases of 8 words) and line
  `suggest: dashboard|rule|workflow`. The agent's `cause` and `suggest` are untrusted text: the script cuts the cause
  to fit, drops control characters, and takes `suggest` only from the three words (else `workflow`). Pages escape it
  (CLAUDE.md).
- When `story idea` refuses (the open-per-main cap, `inbox.js`, 20 now), the command reports "n not filed (cap)" in
  the wrap-up line and in the fact's `refused`; it never fails the session end.

Token cap and cost:
- Agent model haiku. The pack is cut to `learn.tokenCap` (12000 tokens, about 4 characters per token, so 48000
  characters) before it is sent; an over-long pack drops the oldest windows first and says so. One agent run per call,
  no retry loop; the orchestrator stops it after `learn.timeoutSeconds` (60, read by the skill text) and the line says
  "Learn: skipped". A later call in the session reads only the windows after the last `learned` fact's `ts`.
- Two runs at once: the pack file name holds its hash (`learn-<hash>.json`, also the fact's `pack`); `--apply` writes
  the `learned` fact first under the facts file's lock, and a second apply of the same pack finds the fact and
  files nothing. A transcript deleted between pack and apply does not matter: apply works from the
  labels and the facts only.

Privacy:
- The transcript is read on this machine. The script makes no network call. The pack goes, through the agent, to the
  same model provider as the session; say so plainly in the first-run line and the README. The agent gets only the
  pack inline, never the file path or the whole transcript, and has no tools. The pack is not committed, not logged
  and not copied to the story log (the fact keeps counts only). Redaction and the 8-word quotes are above.

Dedupe:
- A `learn` idea is found by its title prefix `Learn `. Before filing, each candidate is compared with every open
  Inbox idea and every `learn` idea of the last 14 days (same category and same suggested kind, or at least half of the
  content words shared): a duplicate files nothing and adds one log line on the old idea ("seen again <date>, x<n>").
- A `learn` idea resolved `wont-do` or declined blocks the same category and kind for 30 days.

The agent (`agents/prompt-reader.md`):
- model haiku, no `tools` (frontmatter: none; the builder checks that Claude Code accepts it, else Read with "only
  the pack"). Its prompt: the pack format, the category list, "one label per window, JSON only, no advice, no quote
  over 8 words". Output `[{ "window": n, "category": "...", "cause": "..." }]`. Output that does not parse, or a
  category not in the list, makes that window `other`.

## Test plan

Journey (`test/watch-and-learn.test.js`): a temp folder whose path has spaces and non-ASCII letters (for example
  `Écoute et apprends 29`) holds a fixture `session.jsonl` with: 4 "is it running?" prompts, 1 correction, 1 approval,
  2 `<task-notification>` lines, 1 "Another Claude session sent a message:" line, 1 tool-result user line, 1
  sidechain line, 1 `isMeta` line, 1 compact-summary line, 1 unparseable line, 1 prompt with a fake token, and 1 prompt
  with a pasted `<agent-message from=` in mid-text (kept). A facts file has two facts inside the first window. Run 1:
  `story learn --transcript <that path>` prints the pack: 8 windows, none from skipped lines, 2 prior turns each, the
  facts in the first window, the token turn `[redacted]`. Run 2: `--apply` with a labels file (4 `status-question`, 1
  `correction`, 1 `approval`, 2 `other`) files exactly one idea (status-question; title at most 120 characters,
  evidence in the details), removes both temp files, and writes one `learned` fact; a second `--apply` of the same
  pack files nothing (dedupe, "seen again"). Two status-questions in run A and two in run B of one session file one
  idea. Two status-questions alone: nothing filed.
Rules (unit tests): `notTheUser` from its new home (the frames at the start, a pasted frame mid-text is the user);
  folder name from a path (`C:\work\x y\é` gives only letters and `-`); transcript order (flag, recorded path, cwd
  folder, main checkout, none) and `CLAUDE_CONFIG_DIR`; guided-collab writes `transcript-path.json`; pack cap drops
  the oldest and counts; the 40-window limit; the 600-character cut; `scanText` redaction on an assistant turn and on
  a fact; threshold, `maxIdeas`, the tie to `correction`; the dismissed block; a label outside the list becomes
  `other`; an injected all-`correction` label set is capped; `suggest` outside the three words becomes `workflow`;
  `learned` accepted by `problemOf` and storyless; the fact holds counts and no text; the cap refusal prints "not
  filed (cap)" and exits 0; the temp files are removed on error; a pack deleted before apply still applies; two
  applies at once file one idea; the first-run line shows once; `learn.enabled` false prints nothing and exits 0;
  `config-learn.js` keys read with defaults and `config.js` stays under 260 lines.
Reuse check: the `guided-collab` tests still pass with `notTheUser` required from `scripts/lib/not-the-user.js`.
Test files: `test/watch-and-learn.test.js`. A fake transcript only; the real agent is never run in tests; temp
  folder removal retries and never throws.
The real run: on this repo, after a short real session with three "is it running?" style prompts, run session-end
  through Claude Code; check the one-line report, the idea in the Inbox with its evidence, and that nothing else
  changed; run it again to see the dedupe.

## Decided by the spec writer

The owner's answers fix the flow, the sources and the agent; the owner 28-11 also set: on by default with a first-run
notice, run after the hand-off with a 60 s cap, findings join the existing Improvements and step 4 lists (cap 3),
approvals never count. The rest was settled alone, each the safe choice:
- Name: `learn` in code (command, file, fact, settings, agent `prompt-reader`) because `story watch` exists.
- Categories: the seven above (the owner's examples plus `dashboard-unclear` and `other`); `new-idea` and `approval`
  never make a finding.
- Threshold: 3 windows of one category over the session; at most 3 ideas per run; both are settings.
- Token cap: 12000 tokens of pack, at most 40 windows, 600 characters per turn, oldest dropped first.
- Privacy: only the pack goes to the agent, inline; `scanText` over every turn, fact and idea; ideas quote at most 3
  phrases of 8 words; the fact keeps counts only; the bare-password limit is stated.
- Script/agent split: the script finds, extracts, redacts, caps, counts, dedupes, validates and files; the agent only
  labels each window and writes one cause sentence, with no tools.
- Dedupe: against open Inbox ideas and `learn` ideas of the last 14 days; a dismissed one blocks 30 days.
- Locating the transcript: flag, the path guided-collab records, cwd folder, then main checkout (no repo code did this
  yet; the reader is shared with #26 and #269).
- `notTheUser` moves to one shared file with the start-only frame test; it is only on branch `fix/a-325-away-handback`,
  so this story builds after that fix merges.
- Away and Night still run it (read-only, files ideas only). An approval-count idea was left out (owner question 4).

## Status

Spec 28-11, owner Q&A 1 round (answers on story #329); spec review round 1 applied. Built on branch
`feature/a-329-watch-and-learn` (after `fix/a-325-away-handback` merged): `scripts/lib/transcript.js`,
`scripts/lib/not-the-user.js`, `scripts/lib/config-learn.js`, `scripts/story/learn.js` (the pack) and
`scripts/story/learn-apply.js` (`--apply`, split for the 260-line limit), agent `prompt-reader`, skills `session-end`
step 6 and `orchestrate/batch.md`. The agent lists `tools: Read`: Claude Code gives an agent without `tools` every
tool, so "no tools" is the prompt's rule ("never use a tool"). A `learned` fact's `filed` is a list of `{ category,
total }` (a "seen again" one with `again: true`), the session's marks. Not run yet: the real run of the Test plan.
