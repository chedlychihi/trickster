<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none.

Not included: the next run's list (Status).

Decisions: slim package for both channels (owner, 21-12), by folders (owner, 22-12). Value 20 changes part of the owner's #894 answer (orchestrator, 22-12). 

## Use cases
- Slim install, new or full → Spec value 3
- Night gaps, open cap → Spec value 16
- Merge touches a waiting spec → Spec value 19
- An agent finishes → Spec value 21
- A story is reopened → Spec value 22
- Two agents of one role start together → Spec value 23
- Unpushed review start → Spec value 25
- A long file fix → Spec value 26
- A call typed in a loop → Not included

## User journeys
First and daily: a slim tree runs; a merge names a touched spec. → test: gaps-run-22-12
Failure and recovery: a refused `--sparse` gets the full package. → test: slim-package; an unpushed review start names the ship. → test: gaps-run-22-12
Another person or machine: a second clone gets the folders. → test: gaps-run-22-12
Leaving and off: the one-command install still works. → test: gaps-run-22-12

## Spec values
1. Stable and dev channels both get the slim package (owner): 547 files, about 3 MB, not 2006 and 27 MB. This repo's checkout stays full.
2. Claude Code fetches only the package's folders (owner). They are those of `PARTS` (`scripts/install/source.js`), frozen: new code goes inside. Setup and update write them as `sparsePaths` beside the marketplace ref in `.claude/settings.json`. Root files always come along, five of our own too (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, two git files).
3. Existing installs: the first `/trickster:update` (old code) leaves the full package and writes the folders into the settings. Claude Code fetches a marketplace again when its source there changed, so the next version arrives slim. The existing repair (remove, add, install when the version did not move) passes `--sparse`; a failed `add` runs again without. If that, or the `install`, fails, it writes back the settings text read before the `remove` (never git) and prints value 4's commands.
4. A new user types two commands: `claude plugin marketplace add <owner>/trickster#stable --scope project --sparse <folders>`, then `claude plugin install trickster@trickster --scope project` (dev: `#main`). `README.md` and `docs/onboarding.md` show them. The one-command install stays: full first, then slim (value 3).
5. A real install comes first, in a temp project, `USERPROFILE` and `HOME` at a temp home, `CLAUDE_CONFIG_DIR` at its `.claude`. Passed when a fresh install, an update to a newer version, and a full install by a real old version with two updates each leave a cache copy with every `PARTS` file and no `test/`, `docs/` or `dashboard-src/`. Passed 22-12.
6. Unchanged: branches `main` and `stable`, merge tags, releases, the update's `PARTS` check against the tag.
7. The old-key notice prints only with git key `trickster.autoMerge` true and the switch `autoMerge` not on.
8. The logged call text is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`), keeps up to 20 calls (today 4) as a list; quoted text is never a call of its own. A loop with a variable, a script, a call over 30 s into its chain stay refused: `your own call was not recognised: type it as one plain command`.
9. `trickster verdict <word> --as <role> …` picks, among the logged lines of that word and sha, one that holds `--as <role>` and whose agent is that role; none, or the newest unclaimed line with that text is the main conversation's or another role's: refused. Without `--as`: as today. The three reviewer texts pass it.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `:12-20`, `:12,20`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, a test keeps it equal; every consumer of the old value is searched first and named in the hand-off.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: answer it first (trickster next <id>)`. `trickster codex run` too. A resumed or recovered agent is not asked. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base); reviewers start on the shipped head. `trickster:pr-shipper` ships outside Light (#1152).
16. Unattended means Away, or the `nightRun` switch on and its end time not passed; a night starts at the later turn-on of those still on. The orchestrator then does the batch's gap lists and leftovers; only a big screen change or a hard decision waits. `modes.md`, `notice.md` and `agents/card-reviewer.md` say so. It answers a round cap with `trickster story answer <id>.<step> <answer> --unattended`:
   - Allowed: `more`, `accept`, `split`, once per story and night; at a second cap the story waits, the night goes on.
   - Refused: not unattended, a subagent, `drop`, any step that is no round-cap question, and an open CHANGES of the security-reviewer or one of its lenses (since #1289 a night run may answer `more` over it). `accept` and `split` also while any role but the card-reviewer has an open CHANGES (not filed), or when the head is not the question's sha (base merges aside).
   - Recorded: step, decision and fact name `orchestrator`, never the owner. The round count starts again as after an owner's answer.
   - Its approval names the question's sha. `merge --auto` (a train too) and Away take it at that head, or with only the base merged in: the CHANGES it answers ends no carry. A plain `trickster merge <pr>` is refused while unattended; by day the owner's takes it at that head; by day `--auto` refuses it. Inside Claude Code the flag is then required.
   - Accepted: a present owner sees the logged answer and can change course until the merge; the step is not reopened.
17. `batch.md` (#1169): at about 70% of the batch merged, the orchestrator drafts the next one as one proposal (specs, critique, one Q&A); it builds only after Batch done.
18. A shipped text stands without unshipped docs. The seven pointers to this repo's specs go (six skill files, `modes.md` twice); the knob line of `modes.md` adds "`trickster settings` lists them all". Skill `where` and the `trickster init` message name `docs/onboarding.md` by its GitHub URL.
19. `trickster story catch-up --merged <sha>` also rechecks agreed specs without tests or build, on hold too: after the base fetch, before the `syncScope` return, the sha resolved in full. One line per spec for which value 20 counts this merge, else none: `#<id>: merge <sha9> changed <files> in its area: compare them (trickster story spec-ready <id> --changes)`, at most 5 files, then `+<n> more`. No agent, no write, same exit code.
20. The stale check takes its paths from `**Files and callers**`, else from `## Touches` without its test rows: a table row or line that starts with `Test`, `Old test` or `New test`, up to the next row or label. A path with a slash that exists on the base matches from the root only, another still by its end. A same-track merge counts by itself only for a spec that names no path. A named file, or another in its folder, counts as today.
21. Every role's end clears its mark on the story. A hand-back's PreToolUse event, once `judge` passes it, restores a missing entry, then keeps the report in place of earlier lines. Its PostToolUse event touches no entry. A later tool use drops the kept report. The stop uses it only when the last message has no fact or verdict line and the agent's transcript shows no error result for its last hand-back: a blocked one leaves no verdict or fact. A message brings an agent back, as today. Transcript unreadable: the kept report is not used, the main conversation is told its lines.
22. `card save` on a reopened story still on its merged PR's branch saves and notes: `#<id> was reopened after PR #<n> merged and is still on its branch <b>: trickster story set <id> --branch <new branch>`. That branch is `view.prs[<n>].branch`, else the merged fact's `data.branch`; unknown: no note.
23. An agent event takes, among the unclaimed entries of its role, the one of its brief's story and `Lens:` line. While the brief is not on disk and entries of two stories or `Lens:` values (none is one) wait, it changes no entry and records no resume (#796).
24. No reader needs its own filter: in-flight cap, `codex collect`, `trickster agents`, auto-ship, watcher, cleanup. An agent on no story goes too.
25. With `prGate.ci: github` in the base's config, a card- or security-reviewer start on a built story (lenses, Codex reviews too) is refused while `refs/remotes/origin/<branch>` is missing or lacks the branch's head: `#<id>: <sha9> of <branch> is not on origin: ship it first (trickster ship --story <id>), then start the <role>`. It passes for a brief with `Spec pass:`, when `remote.origin.fetch` does not cover the branch, and on any other git failure; a resumed or recovered agent is not asked. `notice.md` says so, tiny route too.
26. `lint.maxLines` is a ratchet: a file over the limit on the base's tip (never the merge-base) passes with no more lines than there. A new or renamed file, one that crosses the limit, or no such ref: refused as today. Pre-commit and the builder check read the fetched `origin/<base>`, both merge gates the PR's base as fetched. Then `docs/parity.md`, only if #1134's deletion of `usage-limit.js` and `story-id.js` is on main:
   - Row "Usage limit": `missing`, Story `core, taken out (no caller, 22-12): small-fixes-1134.md Spec value 6`.
   - Row "Main checkout from any worktree": `done lib/main-checkout.js:1-42, branches.js:1-20, story/stories.js:39 (find)`.
   - Count: `**Core rows done: 200 of 279** (22-12; Dashboard 55 of 107, Workflow 145 of 172).`

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 3 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | Unattended leftovers, the round cap, the next batch | 3 |
| F | Loops that close by themselves | 4 |
| G | Agents of one role that start together | 1 |
| H | Checks that stop only real trouble | 2 |

One branch, one PR, 22 build items in order (values): A1 the real install (5) · A2 (2, 3) · A3 (4, 18) · B1 (7) · B2 (8) · B3 (9) · C1 (10) · C2 (11) · D1 (12) · D2 (13) · D3 (14) · D4 (15) · E1 the command (16) · E2 its texts (16) · E3 (17), change note · F1 (20) · F2 (19) · F3 (21, 24) · F4 (22) · G1 (23) · H1 (25) · H2 (26)

## Touches
| What | Files |
|---|---|
| A | `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `.claude/settings.json`, `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `skills/update/SKILL.md`, `skills/where/SKILL.md`, `bin/trickster.js`, `skills/orchestrate/job-card.md`, `skills/orchestrate/ux-round.md`, `skills/regroup/SKILL.md`, `skills/setup/reference.md`, `scripts/install/source.js` |
| B, D3 | `scripts/codex/jobs.js`, `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md`, `scripts/story/call-split.js`, `scripts/story/cli.js` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js`, `scripts/story/card-shape.js` |
| D, G | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `scripts/story/cli-inbox.js`, `scripts/story/round-cap.js`, `scripts/story/route.js`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md`, `scripts/ship/accept.js`, `scripts/ship/approval-carry.js`, `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/ship/review-refusal.js`, `scripts/hooks/review-settle.js` |
| F | `scripts/story/stale-specs.js`, `scripts/story/spec-ready.js`, `scripts/ship/base-sync.js`, `scripts/hooks/agents-status.js`, `scripts/story/links.js`, `scripts/story/cli-cards.js`, `docs/specs/stale-specs.md` |
| H | `scripts/hooks/review-gate.js`, `scripts/checks/cheap-gates.js`, `scripts/checks/staged-lint.js`, `scripts/lanes/end-check.js`, `scripts/ship/merge-gate.js`, `scripts/ship/ci-merge.js`, `docs/parity.md`, `docs/specs/lint-settings.md` |
| Old tests | `test/merge/auto-merge-switch.test.js`, `test/install/update.test.js`, `test/install/update-no-pr-update.test.js`, `test/install/setup.test.js`, `test/story/verdict-command.test.js`, `test/story/guardrails-answers.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-claude.js`, `test/install/dev-pin.test.js`, `test/install/setup-install-part2.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/unit/specs.test.js`, `test/unit/loosen-reviewers.test.js`, `test/unit/stale-specs.test.js`, `test/story/facts-kept-rules.test.js`, `test/story/review-classes.test.js`, `test/ship/dropped-verdicts.test.js`, `test/story/story-facts-by-tool.test.js`, `test/ship/review-release-github.test.js`, `test/ship/verdict-head-local.test.js`, `test/unit/git-guard-lint.test.js`, `test/unit/docs-neutral.test.js`, `test/ship/risky-approval.test.js` |
| New tests | `test/install/slim-package.test.js`, `test/*/gaps-run-22-12*.test.js` |

F4 reads no card text.

## Alternatives and non-goals
Not chosen: an exact file list. Left out: `{a,b}`, stuck marks.

## Safety (risky route)
- Threats: sloppy agent, second clone, removed plugin, our root files at users, a wrongly answered cap or role.
- A: `.mcp.json` starts two MCP servers, as today.
- B: an unread call is judged as today. E: `accept` and `split` merge with card findings filed; a risky story still needs the security-reviewer's APPROVED.
- G: a brief never read ties the agent to no story; main is told its fact lines.

## Design probe
Uncovered: no `--sparse`: value 3.
General form: one folder list, one stale rule.
Wins: 24 MB less a version.
Cost: a second command.
Changeability: a new folder needs a design.

## Rollout
Value 3; `.claude/settings.json` goes into a PR, no migration. Specs with a Touches table now compare. Undo: revert the PR.

## Contract
- New: `sparsePaths` in a project's `.claude/settings.json`, `--as`, `--unattended`, the refusals of values 14 and 25, the lines of values 19 and 22. Changed: the install and the plan-edit refusal.

## Test plan
Real CLI and hooks, fake `gh` and `claude`.

Journey slim-package (`test/install/slim-package.test.js`): values 1 to 4, 18
Journey gaps-run-22-12 (`test/*/gaps-run-22-12*.test.js`): values 7 to 11, 14, 16, 19 to 26

Rules (unit): value 10; unclosed quote, redirects, 20 calls.
Not pinned: texts of values 12, 13, 15, 17.

## Open questions
None.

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

Critic: spec-reviewer 22-12 at b0e04eb, 5 findings
- Late event writes on another agent; a blocked hand-back stays → Spec value 21
- #796 is its own change → Spec value 23, part G
- Ship half blocks work now → Spec value 22, ship in #1180
- Specs with no path, paths by their end, test rows → Spec value 20
- Place of the recheck, second rule → Spec value 19
Critic: spec-reviewer part H at 9e18ad70, 8 findings
- 1, 5: late claims open the overlap guard; card folders, bullet blocks → Not included, next run
- 2: no tracking ref passed → Spec value 25
- 3: resumed agents, spec pass, whose config → Spec value 25
- 4: which base → Spec value 26
- 6: a blocked hand-back's report at the stop → Spec value 21
- 7: parity rows by a commit reference → Spec value 26
- 8: words lost in values 5 and 16 → Spec value 5, Spec value 16
Critic: spec-reviewer 22-12 at d02f3d83, 7 findings
- 1 to 4: an answer that could never merge, or lock the owner out → Spec value 16
- 5 → Spec value 14; 6 → Spec value 23; 7 → Use cases
Owner: recommended answers, unattended 22-12, values b5a105d2, main a72b5b03e

## Status
Values 1 to 18 agreed 22-12, tests written. Parts F and G added 22-12, critic read, tests written (d95624993, c122ea516, d67b5328). Part H added 22-12: critic read; the new Owner line and the tests are open.
Value 25 is a refusal: a hint comes when the agent already runs on a head without CI. A trial of it turned 20 old tests red, in the two `test/ship` files named in Touches: their fixture must push first.
Value 23 is narrower since the security review of 22-12: an agent the facts already know takes no unclaimed entry, only its own record.
A blocked hand-back in value 21: in this repo's agent transcripts every blocked call has an error result (40 of 40), no delivered one has.
Proof of cause F3 (22-12, this clone's list and facts): 97 of 102 listed agents had handed back. All 91 on a story end with `agent-stopped`, then `agent-resumed` 1.1 to 16.6 s later, so SubagentStop fires and finds the story. The other 6 are on no story and write no facts (same cause, likely). Skipping the hand-back's PostToolUse in a trial turned both late-event tests of value 21 green.
Causes (main 8a8e9647):
- F1: `namedFiles` (`stale-specs.js:13`) reads no Touches table; the same-track rule (line 79) held this spec.
- F3, proven: a hand-back ends the run; its PostToolUse comes after the stop, finds no entry, and `tool` calls `resume`, which marks the agent again.
- G1: `ownEntry` looks only at the role's oldest entry.
Taken out of part H, for the next run:
- The overlap check at `card save` counts test rows that only stay green, and a folder claims all of it. With the critic's fixes: late claim (once the branch changed the file) only for specs, a bare folder in a card claims at once, a built story gets a warning, the `**Old tests**` bullet block counts as `Old test`.
- Ship's check that another story links this branch (`takenBy` in `scripts/ship/ship.js`, #1180) also counts Done stories and the story's own finished parts.
Next run: these two · lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.
A1 real install (22-12, Claude Code 2.1.332, own `CLAUDE_CONFIG_DIR`, temp projects): **folders**, no fallback.
- Fresh install of `#v0.1.4-dev.400` with `--sparse`, then an update to 411: both cache copies slim, every `PARTS` entry there.
- Full install of dev.400: once the stored source holds `sparsePaths`, the next update (405) is slim; remove, add `--sparse`, install too (411).
- Editing only the project's settings changes nothing for `claude plugin marketplace update`: the CLI keeps its stored source.
- Not run: whether a session start copies the changed settings source into the stored one. It needs a login (`claude -p`: `Not logged in · Please run /login`).
- GitHub has no `stable` branch yet: adding the marketplace at `#stable` fails (`Remote branch stable not found`) until a release.
- A moving branch was simulated by changing the stored ref in the scratch config.
- This branch's updater on a real full install (temp home, dev channel, stored ref a tag): `add --sparse` passed, the new cache copy is slim. The `local` record stayed on the old version (`FAIL install record`): the project's settings also declare the marketplace, so `remove --scope local` keeps the record. As before this change.
Built (22-12): A1 to A3, B1 to B3 (values 1 to 5, 7 to 9, 18, with the security pass's words for 3, 8, 9). Then C1 to E3 (values 10 to 17) and the change note. Then F1 to H2 (values 19 to 26).
value 26: rows wait for the first PR after this merge. In `docs/parity.md`:
- Row "Usage limit: when the agents can continue", Trickster today and Story: `| missing | core, taken out (no caller, 22-12): small-fixes-1134.md Spec value 6 |`
- Row "Main checkout from any worktree; story ids; branch names", Trickster today: `done lib/main-checkout.js:1-42, branches.js:1-20, story/stories.js:39 (find)`
- Count: `**Core rows done: 200 of 279** (22-12; Dashboard 55 of 107, Workflow 145 of 172).`
