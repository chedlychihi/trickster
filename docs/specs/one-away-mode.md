<!-- template: spec -->
# Feature spec: one unattended mode (story #440)

> Superseded for the night run by [night-run-stays-normal-not-away.md](night-run-stays-normal-not-away.md) (#934): a night run is
> not Away; it is the `nightRun` switch on the clone's own profile.

> Note (#1003, [usage-cap-profile-knob.md](usage-cap-profile-knob.md)): the night run takes a night cap again (`, cap N%`, ends with the run);
> a clone can set or turn off the weekly stop `modes.usageCap`; the hand-off lines are `paused: night cap N% reached` and `paused: weekly stop N% reached`.

> Superseded in part by [work-profiles.md](work-profiles.md) (#813): the pace is the work profile's knobs, away only changes who answers, and merging while away follows `work.awayMerge`.

Owner 02-12: Normal, Away and Night read as three modes with their own rules, and the rules repeat. Q&A 02-12 (all
recommended): one unattended mode, Away, with one rule list; two ways in. Builds on
[attended-away.md](attended-away.md); where they differ, this spec wins.

## Spec values

1. Modes stay Light, Normal, Turbo, Away. Night is not a mode: it is a way into Away (`night` already reads as Away).
2. One rule list for every unattended run (`skills/orchestrate/modes.md`, "Away"): heavy jobs within `heavySlots`
   (#438 Fix 9a: Away counts as Normal, `heavySlots` default 2; this spec needs #438 merged), one
   `trickster:builder`, proposals as `later` log entries, no single-PR merge, no lane approval, stop on an empty plan
   or a usage limit with a hand-off. No rule names Night apart from Away.
3. **night** (the owner says "night", "until morning", or picks a length): the attended block first (`SKILL.md`:
   merges, `later` entries and looks, the sweep, spec Q&A), then a plan with a length (`modes.awayLengths` or until
   `modes.morning`), then Away is entered as `modes.md` says (`git config`, with `awayUntil`; `setMode` is the library
   call behind it).
   Unchanged from today.
4. **away** (the owner says "away", "brb", "continue until I'm back"): no block and no new plan; Away continues the
   current plan and slots. With no plan in flight the orchestrator asks for one first and starts nothing. A length
   or "until morning" said with "away" makes it a night entry (3). It has no owner-set end: `trickster.mode away` with
   no `trickster.awayUntil` (only an absent key is open-ended; a present but unreadable `awayUntil` ends Away as today,
   and the ceiling applies only without `awayUntil`) reads as Away (today it reads as the default) until
   min(`trickster.awayStarted`, now) + 24 h, then ends as an expired Away does (awayEndedAt recorded).
   `awayStarted` is written by `setMode` (it also overwrites a leftover one); a hand-set away with the key absent gets
   it from `currentMode` on its first read, as night does. A present but unreadable `awayStarted` ends Away (one rule,
   no extension); a future one is clamped by the min(). The stamp write is in try/catch and never throws: on a failed
   write that read returns Away and the next successful read stamps. `currentMode` (non-Away branch) and `setMode`
   (non-Away) unset a leftover `awayStarted`, so a stale key never ends a later hand-set away at once. `setMode` writes
   `awayStarted` (and `awayUntil`) before `trickster.mode`, so a crash between the writes reads as the default.
   After a ceiling end, `awayEndedAt` stays until the owner's next real prompt (no 24 h lapse), and `trickster merge`,
   `trickster approve` and `dashboard --restart` stay refused while it is set, as they are while Away is on.
   `dashboard --ensure` also stays refused with the reason after expiry, until the owner types. While Away is on,
   it starts one if none runs, keeps a running dashboard at any SHA, and prints one address or reason line (#701).
   The ceiling guards a forgotten Away, not an agent with a shell (same limit as `awayUntil`); a clock set forward ends
   it early.
5. Both end the same way, as switch-part-d.md value 5 says (`scripts/lib/away-back.js`): only a whole-message "back",
   "stop away" or "normal mode" ends Away and tells only what changed while away (#692); any other message, a request included, keeps it.
   A missing or non-string `prompt` in the UserPromptSubmit payload keeps Away (`away-back.js` and
   `guided-collab.js` end it only on a string match). An empty plan or a usage limit stops work and saves the
   hand-off; the mode stays until the owner ends it. The rest: every stale "any message / a request ends Away" text
   names the three phrases instead: `hooks/guided-collab.js` `BACK_CONTEXT` and its comment, `modes.md` line 25,
   `orchestrate/SKILL.md` line 35, and the refusal texts (`ship/merge.js`, `lanes/approve-cli.js`,
   `dashboard/launch.js`). Each refusal text names the exact three phrases, the hand exit for an owner in a plain
   terminal (`git config --unset trickster.mode`, the owner's own command) and the ceiling time.
6. Session start (`welcome.js`) prints `Away is on since <time>: say back to end it` while Away is on. `<time>` is
   formatted from the parsed Date (as `Away ended at` is), never the raw config text; an unreadable value prints no
   time.
7. `git config trickster.mode night` set by hand keeps its meaning (Away until the next morning); `modes.default`
   still refuses Away or Night. `setMode(root, "Away")` with no `until` writes no `awayUntil`; the night entry passes
   its `until`.
8. The texts say "Away" for the mode and "night" only for the way in: `modes.md`, `skills/session-end/SKILL.md`,
   `orchestrate/SKILL.md` session start step 2, `config.js` comments, README. `guided-collab.js`'s leaving words ("good
   night") stay.

## Part 2: specs map what they touch (folded from #442, owner 02-12)

The 02-12 rounds came from what specs never mapped: 77 old tests that read forms #438 removed, three security rounds
on #408, three must findings on #441 found only after the Q&A.

9. The spec template (`rules/feature-spec.md` "Template" and `TEMPLATES.spec` in `scripts/audit/doc-templates.js`)
   gets `## Touches`, filled at spec time by grep: the files and functions the
   change edits, with their callers; the existing tests that read each form it changes or removes, by file and test
   name; the lanes those files select; the Build item count (Fix 9c's night size).
10. The spec-reviewer re-runs the greps and returns CHANGES on a missing row (a caller, an old test, a lane).
11. The test-writer's tests-first commit also carries the updates of every old test the Touches section lists (each
    keeps what it checks; a removed feature's test becomes an "is gone" check). The builder never edits an old test
    except one the Touches section missed, and names it in its report as a spec miss.
12. A risky-route story (`riskyPaths`: a hook, a gate, a process start, an allow list) gets a security-reviewer spec
    pass right after the spec review and before the test-writer; its findings settle in the spec. The pass exists at
    `notice.md` line 64; this moves it before the test-writer for every risky route. The build review stays. This
    story (`fact-guard.js` is a hook) is risky-route: the pass applies to it.
13. The builder's done line: every lane its changed files select runs green over that lane's whole file list
    (`node --test`), not only the edited files; a red it did not cause is named with the base's result. `builder.md` is
    at 39 of
    its 40 lines: this text replaces lines, never adds, and replaces its "Never run" check-and-suite line with the
    lane rule.
14. The template's other new sections (owner 02-12):
    - `## Touches` adds an **In flight** row: the open stories and PRs whose branches change the same files (from the
      story list and `gh pr list`). The planner orders them; the spec says which lands first.
    - `## Alternatives and non-goals`: two or three options weighed at the Q&A, the reason one won, and what the
      change deliberately leaves out.
    - `## Rollout`: the pin window (can the pinned copy read the new config or state?), the migration step, and what
      undoes the change.
    - `## Contract`: the CLI flags, config keys, output lines and messages that users, hooks or tests depend on, each
      marked kept, changed or removed. A changed or removed one lists its readers in Touches.
15. Size: a fix spec fills Touches and Contract only; a feature spec fills every section. The spec-reviewer returns
    CHANGES on an empty required section. The sections are required only for specs created from the new template:
    its marker is `<!-- template: spec v2 -->`; the 43 v1 specs are not flagged. `## Touches` replaces the old
    `Touches:` field for v2; `scripts/story/specs.js` `parseSource` reads the section (v2) or the field (v1), so the
    clash check keeps working.

## Touches

Grep 02-12 against origin/main; `fallbackLane` is `unit`, so `scripts/hooks|lanes|audit/**` select `unit`.

**Files and callers**
- `scripts/lib/workflow-mode.js` (lib): `setMode` (values 4, 7; today a missing `until` writes `nextMorning`),
  `currentMode` (24 h ceiling; writes `awayStarted` on first read of a hand-set away), `endAway` (also unsets
  `awayStarted`). `setMode` has no caller outside tests: Away is
  entered by `git config` (`modes.md`), so value 3's entry is skill text. `currentMode`: tool-facts,
  codex/collect + jobs, dashboard/band + launch, hooks/agents-status + guided-collab + welcome, lanes/approve-cli +
  check, ship/merge + ship, story/cli-inbox + orchestrate + sweep-apply. `endAway`: guided-collab `endAway`.
- `scripts/hooks/fact-guard.js` (unit): guards `trickster.mode` and `awayUntil`; it also guards `awayStarted` (the key
  list, with the quoted, split and PowerShell forms the old keys test). A hook: risky route, value 12's security spec
  pass applies to this story. `hooks/hooks.json`: a `Write|Edit` matcher for fact-guard refuses a subagent's
  `file_path` matching `\.git[\\/]config`.
- `scripts/lib/away-back.js` (lib): a missing or non-string prompt keeps Away (value 5); its caller
  `hooks/guided-collab.js` (lines 123-125) follows.
- Refusal texts and gate: `ship/merge.js` (ship), `lanes/approve-cli.js` (unit), `dashboard/launch.js` (dashboard):
  each also refuses while `awayEndedAt` is set, and names the three phrases, the hand exit and the ceiling time (value
  4, 5); also `hooks/guided-collab.js` `BACK_CONTEXT` ("any message ends it"); `hooks/welcome.js` for value 6 (the
  parsed time only); `lib/config.js` comments; `hooks/agents-status.js` clears `awayEndedAt` on the owner's prompt as
  today (no 24 h lapse after a ceiling end: `workflow-mode.js` line 37).
- Texts (docs): `modes.md` (line 25 also says "a request ... ends Away"), `orchestrate/SKILL.md` (no "Leaving"
  heading: session start step 2; line 35 says "a request ... ends Away"), `session-end/SKILL.md`, `README.md` 49, 57.
- Part 2: `audit/doc-templates.js` `TEMPLATES.spec`, `rules/feature-spec.md` "Template" (it has a `Touches:` field that
  `story/specs.js` `parseSource` reads for clashes; v2 reads the section), `agents/spec-reviewer|test-writer|
  builder.md`, `orchestrate/notice.md` line 64 (the security spec pass already exists there).

**Old tests**
- Break: `attended-away.test.js` "`night` reads as Away until modes.morning" (`setMode(.., "night")` expects an
  08:00 end, value 7); `attended-away-rules.test.js` "skills: modes.md describes Away" (regexes on the rule text,
  values 2, 8); `phase4-tests-first.test.js` "baseline + doctor --audit" (real `TEMPLATES.spec`, values 9, 14);
  `phase4b-docs.test.js` "agent rules ... 40 lines each" (builder.md is 39 lines, values 13, 15).
  Value 4 breaks no test.
- Read the changed text, survive if kept: `attended-away-rules.test.js` "orchestrate offers the block" and
  "session-end offers Away"; `story-management-skills.test.js` "modes.md (Away)"; `attended-away.test.js` guards
  (`/Away/`) and "a whole-message back"; `journeys/merge-train.test.js` (`/Away never merges/`: keep the prefix);
  `switch-part-d-away.test.js` hook tests (`/Away ended/`).
- Not broken: every test that sets `trickster.mode away` also sets `awayUntil` (sweep, story-list-safety,
  board-redesign, codex-away-priority, merge-train, attended-away): value 4 changes none. `heavy-slot.test.js` ("Night"
  x9) is #438's (its branch already drops it).
- The v2 marker flags no v1 spec (43 today): the marker check is `doctor --audit`.
- Part 3: `lib/config.js` `modes` schema (line 91) and defaults (line 217) get `usageCap`; `story/inbox.js` `triage`
  (and #438's `findings.inboxDays` expiry, `cli-inbox.js`) get the Inbox sweep; texts `orchestrate/notice.md` and
  `modes.md` (pacing rule; `usage-limit.js` unchanged).

**Lanes**: lib, unit (76 files), ship, dashboard, docs.
**Build items**: 4 for Parts 1-2 (1 `workflow-mode.js` + fact-guard + `hooks.json`: 3, 4, 7; 2 `away-back.js`, the
refusal texts and gates (`merge.js`, `approve-cli.js`, `launch.js`), `BACK_CONTEXT`, welcome line: 5, 6;
3 texts: 1, 2, 8; 4 Part 2: 9-15). Part (a) stays at 3 items, not over 4; item 4 alone is a night: split it out (its
origin was #442).
**In flight**: #438 (`feature/a-438-workflow-simplify`: `builder.md`, `feature-spec.md`, `approve-cli.js`, `config.js`,
`heavy-slot.js`, `merge.js`, `modes.md`, `notice.md`, `SKILL.md`, four of the tests above) lands first; #441
(`feature/a-441-ci-route`: `merge.js`, `config.js`, lanes) after this. No open PRs.

## Part 3: pacing and Inbox expiry (gap review, owner 02-12)

16. Usage pacing: config `modes.usageCap` (percent of the weekly plan limit, default 85, range 50-100). Before
    starting a build, a test-writer or a Codex job in any mode, the orchestrator reads the plan usage (the desktop
    app's usage tool; where none exists, it says so once and goes on). At or over the cap it starts nothing new;
    running agents finish; the hand-off says "paused at <n>% weekly usage". `usage-limit.js` (the hit-limit reset
    wake-up) is unchanged. Mostly skill text (`orchestrate/notice.md`, `modes.md`) plus the config key.
17. Inbox expiry widens #438's findings expiry (`docs/specs/workflow-simplify.md`, `findings.inboxDays` 14): any
    Inbox idea with no edit, log or fact for `inboxDays` days is declined the same way (reason "untouched for <n>
    days"); a snoozed idea's expiry stops. Lands after #438.

## Test plan

- Part 2: the spec template (marker `<!-- template: spec v2 -->`) has `## Touches` with its five rows (In flight
  included), `## Alternatives and
  non-goals`, `## Rollout` and `## Contract`; the spec-reviewer text names the fix/feature section rule; the
  spec-reviewer, test-writer and builder agent
  texts state values 10, 11 and 13; `skills/orchestrate` (or `feature-build`) runs the security spec pass for a risky
  route before the test-writer.
- `trickster.mode away` with no `awayUntil` reads Away at 23 h (fake clock) and ends at 24 h with awayEndedAt;
  `night` with no `awayUntil` still sets the next morning; an expired `awayUntil` still ends Away; a present but
  unreadable `awayUntil` ends Away (no open-ended reading).
- Ceiling edges: a future `awayStarted` ends at now + 24 h at most; a present but unreadable `awayStarted` ends Away; an
  absent key is stamped on the first read; a failing stamp write (locked `.git/config`) does not throw and the read
  returns Away; a stale `awayStarted` plus a hand-set away gives a fresh 24 h (the leftover is unset on a non-Away
  read and on `setMode` non-Away).
- After a ceiling end `awayEndedAt` stays past 24 h until the owner's next prompt; `trickster merge`, `trickster
  approve` and `dashboard --restart` are each refused while it is set (one test each) and allowed after that prompt.
- `setMode(root, "Away")` with no `until` writes `awayStarted` and no `awayUntil`; with `until` it writes it; the write
  order is `awayStarted` (and `awayUntil`) before `trickster.mode`.
- The prompt hook: "back", "stop away", "normal mode" end both kinds; "please fix X" and a question keep both; a
  payload with no `prompt` or a non-string one keeps Away (check no old test pins the opposite).
- fact-guard refuses a subagent's `git config` on `awayStarted` in the quoted, split and PowerShell forms; the
  `Write|Edit` matcher in `hooks.json` refuses a subagent's `file_path` `.git/config` and `.git\config` and allows
  another file; the main conversation is not covered (Known limits).
- The three refusal texts name the three phrases, the hand exit and the ceiling time; the session-start line shows
  while Away is on and not after, prints the formatted time of a parsed `awayStarted`, and prints no time (and none of
  the raw text) for an unreadable one.
- `modes.default` "Away" or "Night" still reads Normal.
- Part 3: `modes.usageCap` defaults 85 and refuses 49 and 101; the orchestrate and modes texts name the cap, the
  "paused at <n>% weekly usage" line and the no-tool case; an Inbox idea untouched for `inboxDays` days is declined
  with "untouched for <n> days", a fresh one and a snoozed one are not.
- One text test: `modes.md` has one Away rule list; no file of value 8 names Night as a mode.

## Build parts

Three child stories, each at most 4 Build items, in this order, all after #438:

- (a) One Away mode: values 1-8.
- (b) Specs map what they touch: values 9-15.
- (c) Pacing and Inbox expiry: values 16-17.

## Known limits

An open-ended Away stops on the 24 h ceiling, not on an empty plan: stopping work on an empty plan or a usage limit is
a skill rule, not code.

- Away's entry and end are enforced only against subagents (fact-guard); the main conversation can set or unset the
  keys by `git config` itself. The owner's words reach the mode through the prompt hook and the skill.
- The ceiling guards a forgotten Away, not an agent with a shell; a locked `.git/config` that never takes a write keeps
  Away until the owner ends it.
- The prompt hook takes any unframed prompt as the owner (`not-the-user.js` frames three prefixes only): a scheduled
  wake-up or an owner's one-word "back" answering a question ends Away. The refusal texts say the exact three phrases.
- Up to 24 h an open-ended Away holds: merge, lane approval, dashboard restart, the setup check (its lines wait)
  and Codex priority. Dashboard ensure starts one if none runs and keeps a running one even at a stale SHA;
  a failure gives one reason line. After expiry, ensure waits for the owner's next message. None blocks the owner's
  rescue: the refusal texts name the hand exit.
- `awayUntil` has no upper bound of its own: a far-future value is an Away without a ceiling. Follow-up on the story
  list (end = min(`awayUntil`, `awayStarted` + 24 h); `awayLengths` max is 5 h, so a night never reaches it).

## Status

Spec agreed 02-12 (owner Q&A, all recommended); spec review round 1 settled; Touches mapped; Part 3 added (owner
02-12); split into three parts; security spec pass (13 findings) settled with its recommended fixes.
Part (a), values 1-8 (story #448): tests first (`test/one-away-mode.test.js`, lib lane) and built: `workflow-mode.js`
(`awayStarted`, the 24 h ceiling, `awayHold`), fact-guard (`awayStarted`; Write|Edit on `.git/config`), `away-back.js`,
the three refusals, `BACK_CONTEXT`, the welcome line and the texts. A future `awayStarted` is rewritten to the read's
time (the clamp holds across reads). `setMode(root, "night")` with no `until` still writes the next morning, so its old
test keeps passing. Review round 1: the agent-start gates (builder, test-writer, codex) hold without the lapse too; fact-guard
resolves a Write|Edit path (`..`, 8.3 names) against the real git-common-dir `config`; Known limit: the Bash text check
still matches words, not resolved paths.
Parts (b) and (c) open.
Part 2 (values 9-15) built (#444, 02-12): template v2, parseSource reads `## Touches`, spec-reviewer, test-writer, builder and orchestrate chain texts, plus the owner's required Reuse row (filled before the Q&A) and the reviewer-fix-against-current-behaviour check. Part 1 (#448) and Part 3 (#449) built.
Part 3 (story #449) built: `modes.usageCap` (default 85, 50-100, an optional key: no format step) and the pacing rule in
`notice.md` "Slots" and `modes.md`; `findings.js` declines any non-finding Inbox idea untouched (`touchedAt`) for
`inboxDays` days, "untouched for <n> days", the format-8 `expiresAt` kept as a floor; finding ideas keep #438's
`expiresAt` and reason; the retro counts both.
#701: dashboard ensure starts a missing dashboard during Away and preserves any running SHA; failures and the
post-expiry refusal give a terminal reason line. The ensure CLI test row covers the run; no live-dashboard run.

> Note (#1072, docs/specs/night-run.md): a night is a kind of Away with a longer timer (knob until, 12:00) and a weekly cap; the start asks "auto merge on?"; the typed autoMerge and nightRun words pass in Away; this spec's older text on night, 08:00 and holding every switch in Away is replaced by that spec.
