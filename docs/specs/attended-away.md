<!-- template: spec -->
# Feature spec: the attended block, then Away mode

> Superseded for the night run by [night-run-stays-normal-not-away.md](night-run-stays-normal-not-away.md) (#934): a night run is
> not Away; it is the `nightRun` switch on the clone's own profile.

Feature: the orchestrator front-loads everything that needs the user (merges, triage, spec and re-spec Q&A, morning
  steps and looks) into one attended block, then runs unattended in Away mode while the user is away, gaming or asleep.
Goal: the user's time goes only to decisions, and the machine works the rest of the day. On 25-11 the owner said they
  would stop for the day and the orchestrator stayed in Normal mode, which stalls at the first decision; Night mode
  existed but was not offered (issue #65), and the night run then ran three heavy jobs at once.
Who: the owner and every collaborator running orchestrate on their own checkout.
Flow:
  1. Session start → after the doctor and orchestrate lines, the orchestrator says what needs the user and what would
     run without them: "Needs you: 3 merges, 2 specs, 4 triage items, 1 look (about 25 min). Then Away for up to 5 h:
     #a, #b, #c (estimates)." One question: "Do the block now / later / skip".
  2. The user says they are leaving (a whole leaving phrase, see Spec values) → the same offer at once, the block
     first when anything in it is still open. "wrap up" stays session-end's trigger; session-end offers Away as its
     last step.
  3. The attended block runs in this order, one question-tool round each, nothing skipped silently:
     a. merges: every green, reviewed PR in one multi-select;
     b. morning steps and looks: each "morning:" / "later:" step from the last run, and each UI story's Look OK;
     c. triage: open issues and inbox ideas without a story, each to a step or a sub-story;
     d. spec and re-spec Q&A: every story the Away plan needs that is not fully specced, and areas marked "needs
        re-spec", in the rule's rounds.
  4. The Away plan → stories in order with `trickster story estimate` times that fit the length; one question:
     "Away for 1 h / 3 h / 5 h / until morning" with the plan, the recommended length first.
  5. Away runs (the former Night mode, generalised): one heavy job at a time (Codex run, collect, ship check: the
     heavy-job slot of #63), below-normal process priority for agents' own work only (check, ship and merge
     lanes stay at normal priority, #281), a new question becomes a step "later:
     …" (named "morning: …" for "until morning"), a choice the spec covers takes the recommended option as "Decided:
     …", never a merge; it stops at the length, an empty plan or a usage limit, with the list and a session hand-off
     saved.
  6. The user is back: a return, a request or a longer message ends Away (the mode goes back to `modes.default`,
     `awayUntil` is unset) and the block is shown again (step 1); a quick answer or a question keeps it (switch part D,
     value 5: docs/specs/switch-part-d.md).
     Not the user (fix #325, owner 28-11): a prompt whose text starts with `Another Claude session sent a message:`
     or holds an `<agent-message from=` frame (a subagent's hand-back), or starts with `<task-notification>`, keeps
     Away and gets neither the "Away ended" line nor the GUIDED COLLABORATION brief line (`guided-collab`).
     Test (`test/attended-away.test.js`): both prompt kinds in Away keep the mode and `awayUntil` and add no
     context; a typed return or request in Away still ends it.
Who can do what: only the user merges, answers the block and picks the length; Away never merges a single PR (a merge
  train may: spec merge-train), approves a lane, stops a process the user did not start, or changes a ruleset.
Created / changed: `git config trickster.mode` (`away`, with `trickster.awayUntil` = an ISO time); steps on stories;
  the session hand-off.
Ends / cleanup: at `awayUntil`, an empty plan or a usage limit, the mode goes back to the config's `modes.default` and
  `awayUntil` is unset.
Settings: `modes.awayLengths` (default `[1, 3, 5]` hours; "until morning" is always offered after them);
  `modes.morning` (default `"08:00"`, local time the next day); `modes.awayPriority` (`below-normal` default,
  `normal`). The config schema and defaults gain `away` in `modes`, and these three keys.
Notifications: none; the hand-off and the story steps are the report.
Touches: skills `orchestrate` (SKILL.md, `modes.md`, `notice.md`), `session-end`; hooks `welcome` and `guided-collab`
  (the leaving phrases); `scripts/lib/workflow-mode.js` (mode `away`, `night` kept as its alias); `scripts/story/
  orchestrate.js` (the "Needs you" counts and the Away plan line); `scripts/lanes/runner.js` and `scripts/codex/`
  (process priority); `scripts/lib/config.js`; `README.md`; `docs/specs/trickster.md`.
Reuse: `trickster story estimate` and `plan`; the Needs-you list the board and `story list` already build; the
  heavy-job slot and lane lock from #63; the Night rules in `modes.md`; `guided-collab.js:promptContext` for phrases.
Not included: merging while away; a schedule that starts Away by itself; notifications to the phone; per-story
  priorities beyond the list order.
Open questions: none (decisions below). Depends on #63 (the heavy-job slot).

## Spec values

- Mode name `away`; `night` stays accepted as `away` with "until morning". Away is time-boxed, never a
  default: a `modes.default` of `away` or `night` is read as `Normal`, and a config whose `modes.default` is `night` gets
  a migration step to `Normal` (`scripts/lib/migrations.js`, with its test).
- `awayUntil` is checked lazily in `currentMode`: past it (or unparsable), the mode reads as `modes.default` and the
  keys are unset.
- The leaving phrases (case-insensitive, whole phrases only): "I'm afk", "going afk", "going gaming", "going to bed",
  "good night", "call it a day", "done for today", "see you tomorrow", "how long should I wait". Single words (away,
  playing, gn, afk alone) never trigger. A question about Away itself is not a trigger.
- Usage limit: a Claude Code or Codex job that ends with a usage or rate limit error stops Away; the reset time comes
  from `scripts/lib/usage-limit.js`.
- "Needs you" counts: merges = open PRs with green checks and an approved review; looks = UI stories waiting for Look
  OK; morning = open steps starting "morning:" or "later:"; triage = open issues without a story plus Inbox stories;
  specs = stories in the next plan without a spec Status, plus "needs re-spec" areas. Minutes: 2 per merge or look,
  3 per triage item, 10 per spec round (two rounds per story by default).
- The Away plan takes stories in list order while the sum of estimates fits the length; a story whose spec is not done
  is never planned.
- Priority: right after spawn, `os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL)` for agents'
  own work (Windows below-normal class, nice 10 on Unix); its children inherit it. One helper in
  `scripts/lib/priority.js`. Check, ship and merge lanes always run at normal priority: below normal under a CPU cap
  they timed out load-sensitive tests (#281, owner 28-11).

## Test plan

Journey offer (`test/attended-away.test.js`): session start with 2 green reviewed PRs, one inbox idea and one unspecced
  planned story → the welcome names "Needs you: 2 merges, 1 spec, 1 triage item" with minutes and the Away plan; a
  prompt "going gaming" → the offer; "how does away mode work?", "the dialog stays away" and "gn" → no offer.
Journey away (`test/attended-away.test.js`): `away` for 1 h with two specced stories estimated 40 min each → only the
  first is planned; an unspecced story is skipped; at `awayUntil` the mode returns to the default; a question during
  the run becomes "later: …"; `night` reads as away until `modes.morning`; a user message ends Away early.
Guards: Away never merges a single PR (a train may), approves a lane or stops a process the user started (each a test).
Rules (unit tests): the phrase matcher (whole phrases, the negatives); the counts and minutes; the plan fit (empty
  list, one story longer than the length, an exact fit); spawn priority per platform; the config keys and the
  `night` → `away` migration; a bad or past `awayUntil`; two sessions sharing `trickster.mode`; the heavy-job slot
  stubbed until #63's lands.
Test files: `test/attended-away.test.js`
The real run: on this repo, start a session with open PRs and an unspecced story, do the block, pick 1 h, go away;
  come back to the hand-off and the "later:" steps.

## Status

Specced 25-11 with the owner (one Q&A round): all four block parts, offered at session start and when the user says
they are leaving, Night generalised to Away with a length, gentle priority while gaming. Spec reviewed 25-11; its
findings settled with the owner 25-11 (whole phrases only, any message ends Away, `modes.morning` 08:00) and applied.
Tests first: c89892d. Built: the attended block and Away mode (config keys and `night` alias, `awayUntil` read lazily,
the `Night` default repaired to `Normal` (Away is never a default; fix round c356765 and its fix commit), `scripts/lib/priority.js` (no longer called by the lane worker: lanes run at normal priority, #281), "Needs you" and "Then Away" lines in
`trickster story orchestrate` (`scripts/story/needs-you.js`), the three Away guards, the leaving-phrase offer and
"any message ends Away" in `guided-collab`, the skill texts). Not built: the heavy-job slot in code (skill text only), a
Codex spawn priority (no Codex spawn exists in `scripts/codex/`), "needs re-spec" areas in the spec count (no data source
yet). Part of area #22 (Orchestrate & stories); README and `docs/specs/trickster.md` Status name Away.
Fix #325: tests first e9ac41b, built 28-11.

> Note (#1072, docs/specs/night-run.md): a night is a kind of Away with a longer timer (knob until, 12:00) and a weekly cap; the start asks "auto merge on?"; the typed autoMerge and nightRun words pass in Away; this spec's older text on night, 08:00 and holding every switch in Away is replaced by that spec.
