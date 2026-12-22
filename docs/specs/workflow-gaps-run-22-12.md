<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none.

Not included: "Next run"; the owner's playbook lines (own PR, #1173).

Decisions: slim package for both channels (owner, 21-12), by folders (owner, 22-12). Builds after the current plan is merged.

## Use cases
- A new user gets no tests, specs or dashboard sources → Spec value 1
- A project with the full package gets the slim one → Spec value 3
- Main edits stories while agents run → Spec value 8
- A spec names a file with its line number → Spec value 10
- A builder starts while the round cap is open → Spec value 14
- A night batch leaves gaps or an open cap → Spec value 16
- A merge changes a file of a waiting spec → Spec value 19
- A finished agent leaves its story free → Spec value 21
- A story is reopened after its PR merged → Spec value 22
- A new top-level product folder; a call typed in a loop → Not included

## User journeys
First and daily: a slim tree runs `doctor`; a merge names the waiting spec it touched. → test: gaps-run-22-12
Failure and recovery: a refused `--sparse` gets the full package; a reopened story is told the way out. → test: slim-package
Another person or machine: a second clone gets the folders; two agents of one role start at once. → test: gaps-run-22-12
Leaving and off: the one-command install still works; by day only the owner answers the cap. → test: gaps-run-22-12

## Spec values
1. Stable and dev channels both get the slim package; this repo's checkout stays full (owner). 547 files, about 3 MB, instead of 2006 and 27 MB.
2. Claude Code fetches only the package's folders (owner). They are the folders of `PARTS` (`scripts/install/source.js`), frozen: new code goes inside them. Setup and update write them as `sparsePaths` beside the marketplace ref in `.claude/settings.json`. Root files always come along, five of our own too (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, two git files).
3. Existing installs: the first `/trickster:update` leaves the full package (old code) and writes the folders into the settings. Claude Code fetches a marketplace again when its source in the settings changed, so the next version arrives slim. Its existing repair (remove, add, install when the version did not move) passes `--sparse`; if that `add` fails, it adds without; if that fails too, it restores the settings and prints the commands of value 4.
4. A new user types two commands: `claude plugin marketplace add <owner>/trickster#stable --scope project --sparse <folders>`, then `claude plugin install trickster@trickster --scope project` (dev: `#main`). `README.md` and `docs/onboarding.md` show them. The one-command install stays valid: full at first, slim as in value 3.
5. A real install comes first, in its own `CLAUDE_CONFIG_DIR` and a temp project. Passed when a fresh install, an update to a newer version, and a full install by a real old version followed by two updates each leave a cache copy with every `PARTS` file and no `test/`, `docs/` or `dashboard-src/`. Fallback if it fails: the exact list and the `dev-package` branch, as in values 2 to 5 at commit fc1e72f7f; `band.test.tsx` ships, `.mcp.json` stays out.
6. Unchanged: the branches `main` and `stable`, how a merge tags, how a release is made, and the update's `PARTS` check against the tag.
7. The old-key notice prints only when git key `trickster.autoMerge` is true and the switch `autoMerge` is not on.
8. The call text the hook logs is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`) and keeps up to 20 calls (today 4). A loop with a variable, a script and a call over 30 s into its chain stay refused, with the text `your own call was not recognised: type it as one plain command`.
9. `trickster verdict <word> --as <role> …`: it only picks, among the logged lines of that word and sha, one whose agent is that role; none: refused. Without `--as`: as today. The three reviewer texts pass it.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `a/b.js:12-20`, `a/b.js:12,20` all mean `a/b.js`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, with a test that keeps it equal; every consumer of the old value is searched first and named in the hand-off.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: answer it first (trickster next <id>)`. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base), and the reviewers start on the shipped head. `trickster:pr-shipper` does every ship outside Light (#1152).
16. Unattended means Away, or the `nightRun` switch on and its end time not passed. Then the orchestrator does the batch's gap lists and leftovers itself; only a big screen change or a hard decision waits for the owner. `modes.md`, `notice.md` and `agents/card-reviewer.md` say so. It answers a round cap with `trickster story answer <id>.<step> <answer> --unattended`:
   - Allowed: `more`, `accept`, `split`, once per story and night. At a second cap the story waits and the night goes on with the next one.
   - Refused: not unattended, a subagent, `drop`, any step that is no round-cap question, and an open CHANGES of the security-reviewer or one of its lenses. `accept` and `split` also while any role but the card-reviewer has an open CHANGES (its findings would not be filed).
   - Recorded: step, decision and fact name `orchestrator`, never the owner. The round count starts again as after the owner's answer.
   - Accepted: an owner at the keyboard that night sees the logged answer and can change the story's course until it merges; the answered step is not reopened, as today.
17. `batch.md` (#1169): at about 70% of the batch merged, the orchestrator drafts the next batch as one proposal (specs, critique, one Q&A); nothing of it builds before Batch done.
18. A shipped text stands without unshipped docs. The seven pointers to this repo's specs go (six skill files, `modes.md` twice). Only `modes.md` misses a fact; its knob line adds "`trickster settings` lists them all". Skill `where` and the `trickster init` message name `docs/onboarding.md` by its GitHub URL.
19. `trickster story catch-up --merged <sha>` also rechecks the agreed specs without tests or build, on hold too, with any `merge.syncScope`. One line per spec whose Touches name a file the merge changed, else none: `#<id>: merge <sha9> changed <files> of its spec: compare them (trickster story spec-ready <id> --changes)`, at most 5 files, then `+<n> more`. No agent, no write, same exit code.
20. The stale check compares whole paths: those of `**Files and callers**`, else of `## Touches` without its test rows; one with a slash matches from the repository root only. A same-track merge no longer counts by itself (changes #894 value 2); a named file, or another in its folder, still does.
21. Every role's end clears its mark on the story: the report is kept at the hand-back's PreToolUse event, and its later PostToolUse event never brings the agent back; a message does. While entries of two stories wait for one role and the brief is not on disk, an event takes none; the next tool use takes the brief's (#796).
22. A reopened story on its merged PR's branch is refused at `card save` and `ship`: `#<id> was reopened after PR #<n> merged and is still on its branch <b>: trickster story set <id> --branch <new branch>`. On another branch it ships and takes the new PR. That PR's branch unknown: `card save` passes, `ship` refuses.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 3 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | Unattended leftovers, the round cap, the next batch | 3 |
| F | Loops that close by themselves | 4 |

One branch, one PR, in this order; 19 build items:
- A1 the real install (5) · A2 folders in settings, update (2, 3) · A3 install texts, pointers, URLs (4, 18)
- B1 old-key notice (7) · B2 logged call and refusal texts (8) · B3 `--as`, reviewer texts (9)
- C1 line suffix (10) · C2 `Targets: none` (11)
- D1 builder text (12) · D2 `rules/review-buckets.md` (13) · D3 start refusal, `next` (14) · D4 order texts (15)
- E1 `--unattended` (16) · E2 its texts (16) · E3 `batch.md` line, change note (17)
- F1 whole paths (20) · F2 recheck after a merge (19) · F3 agent marks (21) · F4 the reopened story (22)

Causes of F (main 8a8e9647) and fixes:
- F1: `namedFiles` (`stale-specs.js:13`) reads no Touches table: this spec named 0 files. The same-track rule (line 79) held it, not `agents/*.md`.
- F2: only the start doors run the check. `assess` also returns the merges; `catchUp` prints this one's.
- F3: 1 to 7 s after the recorded stop the hand-back's PostToolUse finds no entry, and `resume` marks the agent again (45 of 91 stops on 22-12). #796: `ownEntry` takes the oldest entry without a brief.
- F4: `ship.js:94` refuses any merged link and `set --branch` keeps the old PR: #1096 was refused on its new branch. One check in `links.js` for both; ship puts the new PR in the view before its fact.

## Touches
| What | Files |
|---|---|
| A | `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `.claude/settings.json`, `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `skills/update/SKILL.md`, `skills/where/SKILL.md`, `bin/trickster.js`, `skills/orchestrate/job-card.md`, `skills/orchestrate/ux-round.md`, `skills/regroup/SKILL.md`, `skills/setup/reference.md` |
| B | `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js` |
| D | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `scripts/story/cli-inbox.js`, `scripts/story/round-cap.js`, `scripts/story/route.js`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| F | `scripts/story/stale-specs.js`, `scripts/story/spec-ready.js`, `scripts/ship/base-sync.js`, `scripts/hooks/agents-status.js`, `scripts/story/links.js`, `scripts/story/cli-cards.js`, `scripts/ship/ship.js`, `docs/specs/stale-specs.md`; two more in D |
| Old tests | `test/merge/auto-merge-switch.test.js`, `test/install/update.test.js`, `test/install/update-no-pr-update.test.js`, `test/install/setup.test.js`, `test/story/verdict-command.test.js`, `test/story/guardrails-answers.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-claude.js`, `test/install/dev-pin.test.js`, `test/install/setup-install-part2.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/unit/specs.test.js`, `test/unit/loosen-reviewers.test.js`, `test/unit/stale-specs.test.js`, `test/story/facts-kept-rules.test.js`, `test/story/review-classes.test.js` (hand-back as PreToolUse) |
| New tests | `test/install/slim-package.test.js`, `test/*/gaps-run-22-12*.test.js` |

Merged first, sharing files: #830, #934, #1003, #895 (F4 reads no card text), #1065, #1135, #1134. Later: #825, #973.

## Alternatives and non-goals
- Not chosen: an exact file list with a second branch (the fallback); registering a healthy marketplace again.
- Left out of F: marks stuck today (a forced fact clears them); `{a,b}` names in Touches.

## Next run
Lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.

## Safety (risky route)
- Threat model: sloppy agent or second clone; a removed plugin, our root files at users, the cap answered by a subagent, by day, twice, over a security finding or as the owner, a wrong role on a verdict.
- A: the update still compares every `PARTS` file with the tag. `.mcp.json` starts two MCP servers, as today.
- B: an unread call is judged as today. E: `accept` and `split` merge with card findings filed; a risky story still needs the security-reviewer's APPROVED.
- F: a brief never read ties the agent to no story; main is told its fact lines. A new branch passes every gate.

## Design probe
Uncovered: Claude Code without `--sparse`: Spec value 3.
General form: one folder list for setup, update and package check.
Wins: 24 MB less per version.
Cost: a second install command.
Changeability: a new top-level folder needs its own design.

## Rollout
1. After the merge a project's next `/trickster:update` writes the folders; its `.claude/settings.json` goes into a PR; the version after is slim. No migration.
2. Specs with a Touches table are now compared: some waiting ones will ask for it once.
3. Undo: revert the PR; the next update writes the source without folders.

## Contract
- New: `sparsePaths` in a project's `.claude/settings.json`, `--as`, `--unattended`, the refusals of values 14 and 22, the line of value 19. Changed: the install and the plan-edit refusal.

## Test plan
Red fails today, guard passes. Real CLI and hooks, fake `gh` and `claude`. A to E are committed (d95624993); value 8 is still to write.

Journey slim-package (`test/install/slim-package.test.js`): values 1 to 4, 18
Journey gaps-run-22-12 (`test/install/gaps-run-22-12.test.js`, `test/story/gaps-run-22-12*.test.js`): values 7, 9 to 11, 14, 16
- value 8, beside a running agent: `story idea … 2>&1 | tail -6`, a separator inside quotes, a `\` line end and a fifth call pass (red); a `$i` loop, a script and a call after 30 s get the new text (red); an agent's own call is refused (guard)

Part F, to write (`test/story/gaps-run-22-12-loops.test.js`, lane story):
- F1: a file in a Touches table holds the start (red); a same-track `web/agents/a.css` beside `agents/*.md` and `x/agents/b.md` beside `agents/b.md` do not (red); the same folder does (guard)
- F2: a merge of a named file: one line, on hold and with `syncScope: "none"` (red); another: none, nothing written (guard)
- F3: hand-back, stop, late PostToolUse: no agent on the story, general-purpose and a reviewer (red); a message brings it back (guard); two of one role in reverse, briefs late: each its own story (red)
- F4: old branch: `card save` and `ship` name the way out (red); a new one ships and takes its PR (red); never reopened: as today (guard)

Rules (unit): value 10; unclosed quote, redirects, 20 calls.
Not pinned: the texts of values 12, 13, 15 to 17. By hand: the real install; its result goes into Status.

## Open questions
Does the owner agree to values 19 to 22, 20 dropping #894's same-track rule?

## Critique
Critic: spec-reviewer 1172-spec-reviewer at 7b3853c, 8 findings
- Failed slim push → Spec value 5, fallback only
- Stale list on stable → Spec value 2
- Swap → Spec value 9
- 30 s shape, Safety → Spec value 8
- Release not buildable → Spec value 6
- No threat model → Spec value 16, under Safety
- Built-in may replace part A → Spec value 2
- Cuts → Spec value 1

Critic: spec-reviewer 1172-gaps-run-2-spec-reviewer at 3802db3, 8 findings
- Unattended answer resets no rounds → Spec value 16
- New folder never starts → Spec value 2, frozen
- Full install never turns slim → Spec value 3, by the settings
- Refused registration removes the plugin → Spec value 3
- `more` without limit → Spec value 16
- `accept` clears too much → Spec value 16
- Night condition → Spec value 16; a night run is Normal (#934)
- Flag on other questions → Spec value 16
Owner: agreed 22-12, values 7abeb4d7, main 8a8e9647a

## Status
Values 1 to 18 agreed 22-12, tests written except value 8 (after #934). Part F added 22-12: critic, yes and tests open.
Next: the real install (A1).
