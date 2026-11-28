<!-- template: spec -->
# Feature spec: watch and learn, the session's prompts tell where the workflow fails

Feature: at session end and at Batch done, a read-only cheap agent reads what the owner typed during the session, sorts
  each prompt by why it was typed, and turns repeated patterns into Inbox ideas with their evidence. Nothing changes
  without the owner's yes.
Goal: the owner's prompts are the best signal of where trickster fails them: "is it running?" says the dashboard or the
  notices hid the work; a correction says an agent did it wrong; a workflow struggle says a step is unclear. Today
  this is lost when the session ends (story #329, owner 28-11).
Who: the owner and every collaborator running orchestrate. Under story #33 (self-improvement); #279 stays separate.
Flow:
  1. `session-end` (step 4, Cleanup) and `Batch done` (`skills/orchestrate/batch.md`) run
     `trickster story watch [--transcript <path>]`. It finds the session transcript, extracts the windows, prints them
     as JSON (the "pack"), and writes nothing.
  2. The orchestrator hands the pack to the agent `watcher` (model haiku, tool Read only: no Bash, no Write). The agent
     labels each window with one category and one short cause, and returns JSON; it changes nothing.
  3. `trickster story watch --apply <labels.json>` (script, not the agent) counts labels per category, drops findings
     under the threshold, drops duplicates of open Inbox ideas, and files the rest with `story idea`.
  4. The owner meets each idea in the next sweep (`story sweep`, skill `triage`) and says yes or no; a yes becomes a
     normal story (dashboard, rule or workflow change). The finding itself changes nothing.
Who can do what: the agent only labels. The script files ideas, never stories, never rule or code changes. The owner
  alone accepts an idea. Away and Night: the run still happens and files ideas; nothing is asked.
Created / changed: Inbox ideas (`story idea`, evidence in the text); one fact `watch` per run (`{ windows, findings,
  filed }`, counts only, no prompt text). No other file; the pack and labels live in the scratchpad.
Ends / cleanup: the pack and labels files are removed by the command that wrote them, also on error.
Settings: `watch.enabled` (default true), `watch.minFindings` (default 3), `watch.maxIdeas` (default 3),
  `watch.tokenCap` (default 12000), `watch.window` (default 2 turns).
Notifications: one line at wrap-up: "Watch: <n> ideas filed (<categories>)", or "Watch: nothing repeated".
Touches: new `scripts/story/watch.js` (locate, extract, apply; under 260 lines) and a `watch` command in
  `scripts/story/cli.js`; new `agents/watcher.md`; skills `session-end` (step 4), `orchestrate/batch.md` (Batch done);
  `scripts/lib/config.js` (keys); `notTheUser` moved from `scripts/hooks/guided-collab.js` to
  `scripts/lib/not-the-user.js`, required by both; `README.md`; `docs/specs/trickster.md` Status.
Reuse: `notTheUser` (guided-collab.js, fix #325: one test, one home); `story idea` and the Inbox; the story log facts
  (`scripts/story/facts.js`, `facts.jsonl`); `agents/tracker.md` and `explore-cheap.md` (haiku, read-only tools);
  #26 (run log from transcripts) and #269 (skills from repeat work) read the same JSONL: the reader is written once in
  `scripts/lib/transcript.js` and both stories reuse it. No transcript code exists in the repo yet.
Not included: other sessions or other projects; an automatic change of any rule or dashboard; a live (mid-session)
  mode (#26 step 14 covers live logging); the token and time accounting of #26; scoring the owner.
Open questions: none (owner Q&A 28-11, one round; the rest decided below).

## Spec values

Locating the transcript:
- Claude Code writes one JSONL per session at `~/.claude/projects/<folder>/<session-id>.jsonl`, `<folder>` being the
  project path with every character outside `[A-Za-z0-9]` replaced by `-` (as `C--Users-chihi-Desktop-trickster`).
  Order: `--transcript <path>`; else the hook payload's `transcript_path`; else the newest `*.jsonl` in the folder of
  the main checkout's path (`scripts/lib/main-checkout.js`), then of the cwd, whose mtime is within the batch
  (`batch.at`) or the last 12 h. None found: print "Watch: no transcript found" and exit 0.
- The reader streams the file; a line that does not parse is skipped; a missing field is no error.

Extraction (script, deterministic):
- A user message = a line `type: "user"` whose `message.content` is a string or text blocks, not tool results, not
  `isSidechain`. Skipped: `notTheUser(text)` (agent hand-backs: "Another Claude session sent a message:",
  `<agent-message from=`, `<task-notification>`), slash-command wrappers (`<command-name>`, `<local-command`) and
  system reminders. An empty text is skipped.
- Window = the user message, the 2 turns before it (assistant text and the prior user text; tool calls reduced to the
  tool name, tool results dropped), and the story log's facts whose `ts` lies between the first of those turns and
  the message (kind, story, `by`, first 80 characters). Each turn is cut to 600 characters.
- The pack is chronological and holds at most 40 windows: more, and the 40 with the longest prompts are kept, the
  rest counted ("skipped 12").

Categories (the agent picks exactly one per window; unclear = `other`):
  `status-question` ("is it running?": the work was not visible), `correction` (the agent did it wrong or against a
  rule), `new-idea` (a request for something new), `workflow-struggle` (the owner is stuck or repeats a step by
  hand), `dashboard-unclear` (a question about what a page or number means), `approval` (yes, ok, go on), `other`.

Findings and threshold (script):
- A finding = one category, other than `approval`, `new-idea` and `other`, with at least `watch.minFindings` (3)
  windows in the run. Under 3: nothing filed. `new-idea` is the owner's own idea and never a finding.
- At most `watch.maxIdeas` (3) ideas per run, the most windows first; a tie goes to `correction`.
- An idea reads: `Watch <date>: <category> x<n>: <one sentence, what the owner may change> | evidence: "<phrase>",
  "<phrase>" | suggest: dashboard | rule | workflow`. A phrase is at most 8 words of the prompt, at most 3 phrases.
  The agent proposes the one-sentence cause and the suggested kind; the script cuts both.

Token cap and cost:
- Agent model haiku. The pack is cut to `watch.tokenCap` (12000 tokens, about 4 characters per token, so 48000
  characters) before it is sent; an over-long pack drops the oldest windows first and says so. One agent run per call,
  no retry loop. A second call in the same session re-reads only windows after the last `watch` fact's `ts`.

Privacy:
- The transcript is read on this machine only. The script makes no network call; the agent gets only the pack, never
  the file path or the whole transcript. The pack is not committed, not logged and not copied to the story log (the
  `watch` fact keeps counts only). A prompt that matches the secret scan's patterns (`scripts/lib/secret-scan.js`) is
  replaced by `[redacted]` before the pack is built. The ideas stay in the local story list.

Dedupe:
- Before filing, each candidate is compared with every open Inbox idea and every `watch` idea of the last 14 days:
  same category and same suggested kind, or at least half of the content words shared, is a duplicate and files
  nothing; it adds one log line on the old idea ("seen again <date>, x<n>").
- A `watch` idea the owner dismissed (wont-do) blocks the same category and kind for 30 days.

The agent (`agents/watcher.md`):
- model haiku, tool Read only. Its prompt: the pack format, the category list, "one label per window, JSON only, no
  advice, no quote over 8 words". Output `[{ "window": n, "category": "...", "cause": "..." }]`. Output that does not
  parse, or a category not in the list, makes that window `other`.

## Test plan

Journey (`test/watch-and-learn.test.js`): a temp folder whose path has spaces and non-ASCII letters (for example
  `Écoute et apprends 29`) holds a fixture `session.jsonl` with: 4 "is it running?" prompts, 1 correction, 1 approval,
  2 `<task-notification>` lines, 1 "Another Claude session sent a message:" line, 1 tool-result user line, 1
  sidechain line, 1 unparseable line and 1 prompt with a fake token. A facts file has two facts inside the first
  window. Run 1: `story watch --transcript <that path>` prints the pack: 7 windows (4 + 1 + 1 + the token prompt),
  none from skipped lines, 2 prior turns each, the facts in the first window, the token prompt `[redacted]`. Run 2:
  `--apply` with a labels file (4 `status-question`, 1 `correction`, 1 `approval`, 1 `other`) files exactly one idea
  (status-question), quoting at most 3 phrases of 8 words; a second `--apply` files nothing (dedupe) and logs "seen
  again". With only 2 status-questions: nothing filed.
Rules (unit tests): `notTheUser` from its new home (the three starts, a user text); folder name from a path
  (`C:\Users\x y\é` gives only letters and `-`); transcript order (flag, payload, newest in the window, none); the pack
  cap drops the oldest and counts; the 40-window limit; the 600-character cut; threshold, `maxIdeas`, the tie to
  `correction`; the dismissed block; a label outside the list becomes `other`; the `watch` fact holds counts and no
  text; the pack file is removed on error; `watch.enabled` false prints nothing and exits 0.
Reuse check: the `guided-collab` tests still pass with `notTheUser` required from `scripts/lib/not-the-user.js`.
Test files: `test/watch-and-learn.test.js`. A fake transcript only; the real agent is never run in tests; temp
  folder removal retries and never throws.
The real run: on this repo, after a short real session with three "is it running?" style prompts, run session-end
  through Claude Code; check the one-line report, the idea in the Inbox with its evidence, and that nothing else
  changed; run it again to see the dedupe.

## Decided by the spec writer

The owner's answers fix the flow, the sources and the agent. These were settled alone, each the safe choice:
- Categories: the seven above (the owner's examples plus `dashboard-unclear` and `other`); `new-idea` and `approval`
  never make a finding.
- Threshold: 3 windows of one category; at most 3 ideas per run; both are settings.
- Token cap: 12000 tokens of pack, at most 40 windows, 600 characters per turn, oldest dropped first.
- Privacy: only the pack goes to the agent; secrets redacted first; ideas quote at most 3 phrases of 8 words; the
  fact keeps counts only; temp files removed.
- Script/agent split: the script finds, extracts, redacts, caps, counts, dedupes and files; the agent only labels each
  window and writes one cause sentence, with Read as its only tool.
- Dedupe: against open Inbox ideas and `watch` ideas of the last 14 days; a dismissed one blocks 30 days.
- Locating the transcript: flag, hook payload, then newest in the project folder (no repo code did this yet; the reader
  is shared with #26 and #269).
- `notTheUser` moves to one shared file; it is only on branch `fix/a-325-away-handback`, so this story builds after
  that fix merges.
- Away and Night still run it (read-only, files ideas only).

## Status

Spec 28-11, owner Q&A 1 round (answers on story #329). Not built: tests first, after `fix/a-325-away-handback` merges.
