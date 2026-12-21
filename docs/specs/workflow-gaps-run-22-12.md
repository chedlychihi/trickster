<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, a notice or refusal says what is true, and a story takes fewer fix rounds.

Targets: none (no screen change).

Not included: the items under "Next run".

Owner decisions: 21-12 the five slim package answers (values 1-5, not open again); 21-12 the two playbook rules (values 16-17). #1172 builds only after the current plan is merged.

## Use cases
- A new user installs and gets no tests, specs or dashboard sources → Spec value 1
- This repo's own user-side files never reach a user → Spec value 2
- A dev merge moves the slim branch → Spec value 4
- A builder adds a product file and forgets the list → Spec value 3
- An owner with autoMerge on updates → Spec value 7
- Main files a story or edits the plan while agents run → Spec value 8
- Two reviewers record a verdict at one sha in the same half minute → Spec value 9
- A spec names a file with its line number → Spec value 10
- A spec with no screen edits a file in `ui.files` → Spec value 11
- A builder changes a gate list or a config value → Spec value 12
- A builder is started while the round-cap question is open → Spec value 14
- Gaps are left at the end of a night batch → Spec value 16
- A call typed in a loop or a script while agents run → Not included

## User journeys
First and daily: a slim tree runs `doctor` and a story command; a merge moves the slim branch; main files a story beside a running agent. → test: slim-package, gaps-run-22-12
Failure and recovery: the slim push fails and the merge stands; an unlisted file is red with its fix; an open cap question refuses the builder. → test: slim-package, gaps-run-22-12
Another person or machine: two merges push the slim branch at once; two reviewers at one sha each keep their own role. → test: slim-package, gaps-run-22-12
Leaving and off: a plugin project without the list file pushes no slim branch; a clone still on `main` keeps updating. → test: slim-package

## Spec values
1. Stable and dev channels both get the slim package; this repo's checkout stays full (owner). Today: 2006 files, 27 MB; slim: about 545 files, 3 MB.
2. The package is a list of exact files, never folders and never excludes (owner): `.claude-plugin/package-files.json`, a sorted JSON array. It holds every tracked file of `PARTS` (`scripts/install/source.js`) plus `README.md`, `CHANGELOG.md`, `docs/onboarding.md`. Never in it: `test/`, `dashboard-src/`, `docs/rules/` and any other doc, `CLAUDE.md`, `trickster.config.json`, `.claude/`, `.trickster/`, `.trickster-baselines/`, `.github/`, `.mcp.json`, session reports.
3. The list check is red, with the fix command, for a tracked `PARTS` file that is not listed, a listed file that is not tracked, a link, and a user-side path. It runs in `check --mechanical`. `node scripts/ship/slim-package.js list --write` adds the missing lines.
4. After the merge's tag and before this clone's update, the merge pushes one commit to `dev-package`: the listed files of the merge commit, parents `[old dev-package, merge commit]`, message `Version <v>` (owner). Fast-forward only; a refused push is built again once from the new tip. A failure keeps merge and tag, prints `slim package not pushed: <why>; run node scripts/ship/slim-package.js dev`, and skips this clone's update.
5. A release is the same build on `stable`: `node scripts/ship/slim-package.js stable <version>` builds the commit and tag locally and prints the `git push --atomic` line; pushing stays the owner's yes. The tag points at the slim commit. No release script exists today (`docs/specs/simple-install.md`, "not built"): this is it.
6. Dev settings and the reinstall fallback follow `dev-package` instead of `main`. `main` stays a valid install source. The update's `PARTS` check against the tag is unchanged (owner).
7. The old-key notice prints only when git key `trickster.autoMerge` is true and the switch `autoMerge` is not on. With the switch on: nothing.
8. The call text the hook logs is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`) and keeps up to 20 calls (today 4). A call still unmatched is refused as today; the text adds `your own call was not recognised: type it as one plain command (no loop, script or variable)`.
9. `trickster verdict` takes the logged call with its own full text first; only when none matches, the newest with its word and sha as today.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `a/b.js:12-20`, `a/b.js:12,20` all mean `a/b.js`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, with a test that keeps it equal, and every consumer of the old value is searched (`git grep`) before the first commit; the hand-off names them.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: no fix brief before it is answered (trickster next <id>)`. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base), and the reviewers start on the shipped head. `trickster:pr-shipper` does every ship outside Light, the first too (#1152).
16. Playbook line, replacing "Unattended (Away): leftovers with a recommended fix…": "Unattended (night or Away): gap lists and leftovers in the batch are done by the orchestrator, not left for the morning; only a big screen change or a hard decision waits (owner 21-12)."
17. Playbook line, replacing "A story with commits on its branch or an open PR is finished before anything new starts.": "Finish the current plan before building the next; meanwhile the next gets only spec, critique and Q&A. Stories on core workflow files (`modes.md`, `notice.md`, card code, hooks, config format) build one at a time, each merged first; others may run alongside (owner 21-12)."
18. Product side of 17 (#1169): at about 70% of the batch merged, the orchestrator drafts the next batch as one proposal (specs, critique, one Q&A); nothing of it builds before Batch done.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 4 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | The owner's two playbook rules and the next batch | 2 |

One branch, one PR, in this order; 15 items. Build items:
- A1 the list file, its check and the `package` row of the mechanical table (2, 3) · A2 `slim-package.js`: `list`, `dev`, `stable` (4, 5) · A3 the merge pushes after its tag (4) · A4 channel refs, this repo's settings, `README.md` (its links to unshipped docs become full URLs), the release text of `CLAUDE.md` (5, 6)
- B1 the old-key notice (7) · B2 the logged call text and the refusal texts, first a failing reproduction (8) · B3 the verdict's own line (9)
- C1 the line suffix (10) · C2 `Targets: none` (11)
- D1 builder text (12) · D2 `rules/review-buckets.md`, the one home both reviewers read (13) · D3 start refusal and `next` line (14) · D4 the order texts (15)
- E1 two team playbook lines (16, 17) · E2 `batch.md` line, change note (18)

Rank, saved per effort: D3, B2, C1, D1, D2, D4, B1, C2, B3, E, A (the largest, owner's decision).

## Causes found in the code
| Gap | Cause |
|---|---|
| Plan edits refused all night | A plain `story batch add` passes beside a running agent. Reproduced refusals: an idea with `2>&1`, or with `;`, `&`, a pipe or a line end in its text; a `\` line end; a fifth call in one chain; `$i` in a loop; a script; a call over 30 s into its chain. #1142 fixed only texts cut at 300 characters or `;`, not for `idea`. The night's exact command is not known: B2 starts with it. |
| Security verdict labelled card-reviewer | `verdictCaller` takes the newest line with the same word and sha, so two reviewers swap (reproduced) |
| "Undeclared change" on a declared file | `pathWords` keeps `:102`, so the path covers nothing (reproduced). A bare file name is read and covers. |
| False autoMerge notice | `oldAutoMerge` reads the git key only |
| Fix briefs after the round cap | no start gate reads the open question |

## Touches
| What | Files |
|---|---|
| A, new | `.claude-plugin/package-files.json`, `scripts/ship/slim-package.js` |
| A | `scripts/checks/mechanical.js`, `scripts/ship/dev-release.js`, `scripts/ship/merge.js`, `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `.claude/settings.json`, `README.md`, `CLAUDE.md`, `docs/onboarding.md`, `docs/specs/simple-install.md` |
| B | `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js` |
| D | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `docs/rules/team-playbook.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| Callers the change stays out of | `callerAgent`: story, work, profile and lanes CLIs, `scripts/lib/switches.js`; `pathsIn`: `scripts/story/specs.js`, `scripts/story/overlap.js` |
| Old tests | `test/journeys/auto-merge-switch.test.js`, `test/journeys/update.test.js`, `test/helpers/dev-pin.js`, `test/dev-pin-merge.test.js`, `test/setup-install-part3.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/specs.test.js`, `test/loosen-reviewers.test.js` |
| New tests, lanes | `test/journeys/slim-package.test.js`, `test/journeys/gaps-run-22-12.test.js`, `test/unit/gaps-run-22-12.test.js`, `trickster.config.json` |

In flight, all merged before this builds, shared files:
- #830 verdict line: builder, pr-shipper, team playbook
- #934 night run: notice, batch, README · #1003 usage cap: notice, README, config
- #895 job cards: cards.js, builder · #1065 dashboard port (PR 591): README, config
- #1135 test move (PR 575): agents-status-recover, install/update.js, config, every old test path

## Alternatives and non-goals
- Not chosen: folders or excludes for the list (owner); an "I am main" flag for callers (an agent can copy it); a lint against line numbers.

## Next run
| Gap | Why not now |
|---|---|
| A builder waiting on its own background job loses its built fact | needs a reproduction |
| `triage accept --main <own id>` makes a story its own parent | seen once |
| A docs-only spec change keeps verdicts | approval gate: own security pass |
| Batch report file at Batch done | after #934 changes the night report rule |
| #1157 (gap command, one self-driving command), #1151, #1163 | each needs its own Q&A |
| #1162 size message, #1167 duplicate lines, #1147 Codex guard | small; writer not found yet; own security design |

## Safety (risky route)
- A: a merge pushes a second branch: only `dev-package`, never forced, only listed files; the pinned copy is still checked against the tag. The owner may add a GitHub rule on both branches (no force-push, no delete).
- B: only the hook's own log names a caller; a quote that never closes is cut as today, so an unread call stays refused.
- C1 makes the protected-file check of a card stricter. D3 only adds a refusal.

## Design probe
Uncovered: a project that builds its own plugin with trickster: Spec value 4 (it opts in by having the list file).
General form: one list file, one builder, two channels.
Wins: 24 MB and 1460 files less per installed version.
Cost: one list line per new product file; one more push per merge.
Changeability: one data file.

## Rollout
1. Before the merge: `node scripts/ship/slim-package.js dev` makes `dev-package` from the newest tag. The merge itself runs the old pinned code: run the command once more after it; from then on it runs by itself.
2. A dev project's ref moves at its owner's next `/trickster:update` (commit `.claude/settings.json`); until then it follows `main`. No format change, no migration.
3. A PR older than the list that adds a product file goes red on the list check after merging main; the fix command adds the line.
4. Undo: revert the PR; `main` still works as a source.

## Contract
- New: `dev-package`, the list file, the lines of values 4 and 5, the refusal of value 14. Changed: the dev ref and install line, the plan-edit refusal.
- Gone for users: the plugin no longer starts this repo's own MCP servers from `.mcp.json`.

## Test plan
Red fails today, guard passes today. Real CLI and hooks in throwaway projects, a fake `gh`, a local origin.

Journey slim-package (`test/journeys/slim-package.test.js`):
- the tree built from the list runs `doctor` and `story list` in a temp project, and holds no user-side path of value 2 (red)
- its `PARTS` files equal the tag's: an update from it is accepted (red)
- a dev merge pushes one commit after the tag (red); two at once end in order (red); a refused push keeps the merge and prints the line (red); no list file: no push (guard)
- `stable <version>` builds commit and tag and pushes nothing (red)

Journey gaps-run-22-12 (`test/journeys/gaps-run-22-12.test.js`):
- old key true: switch on prints nothing (red), switch off prints the line (guard)
- beside a running agent each reproduced shape with a readable text files or adds (red); a script gets the new refusal (red); an agent's own call is refused (guard)
- two reviewers at one sha: each fact has its own role (red)
- a file declared as `path:102` ships (red); an undeclared one is refused (guard)
- `Targets: none` starts the reviewer (red); a confirmed target holds it (guard)
- a builder start with an open cap question: refused (red); after its answer: allowed (guard)

Rules (unit): quote-aware cut, unclosed quote, redirects, 20 calls; the line suffix with a Windows drive path left alone; list check rows.
Texts (values 12, 13, 15 to 18) are read by the reviewer, not pinned word for word.
Test files: `test/journeys/slim-package.test.js`, `test/journeys/gaps-run-22-12.test.js`, `test/unit/gaps-run-22-12.test.js`.

## Open questions
1. Round cap on a night run: `skills/orchestrate/notice.md` says the owner answers it, never the orchestrator. That conflicts with value 16.
   - a (Recommended): unattended, the orchestrator answers `more` once; still open after it, or a safety gate finding: it waits.
   - b: unattended, it gives any answer but `drop`, logged as its own.
   - c: the cap stays the owner's.
2. `hooks/band/band.test.tsx` is a test inside `PARTS`: leaving it out makes the unchanged `PARTS` check refuse every update.
   - a (Recommended): it ships, the one named exception. b: the `PARTS` check skips it.
3. `.mcp.json` (context7, playwright) reaches every user today and is not on the owner's list.
   - a (Recommended): it stays out; users add their own servers. b: it ships.

## Critique

## Status
Drafted 21-12. Not agreed; no tests, no code. Not verified: the exact command refused on 21-12.
