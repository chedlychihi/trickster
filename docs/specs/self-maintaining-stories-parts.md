# Self-maintaining stories: migration and build parts (story #313)

The detail of `docs/specs/self-maintaining-stories.md` that does not fit its size limit. That spec's rules win.

## Migration (`MIGRATIONS` `to: 4`, config FORMAT 4; the list's `version` 2 → 3)

Per entry, first match wins, text and date kept, `by: "migration"`:
- a step matching `migrate-steps.js` `REPORT` → log `report`; matching `IDEA` → `parked` or an Inbox item as the
  sweep proposes; a step that is a question to the owner (`?` at its end and `needs` set) → `question`; any other
  open step → `todo`;
- a step whose `details` begins with its `text` gets the whole `details` back as `text`;
- a step text over 2000 code points (old `details` reach 20000, `text.js:5` `MAX_STEP`) → moved to the log as an
  `imported` entry, whole; the migration prints each open to-do it moved;
- a story with more than 10 open steps → the first 10 stay; the old story becomes a main (owner 28-11) whose
  "Done when" is the old story's own, and holds a new child story with the rest, each moved step resolved `moved`
  with a `moved-in` entry on the child. The promoted main counts against `stories.caps.mains`; with 7/7 used the
  split still happens and `story check` lists the overflow as a Needs-you item;
- log kind `later` → `proposal`; `moved-in` → `moved-in`; `report`, `decision`, `note` keep their name when their
  fields can be filled; everything else (`auto:` lines, old free text) → `imported`;
- facts already in `facts.jsonl` are not rewritten; having no `via`, they are exempt from invariant 6;
- today's cap-queued Inbox items return to To do under their main with a cap fact.

Part 5's `REPAIRS` step (every update from part 5 on; owner 28-11: `openPerMain` stays until then): removes
`stories.caps.openPerMain` from the config and prints "stories.caps.openPerMain removed: caps now count in-flight
stories (stories.caps.inFlightPerMain)"; a second run changes nothing.

Then one sweep proposes outcome mains and the move of every story under them, asked in one owner round.

## Build parts (each one PR, its own tests-first commit)

1. Invariant checker and readable log (built 28-11). `story check` with the 8 invariants and the forced-fact list, read-only;
   session start runs it; `trickster merge` runs it `--new` (against the last check's snapshot). `story log` and
   `story show --full` print every entry, an Inbox item's too. Done when: each invariant reports its broken stories
   with a fix command on a fixture; a clean list prints one line and exits 0; the merge gate refuses only a break
   new since the snapshot; an Inbox item's entries print.
2. Types and migration. Step and log `type` with required fields and writers, the 10-step limit and the migration
   (the `REPAIRS` step above is part 5's). Done when: every write path stores a type; a write missing a field is refused by name;
   the migration types every entry of a real list copy, no text lost, twice without a change.
3. Facts by tools. `via` on every fact; the agent-stop hook writes agent facts from fact lines; `agents/test-writer.md`,
   `agents/builder.md`, `skills/feature-build/SKILL.md` end their reports with fact lines instead of `story fact`;
   a hand fact refused; a subagent's `--force` refused; forced facts listed by check and retro. Done when: a hand
   fact of any kind is refused naming the tool; a test-writer run records `tests-written` through the hook alone.
   Owner rulings 29-11 for part 3: (a) old tests that record a fact by hand switch to `story fact … --force "<reason>"`;
   no test env flag, no store bypass; each rewrite is named in the hand-off. (b) Extension fact kinds (config
   `extensions`) stay allowed by hand; only core kinds are refused. (c) The main conversation writes no agent facts by
   hand: hooks and tools only; `--force "<reason>"` only to repair; a subagent's `--force` is refused
   (`TRICKSTER_AGENT`); every forced fact is listed by `story check` and the retro. (d) The refusal names the tool
   (`merged`: `trickster merge`; `shipped`: `trickster ship`; `approved`, `tests-written`: the agent-stop hook; `built`,
   `hold`: hook or tool); `via` is a top-level field of the fact; a malformed fact line writes one `finding` and no
   fact; a reviewer's verdict line writes `approved` plus a `report` entry with role, verdict and sha.
   Fix round 1, owner 29-11: (e) Light mode forces no fact: the check (`check --light`, which ship runs) records
   `tests-written` (via tool, `failing: 0`, `counted: false`) when it sees the branch's "Tests first:" commit, and `built`
   when it goes green with code after it, in Light mode and only when no agent wrote them. (f) `look-ok` stays allowed by
   hand for the owner and is refused for a subagent (round 6, owner 29-11: the `fact-guard` hook logs every call with its agent and the CLI reads the latest, no command is rewritten, text matching is only a second layer; `TRICKSTER_AGENT` and the `fact-guard` hook, which refuses a subagent's
   `story fact … --force` too, by the hook input's `agent_id`).
4. Whole text. steps.js stores up to 2000 code points whole; readers shorten on display. Done when: 2000 code
   points read back whole, 2001 is refused with its length; invariant 5 is clean on the migrated copy.
5. Merge and caps. The merge path (spec Flow 9); `inFlightPerMain` and `inFlight` count Tests, Build, Review,
   Checks in the five readers (`inbox.js:33`, `mains.js:9`, `mains.js:40`, `management.js:25`, `stories.js:121`) and
   the dashboard's (`inbox.js:17`, `lanes.js:21`); `moves` stored by triage; board-sweep's cap rule and its test
   updated; the `REPAIRS` step removing `stories.caps.openPerMain` with its line and its test (moved from part 2,
   owner 28-11). Done when: a merge leaves invariants 1-3 clean and asks one step-home question; a story over a cap stays
   in To do with a cap fact; a main lists its stories per "Done when" line.
6. One-time board cleanup. The migration's sweep round; `sweep apply` writes the owner's picks. Done when: after the
   round, `story check` is clean on the real list and every open story sits under an `active` main or is loose.
