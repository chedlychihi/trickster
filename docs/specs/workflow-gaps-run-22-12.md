<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none (no screen change).

Not included: "Next run"; the owner's playbook lines (own PR, #1173).

Decisions: slim package for both channels (owner, 21-12), by folders (owner, 22-12); round cap on a night run (orchestrator, 22-12). Builds after the current plan is merged.

## Use cases
- A new user installs and gets no tests, specs or dashboard sources → Spec value 1
- A project with the full package updates and gets the slim one → Spec value 3
- A new user follows the README → Spec value 4
- A product folder is added later → Spec value 2
- The fetch by folders does not work in a real install → Spec value 5
- An owner with autoMerge on updates → Spec value 7
- Main files a story or edits the plan while agents run → Spec value 8
- Two reviewers record a verdict at one sha together → Spec value 9
- A spec names a file with its line number → Spec value 10
- A spec without a screen edits a `ui.files` file → Spec value 11
- A builder changes a gate list or a config value → Spec value 12
- A builder is started while the round-cap question is open → Spec value 14
- Gaps or an open round cap are left at the end of a night batch → Spec value 16
- A reader of a shipped skill never meets a file it lacks → Spec value 18
- A call typed in a loop or a script while agents run → Not included

## User journeys
First and daily: a slim tree runs `doctor` and a story command; an update keeps it slim; main files a story beside a running agent. → test: slim-package, gaps-run-22-12
Failure and recovery: a package without a needed folder is refused by the update; an open cap question refuses the builder. → test: slim-package, gaps-run-22-12
Another person or machine: a second clone gets the folders from the committed settings; two reviewers approve one sha with the same words. → test: slim-package, gaps-run-22-12
Leaving and off: the one-command install without folders still installs and updates; attended, only the owner answers the cap. → test: slim-package, gaps-run-22-12

## Spec values
1. Stable and dev channels both get the slim package; this repo's checkout stays full (owner). Today 2006 files, 27 MB; slim 547 files, about 3 MB.
2. Claude Code fetches only the package's folders (owner). They are the folders of `PARTS` (`scripts/install/source.js`). A release that adds a folder must still start without it: the update writes the new list only then. Setup and update write them as `sparsePaths` beside the marketplace ref in `.claude/settings.json`. Files in the repository root always come along: `package.json`, `README.md`, `CHANGELOG.md` and five of our own (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, two git files).
3. When the update registers the marketplace again it passes the same folders (`--sparse`). `/trickster:update` also does this once when the registered marketplace has no folder list or another one, so a full install becomes slim. An automatic update never does.
4. A new user types two commands: `claude plugin marketplace add <owner>/trickster#stable --scope project --sparse <folders>`, then `claude plugin install trickster@trickster --scope project` (dev: `#main`). `README.md` and `docs/onboarding.md` show them. The one-command install stays valid: full at first, slim after the next `/trickster:update`.
5. A real install comes first, with its own `CLAUDE_CONFIG_DIR` and a temp project, so nobody's settings change. It passes when a fresh install, an update to a newer version and a full install turned slim each leave a cache copy with every `PARTS` file and no `test/`, `docs/` or `dashboard-src/`. Fallback if it fails: the exact list and the `dev-package` branch, built as values 2 to 5 of this spec at commit fc1e72f7f say; there `band.test.tsx` ships as the one exception and `.mcp.json` stays out.
6. Unchanged: the branches `main` and `stable`, how a merge tags, how a release is made, and the update's `PARTS` check against the tag.
7. The old-key notice prints only when git key `trickster.autoMerge` is true and the switch `autoMerge` is not on.
8. The call text the hook logs is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`) and keeps up to 20 calls (today 4). A loop with a variable, a script and a call over 30 s into its chain stay refused; only the text changes: `your own call was not recognised: type it as one plain command (no loop, script, variable or long chain)`.
9. `trickster verdict <word> --as <role> …`: the role only picks among the logged lines of that word and sha whose agent is that role. No such line: refused, so it grants nothing. Without `--as`: as today. The three reviewer texts pass it.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `a/b.js:12-20`, `a/b.js:12,20` all mean `a/b.js`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, with a test that keeps it equal, and every consumer of the old value is searched before the first commit and named in the hand-off.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: no fix brief before it is answered (trickster next <id>)`. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base), and the reviewers start on the shipped head. `trickster:pr-shipper` does every ship outside Light, the first too (#1152).
16. Unattended (night or Away), the orchestrator does the batch's gap lists and leftovers itself, the same night; only a big screen change or a hard decision waits for the owner. It also answers the round cap: `trickster story answer <id>.<step> <answer> --unattended`, any answer but `drop`. The log and facts name the orchestrator, never the owner. Refused: attended, for a subagent, for `drop`, and while the story's newest security-reviewer verdict is CHANGES. `modes.md`, `notice.md` and `agents/card-reviewer.md` say so.
17. `batch.md` (#1169): at about 70% of the batch merged, the orchestrator drafts the next batch as one proposal (specs, critique, one Q&A); nothing of it builds before Batch done.
18. A shipped text stands without unshipped docs. The seven pointers to this repo's specs go (six skill files, `modes.md` twice). Only `modes.md` misses a fact: its knob line names 5 of about 25 knobs; it adds "`trickster settings` lists them all". Skill `where` and the `trickster init` message name `docs/onboarding.md` by its GitHub URL.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 3 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | Unattended leftovers, the round cap, the next batch | 3 |

One branch, one PR, in this order; 15 build items:
- A1 the real install; its result decides the fallback before the tests (5) · A2 folders in settings and update (2, 3) · A3 install texts, the seven pointers, the two URLs (4, 18)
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
| E | `scripts/story/cli-inbox.js`, `scripts/story/round-cap.js`, `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| Old tests | `test/journeys/auto-merge-switch.test.js`, `test/journeys/update.test.js`, `test/journeys/setup.test.js`, `test/journeys/verdict-command.test.js`, `test/journeys/guardrails-answers.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-claude.js`, `test/dev-pin.test.js`, `test/setup-install-part2.test.js`, `test/install/update-no-pr-update.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/specs.test.js`, `test/loosen-reviewers.test.js` |
| New tests, lanes | `test/journeys/slim-package.test.js`, `test/journeys/gaps-run-22-12.test.js`, `test/unit/gaps-run-22-12.test.js`, `trickster.config.json` |

Merged first, sharing files: #830, #934, #1003, #895, #1065, #1135; compare Touches again then.

## Alternatives and non-goals
- Not chosen: an exact file list with a second branch (it can fail at every merge; now the fallback).

## Next run
Lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.

## Safety (risky route)
- Threat model: sloppy agent or second clone; a package without a folder it needs, our own root files at users, a subagent or an attended session answering the round cap, a night answer over an open security finding, an orchestrator answer logged as the owner's, a wrong role on a verdict.
- A: the update still compares every `PARTS` file with the tag, so a missing folder is refused. `.mcp.json` starts two MCP servers in users' projects, as today.
- B: only the hook's own log names a caller. An unread call is judged as today: refused beside a logged agent line, passed when the window holds none.
- E: `--unattended` works only while a night run or Away is on; `accept` and `split` let a story merge with its open card findings filed, as the owner's do; a risky story still needs the security-reviewer's APPROVED.

## Design probe
Uncovered: a user whose Claude Code cannot fetch by folders: Spec value 5.
General form: one folder list, read by setup, update and the package check.
Wins: 24 MB less per installed version, no new branch or publish step.
Cost: a second install command; five of our root files ship.
Changeability: `PARTS` is the one place.

## Rollout
1. The real install, before the tests.
2. After the merge each project's next `/trickster:update` writes the folders and turns its package slim; its `.claude/settings.json` goes into a PR, and other clones follow from it. No migration.
3. Undo: revert the PR; the next update writes the source without folders. A slim package keeps working, since it holds all of `PARTS`.

## Contract
- New: `sparsePaths` in a project's `.claude/settings.json`, the two install commands, `--as`, `--unattended`, the refusal of value 14. Changed: the plan-edit refusal.
- Gone for users: this repo's tests, docs and dashboard sources in the package.

## Test plan
Red fails today, guard passes. Real CLI and hooks, fake `gh` and `claude`, a local origin.

Journey slim-package (`test/journeys/slim-package.test.js`):
- a tree checked out by the folder list runs `doctor` and `story list` in a temp project, holds every `PARTS` file and no `test/`, `docs/` or `dashboard-src/` (red)
- an `agents/`, `skills/` or `rules/` text naming a `docs/` file outside the package fails it (red); URLs, folders, placeholders and the user's own `docs/rules/`, `docs/parity.md`, `docs/architecture.md` pass (guard)
- setup and update write the folders for both channels (red); the folder list equals the folders of `PARTS` (red)
- a second registration passes `--sparse` (red); a full install or an older list is registered again once, the next update not (red); an automatic update never does it (guard)
- a package without one folder is refused by the update (guard)

Journey gaps-run-22-12 (`test/journeys/gaps-run-22-12.test.js`):
- old key true: switch on prints nothing (red), switch off prints the line (guard)
- beside a running agent: `story idea … 2>&1 | tail -6`, a separator inside quotes, a `\` line end and a fifth call pass (red); a `$i` loop, a script and a call after 30 s get the new text (red); an agent's own call is refused (guard)
- two reviewers type the same APPROVED at one sha with `--as`: each fact has its own role (red); `--as` of a role with no line is refused (red)
- a file declared as `path:102` ships (red), an undeclared one not (guard)
- `Targets: none` starts the reviewer (red); a confirmed target holds it (guard)
- a builder start with an open cap question: refused (red); after its answer: allowed (guard)
- `--unattended` in a night run: `more`, `accept` and `split` pass and name the orchestrator (red); `drop`, a subagent, an attended session and an open security CHANGES are refused (red); without the flag the owner's answer is as today (guard)

Rules (unit): quote-aware cut, unclosed quote, redirects, 20 calls; the line suffix with a Windows drive path left alone.
Texts (values 12, 13, 15 to 17): not pinned. The real install (value 5) is run by hand; its result goes into Status.

## Open questions
None. Answered 22-12:
- Fetch by folders instead of the exact list: yes (owner, in chat) → Spec value 2
- Round cap on a night run: the orchestrator answers, any answer but `drop` (decided by the orchestrator after the owner's "you decide") → Spec value 16
- `band.test.tsx` and `.mcp.json`: fell away; their recommended answers stand in the fallback → Spec value 5

## Critique
Critic: spec-reviewer 1172-spec-reviewer at 7b3853c, 8 findings
- A failed slim push breaks other clones → Spec value 5, fallback only
- A stale list ships silently on stable → Spec value 2 (no list)
- The swap is not fixed → Spec value 9
- The 30 s shape, Safety overstates → Spec value 8
- Release and first build not buildable → Spec value 6 (unchanged now)
- No threat model → Spec value 16, line under Safety
- A built-in may replace part A → Spec value 2
- Cuts → Spec value 1 (done)

## Status
Drafted 21-12, critique and answers written in 22-12; not built. Part A, value 16 and Safety are new since the critique. Next: the real install (A1).
