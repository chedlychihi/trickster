<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none.

Not included: the next run's list (Status); the owner's playbook lines (own PR, #1173).

Decisions: slim package for both channels (owner, 21-12), by folders (owner, 22-12). Value 20 changes part of the owner's #894 answer (orchestrator, 22-12). Builds after the current plan.

## Use cases
- A new user gets no tests, specs or dashboard sources → Spec value 1
- A full package becomes slim → Spec value 3
- A night batch leaves gaps or an open cap → Spec value 16
- A merge changes a file of a waiting spec → Spec value 19
- A finished agent leaves its story free → Spec value 21
- A story is reopened after its PR merged → Spec value 22
- Two agents of one role start together → Spec value 23
- Another story only names a test or folder → Spec value 25
- A reviewer starts on an unpushed head → Spec value 26
- A long file needs a correction → Spec value 27
- A call typed in a loop → Not included

## User journeys
First and daily: a slim tree runs `doctor`; a merge names the waiting spec it touched. → test: gaps-run-22-12
Failure and recovery: a refused `--sparse` gets the full package. → test: slim-package; an unpushed review start names the ship. → test: gaps-run-22-12
Another person or machine: a second clone gets the folders; two agents of one role start at once. → test: gaps-run-22-12
Leaving and off: the one-command install still works. → test: gaps-run-22-12

## Spec values
1. Stable and dev channels both get the slim package (owner): 547 files, about 3 MB, not 2006 and 27 MB. This repo's checkout stays full.
2. Claude Code fetches only the package's folders (owner). They are those of `PARTS` (`scripts/install/source.js`), frozen: new code goes inside. Setup and update write them as `sparsePaths` beside the marketplace ref in `.claude/settings.json`. Root files always come along, five of our own too (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, two git files).
3. Existing installs: the first `/trickster:update` (old code) leaves the full package and writes the folders into the settings. Claude Code fetches a marketplace again when its source there changed, so the next version arrives slim. The existing repair (remove, add, install when the version did not move) passes `--sparse`; a failed `add` runs again without; if that fails, it restores the settings and prints value 4's commands.
4. A new user types two commands: `claude plugin marketplace add <owner>/trickster#stable --scope project --sparse <folders>`, then `claude plugin install trickster@trickster --scope project` (dev: `#main`). `README.md` and `docs/onboarding.md` show them. The one-command install stays: full first, then slim (value 3).
5. A real install comes first, in its own `CLAUDE_CONFIG_DIR` and a temp project. Passed when a fresh install, an update, and a full install by a real old version with two updates each leave a cache copy with every `PARTS` file and no `test/`, `docs/` or `dashboard-src/`. Fallback: the exact list and the `dev-package` branch, values 2 to 5 at commit fc1e72f7f; `band.test.tsx` ships, `.mcp.json` stays out.
6. Unchanged: branches `main` and `stable`, merge tags, releases, the update's `PARTS` check against the tag.
7. The old-key notice prints only with git key `trickster.autoMerge` true and the switch `autoMerge` not on.
8. The logged call text is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`), keeps up to 20 calls (today 4). A loop with a variable, a script, a call over 30 s into its chain stay refused: `your own call was not recognised: type it as one plain command`.
9. `trickster verdict <word> --as <role> …` picks, among the logged lines of that word and sha, one whose agent is that role; none: refused. Without `--as`: as today. The three reviewer texts pass it.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `:12-20`, `:12,20`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, a test keeps it equal; every consumer of the old value is searched first and named in the hand-off.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: answer it first (trickster next <id>)`. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base); reviewers start on the shipped head. `trickster:pr-shipper` ships outside Light (#1152).
16. Unattended means Away, or the `nightRun` switch on and its end time not passed. The orchestrator then does the batch's gap lists and leftovers; only a big screen change or a hard decision waits. `modes.md`, `notice.md` and `agents/card-reviewer.md` say so. It answers a round cap with `trickster story answer <id>.<step> <answer> --unattended`:
   - Allowed: `more`, `accept`, `split`, once per story and night; at a second cap the story waits, the night goes on.
   - Refused: not unattended, a subagent, `drop`, any other step, and an open CHANGES of the security-reviewer or one of its lenses. `accept` and `split` also while any role but the card-reviewer has an open CHANGES (not filed).
   - Recorded: step, decision and fact name `orchestrator`, never the owner. The round count starts again as after an owner's answer.
   - Accepted: a present owner sees the logged answer and can change course until the merge; the step is not reopened.
17. `batch.md` (#1169): at about 70% of the batch merged, the orchestrator drafts the next one as one proposal (specs, critique, one Q&A); it builds only after Batch done.
18. A shipped text stands without unshipped docs. The seven pointers to this repo's specs go (six skill files, `modes.md` twice); the knob line of `modes.md` adds "`trickster settings` lists them all". Skill `where` and the `trickster init` message name `docs/onboarding.md` by its GitHub URL.
19. `trickster story catch-up --merged <sha>` also rechecks agreed specs without tests or build, on hold too: after the base fetch, before the `syncScope` return, the sha resolved in full. One line per spec for which value 20 counts this merge, else none: `#<id>: merge <sha9> changed <files> in its area: compare them (trickster story spec-ready <id> --changes)`, at most 5 files, then `+<n> more`. No agent, no write, same exit code.
20. The stale check takes its paths from `**Files and callers**`, else from `## Touches` without its test rows: a table row or line that starts with `Test`, `Old test` or `New test`, up to the next row or label. A path with a slash that exists on the base matches from the root only, another still by its end. A same-track merge counts by itself only for a spec that names no path. A named file, or another in its folder, counts as today.
21. Every role's end clears its mark on the story. A hand-back's PreToolUse event, once `judge` passes it, restores a missing entry, then keeps the report in place of earlier lines. Its PostToolUse event touches no entry. A later tool use of that agent drops the kept report: a blocked hand-back leaves no verdict or fact. A message brings an agent back, as today.
22. `card save` on a reopened story still on its merged PR's branch saves and notes: `#<id> was reopened after PR #<n> merged and is still on its branch <b>: trickster story set <id> --branch <new branch>`. That branch is `view.prs[<n>].branch`, else the merged fact's `data.branch`; unknown: no note.
23. An agent event takes, among the unclaimed entries of its role, the one of its brief's story. While the brief is not on disk and entries of two stories wait, it changes no entry and records no resume (#796).
24. No reader needs its own filter: in-flight cap, `codex collect`, `trickster agents`, auto-ship, watcher, cleanup. An agent on no story goes too.
25. Start check (`card save`, `card brief`), both sides: a path in a spec's `Old test` row or line, and a bare folder (`a/b/`) in a spec or card, claims a file only once that story's branch changed it. `a/b/**` and a file a card names claim at once. It still counts as declaring Touches. The ship's undeclared check and the plan read as today.
26. With `prGate.ci: github`, a card- or security-reviewer start on a built story (lenses, Codex reviews too) is refused while origin's copy of the branch, as last fetched or pushed, lacks its head: `#<id>: <sha9> of <branch> is not on origin: ship it first (trickster ship --story <id>), then start the <role>`. The review stays beside CI. A spec pass, a resumed agent, no origin, a git error: passes. `notice.md` says so, tiny route too.
27. `lint.maxLines` is a ratchet: a file over the limit on the base branch passes with no more lines than there; growth adds `, <n> on <base>` to today's refusal. A new or renamed file, or one that crosses the limit: as today. All four readers (pre-commit, builder check, both merge gates) compare with the base; unreadable: as today. `docs/parity.md` takes the edit of ee1980dc (usage-limit and story-id rows, 200 of 279), with a period after "172)".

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
| H | Checks that stop only real trouble | 3 |

One branch, one PR, 23 build items in order (values): A1 the real install (5) · A2 (2, 3) · A3 (4, 18) · B1 (7) · B2 (8) · B3 (9) · C1 (10) · C2 (11) · D1 (12) · D2 (13) · D3 (14) · D4 (15) · E1 the command (16) · E2 its texts (16) · E3 (17), change note · F1 (20) · F2 (19) · F3 (21, 24) · F4 (22) · G1 (23) · H1 (25) · H2 (26) · H3 (27)

## Touches
| What | Files |
|---|---|
| A | `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `.claude/settings.json`, `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `skills/update/SKILL.md`, `skills/where/SKILL.md`, `bin/trickster.js`, `skills/orchestrate/job-card.md`, `skills/orchestrate/ux-round.md`, `skills/regroup/SKILL.md`, `skills/setup/reference.md` |
| B | `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js` |
| D, G | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `scripts/story/cli-inbox.js`, `scripts/story/round-cap.js`, `scripts/story/route.js`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| F | `scripts/story/stale-specs.js`, `scripts/story/spec-ready.js`, `scripts/ship/base-sync.js`, `scripts/hooks/agents-status.js`, `scripts/story/links.js`, `scripts/story/cli-cards.js`, `docs/specs/stale-specs.md` |
| H | `scripts/story/overlap.js`, `scripts/story/specs.js`, `scripts/hooks/review-gate.js`, `scripts/checks/cheap-gates.js`, `scripts/checks/staged-lint.js`, `scripts/lanes/end-check.js`, `scripts/ship/merge-gate.js`, `scripts/ship/ci-merge.js`, `docs/parity.md`, `docs/specs/lint-settings.md`, `docs/specs/parallel-builds.md` |
| Old tests | `test/merge/auto-merge-switch.test.js`, `test/install/update.test.js`, `test/install/update-no-pr-update.test.js`, `test/install/setup.test.js`, `test/story/verdict-command.test.js`, `test/story/guardrails-answers.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-claude.js`, `test/install/dev-pin.test.js`, `test/install/setup-install-part2.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/unit/specs.test.js`, `test/unit/loosen-reviewers.test.js`, `test/unit/stale-specs.test.js`, `test/story/facts-kept-rules.test.js`, `test/story/review-classes.test.js`, `test/ship/dropped-verdicts.test.js`, `test/story/story-facts-by-tool.test.js`, `test/ship/review-release-github.test.js`, `test/ship/verdict-head-local.test.js`, `test/unit/git-guard-lint.test.js` |
| New tests | `test/install/slim-package.test.js`, `test/*/gaps-run-22-12*.test.js` |

Merged first, sharing files: #1003, #895 (F4 reads no card text), #1065, #1134, #1180. Later: #825.

## Alternatives and non-goals
- Not chosen: an exact file list with a second branch (the fallback).
- Left out: marks stuck today (a forced fact clears them); `{a,b}`.

## Safety (risky route)
- Threats: sloppy agent, second clone, removed plugin, our root files at users, the cap answered by a subagent, by day, twice, over a security finding or as the owner, a wrong role on a verdict or fact.
- A: `.mcp.json` starts two MCP servers, as today.
- B: an unread call is judged as today. H: only the base's length counts. E: `accept` and `split` merge with card findings filed; a risky story still needs the security-reviewer's APPROVED.
- G: a brief never read ties the agent to no story; main is told its fact lines.

## Design probe
Uncovered: Claude Code without `--sparse`: Spec value 3.
General form: one folder list, one stale rule.
Wins: 24 MB less per version.
Cost: a second install command.
Changeability: a new top folder needs a design.

## Rollout
1. As value 3; the project's `.claude/settings.json` goes into a PR. No migration.
2. Specs with a Touches table are now compared: some ask once.
3. Undo: revert the PR; the next update writes the source without folders.

## Contract
- New: `sparsePaths` in a project's `.claude/settings.json`, `--as`, `--unattended`, the refusals of values 14 and 26, the lines of values 19 and 22. Changed: the install and the plan-edit refusal.

## Test plan
Red fails today, a guard passes. Real CLI and hooks, fake `gh` and `claude`. A to G are committed.

Journey slim-package (`test/install/slim-package.test.js`): values 1 to 4, 18
Journey gaps-run-22-12 (`test/*/gaps-run-22-12*.test.js`): values 7 to 11, 14, 16, 19 to 23

To write (`test/story/gaps-run-22-12-starts.test.js`, `test/merge/gaps-run-22-12-lint.test.js`):
- 24: after a late PostToolUse `trickster agents` says `Nothing runs.`, a start the cap held passes (red)
- 25: another's `Old test` row, `a/b/`: saved (red); its branch changed the file, or `a/b/**`: refused (guard)
- 26: unpushed head: refused (red); pushed, local gate, resumed: passes (guard)
- 27: a long file, shorter or equal: all four pass (red); one line more, new, crossing: refused (guard)

Rules (unit): value 10; unclosed quote, redirects, 20 calls.
Not pinned: the texts of values 12, 13, 15 to 17. By hand: the real install.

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
Owner: recommended answers, unattended 22-12, values e9f8fceb, main 2e4a88fd3

## Status
Values 1 to 18 agreed 22-12, tests written. Parts F and G added 22-12, critic read, tests written (d95624993, c122ea516, d67b5328). Part H added 22-12: its critic, Owner line and tests are open.
Value 26 is a refusal: a hint comes when the agent already runs on a head without CI. A trial of it turned 20 old tests red, in the two `test/ship` files named in Touches: their fixture must push first.
Proof of cause F3 (22-12, this clone's list and facts): 97 of 102 listed agents had handed back. All 91 on a story end with `agent-stopped`, then `agent-resumed` 1.1 to 16.6 s later, so SubagentStop fires and finds the story. The other 6 are on no story and write no facts (same cause, likely). Skipping the hand-back's PostToolUse in a trial turned both late-event tests of value 21 green.
Causes (main 8a8e9647):
- F1: `namedFiles` (`stale-specs.js:13`) reads no Touches table; the same-track rule (line 79) held this spec.
- F3, proven: a hand-back ends the run; its PostToolUse comes after the stop, finds no entry, and `tool` calls `resume`, which marks the agent again.
- G1: `ownEntry` looks only at the role's oldest entry.
Taken out for room, the smallest of part H: ship's check that another story links this branch (`takenBy` in `scripts/ship/ship.js`, #1180) also counts Done stories and the story's own finished parts.
Next run: that check · lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.
Next: the real install (A1).
