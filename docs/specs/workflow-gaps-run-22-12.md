<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none.

Not included: "Next run"; the owner's playbook lines (own PR, #1173).

Decisions: slim package for both channels (owner, 21-12), by folders (owner, 22-12). Builds after the current plan is merged.

## Use cases
- A new user gets no tests, specs or dashboard sources → Spec value 1
- A project with the full package updates and gets the slim one → Spec value 3
- A new user follows the README → Spec value 4
- A new top-level product folder → Not included
- The fetch by folders fails in a real install → Spec value 5
- An owner with autoMerge on updates → Spec value 7
- Main edits stories or the plan while agents run → Spec value 8
- Two reviewers record a verdict at one sha together → Spec value 9
- A spec names a file with its line number → Spec value 10
- A spec without a screen edits a `ui.files` file → Spec value 11
- A builder changes a gate list or a config value → Spec value 12
- A builder starts while the round cap is open → Spec value 14
- A night batch leaves gaps or an open round cap → Spec value 16
- A shipped skill names a file the user lacks → Spec value 18
- A call typed in a loop or a script while agents run → Not included

## User journeys
First and daily: a slim tree runs `doctor` and a story command; an update keeps it slim; main files a story beside a running agent. → test: slim-package, gaps-run-22-12
Failure and recovery: a Claude Code that refuses the folders gets the full package; an open cap question refuses the builder. → test: slim-package, gaps-run-22-12
Another person or machine: a second clone gets the folders from the settings; two reviewers approve one sha at once. → test: slim-package, gaps-run-22-12
Leaving and off: the one-command install without folders still installs and updates; outside a night only the owner answers the cap. → test: slim-package, gaps-run-22-12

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

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 3 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | Unattended leftovers, the round cap, the next batch | 3 |

One branch, one PR, in this order; 15 build items:
- A1 the real install (5) · A2 folders in settings and update (2, 3) · A3 install texts, the seven pointers, the two URLs (4, 18)
- B1 the old-key notice (7) · B2 the logged call text and refusal texts (8) · B3 `--as` and the reviewer texts (9)
- C1 the line suffix (10) · C2 `Targets: none` (11)
- D1 builder text (12) · D2 `rules/review-buckets.md`, read by both reviewers (13) · D3 start refusal and `next` line (14) · D4 the order texts (15)
- E1 `--unattended` (16) · E2 the unattended and round-cap texts (16) · E3 the `batch.md` line, change note (17)

## Touches
| What | Files |
|---|---|
| A | `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `.claude/settings.json`, `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `skills/update/SKILL.md`, `skills/where/SKILL.md`, `bin/trickster.js`, `skills/orchestrate/job-card.md`, `skills/orchestrate/ux-round.md`, `skills/regroup/SKILL.md`, `skills/setup/reference.md` |
| B | `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js` |
| D | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `scripts/story/cli-inbox.js`, `scripts/story/round-cap.js`, `scripts/story/route.js`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| Old tests | `test/merge/auto-merge-switch.test.js`, `test/install/update.test.js`, `test/install/setup.test.js`, `test/story/verdict-command.test.js`, `test/story/guardrails-answers.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-claude.js`, `test/install/dev-pin.test.js`, `test/install/setup-install-part2.test.js`, `test/install/update-no-pr-update.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/unit/specs.test.js`, `test/unit/loosen-reviewers.test.js` |
| New tests | `test/install/slim-package.test.js`, `test/install/gaps-run-22-12.test.js`, `test/story/gaps-run-22-12.test.js`, `test/story/gaps-run-22-12-specs.test.js`, `test/story/gaps-run-22-12-unattended.test.js`, `test/unit/gaps-run-22-12.test.js` |

Merged first, sharing files: #830, #934, #1003, #895, #1065, #1135.

## Alternatives and non-goals
- Not chosen: an exact file list with a second branch (now the fallback); registering a healthy marketplace again (a failure removes the plugin and its hooks).

## Next run
Lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.

## Safety (risky route)
- Threat model: sloppy agent or second clone; a removed plugin, our root files at users, the cap answered by a subagent, outside a night, over and over, over a security finding or in the owner's name, a wrong role on a verdict.
- A: the update still compares every `PARTS` file with the tag. `.mcp.json` starts two MCP servers in users' projects, as today.
- B: only the hook's log names a caller. An unread call is judged as today: refused beside a logged agent line, else passed.
- E: `accept` and `split` let a story merge with its card findings filed; a risky one still needs the security-reviewer's APPROVED.

## Design probe
Uncovered: Claude Code without `--sparse`: Spec value 3.
General form: one folder list for setup, update and the package check.
Wins: 24 MB less per installed version.
Cost: a second install command.
Changeability: a new top-level folder needs its own design.

## Rollout
1. The real install, before the tests.
2. After the merge each project's next `/trickster:update` writes the folders; its `.claude/settings.json` goes into a PR, other clones follow, and the version after that is slim. No migration.
3. The folder list is frozen: old code writes its own list back at each update, so no release can bring a new folder to an older install.
4. Undo: revert the PR; the next update writes the source without folders. A slim package keeps working.

## Contract
- New: `sparsePaths` in a project's `.claude/settings.json`, `--as`, `--unattended`, the refusal of value 14. Changed: the install and the plan-edit refusal.

## Test plan
Red fails today, guard passes. Real CLI and hooks, fake `gh` and `claude`.

Journey slim-package (`test/install/slim-package.test.js`):
- a tree checked out by the folders runs `doctor` and `story list` and holds no `test/`, `docs/` or `dashboard-src/` (red)
- an `agents/`, `skills/` or `rules/` text naming an unshipped `docs/` file fails it (red); URLs, folders, placeholders and the user's `docs/rules/`, `docs/parity.md`, `docs/architecture.md` pass (guard)
- setup and update write the folders for both channels (red); the folder list equals the folders of `PARTS` and a fixed literal list (red)
- the repair passes `--sparse` (red); a `claude` that refuses it gets the full package (red); one that fails after the remove restores the settings and prints the commands (red); a healthy full install is never removed (guard)

Journey gaps-run-22-12 (`test/install/gaps-run-22-12.test.js`, `test/story/gaps-run-22-12*.test.js`):
- old key true: switch on prints nothing (red), switch off prints the line (guard)
- beside a running agent: `story idea … 2>&1 | tail -6`, a separator inside quotes, a `\` line end and a fifth call pass (red); a `$i` loop, a script and a call after 30 s get the new text (red); an agent's own call is refused (guard)
- two reviewers type the same APPROVED at one sha with `--as`: each fact has its own role (red); `--as` of a role with no line is refused (red)
- a file declared as `path:102` ships (red), an undeclared one not (guard)
- `Targets: none` starts the reviewer (red); a confirmed target holds it (guard)
- a builder start with an open cap question: refused (red); after its answer: allowed (guard)
- `--unattended` with `nightRun` on or Away: `more`, `accept` and `split` pass, name the orchestrator, and the rounds count from the answer (red)
- refused (red): `nightRun` past its end, a subagent, `drop`, another question step, a second answer that night, an open security or lens CHANGES, `accept` with an open ux-reviewer CHANGES; without the flag the owner's answer is as today (guard)

Rules (unit): unclosed quote, redirects, 20 calls; a Windows drive path is no line suffix.
Not pinned: the texts of values 12, 13, 15 to 17. By hand: the real install; its result goes into Status.

## Open questions
None. Answered 22-12: values 2 and 5 by the owner; value 16 by the orchestrator after the owner's "you decide".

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
- Night condition → Spec value 16; "Away only" declined: a night run is Normal (#934)
- Flag on other questions → Spec value 16
Owner: agreed 22-12, values 7abeb4d7, main 8a8e9647a

## Status
Drafted 21-12, two critic passes and the answers in; not built. Tests first written, without value 8 (B2): those follow after #934.
Next: the real install (A1).
