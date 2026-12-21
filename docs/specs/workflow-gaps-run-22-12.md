<!-- template: spec v4 -->
# Workflow gaps run 22-12: slim plugin package, honest notices, fewer fix rounds (#1172)

Goal: an install downloads only what it runs, notices and refusals say what is true, a story takes fewer fix rounds.

Targets: none (no screen change).

Not included: "Next run"; the owner's playbook lines (own PR, #1173).

Owner decisions 21-12: the five slim package answers (values 1-6; see question 4). Builds after the current plan is merged.

## Use cases
- A new user installs and gets no tests, specs or dashboard sources → Spec value 1
- This repo's own user-side files never reach a user → Spec value 2
- A dev merge publishes tag and package together → Spec value 4
- A builder adds a product file and forgets the list → Spec value 3
- An owner with autoMerge on updates → Spec value 7
- Main files a story or edits the plan while agents run → Spec value 8
- Two reviewers record a verdict at one sha together → Spec value 9
- A spec names a file with its line number → Spec value 10
- A spec without a screen edits a `ui.files` file → Spec value 11
- A builder changes a gate list or a config value → Spec value 12
- A builder is started while the round-cap question is open → Spec value 14
- Gaps are left at the end of a night batch → Spec value 16
- A reader of a shipped skill never meets a file it lacks → Spec value 18
- A call typed in a loop or a script while agents run → Not included

## User journeys
First and daily: a slim tree runs `doctor` and a story command; a merge moves the slim branch; main files a story beside a running agent. → test: slim-package, gaps-run-22-12
Failure and recovery: a refused publish leaves nothing half done; an unlisted file is red with its fix; an open cap question refuses the builder. → test: slim-package, gaps-run-22-12
Another person or machine: two merges publish at once; no clone sees a tag without its package; two reviewers approve one sha with the same words. → test: slim-package, gaps-run-22-12
Leaving and off: a plugin project without the list file tags as today; a clone still on `main` keeps updating. → test: slim-package

## Spec values
1. Stable and dev channels both get the slim package; this repo's checkout stays full (owner). Today 2006 files, 27 MB; slim about 545, 3 MB.
2. The package is a list of exact files, no folders, no excludes (owner): `.claude-plugin/package-files.json`, a sorted JSON array. It holds every tracked file of `PARTS` (`scripts/install/source.js`) plus `README.md`, `CHANGELOG.md`, `docs/onboarding.md`. Never in it: this repo's own files (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, `.claude/`, `.trickster/`, `.trickster-baselines/`, `.github/`).
3. The list check is red, with the fix command, for a tracked `PARTS` file that is not listed, a listed file that is not tracked, a link, and a user-side path. It is the `package` row of `check --mechanical` (source test `test/unit/package-files.test.js`); `slim-package.js` also runs it on its source commit, and a difference builds nothing. `node scripts/ship/slim-package.js list --write` adds the missing lines.
4. A dev merge publishes in one step: `git push --atomic origin <slim>:refs/heads/dev-package <merge sha>:refs/tags/v<version>`. `<slim>` holds the listed files of the merge commit, parents `[old dev-package, merge commit]`, message `Version <v>` (owner). Never forced. If refused: fetch and build once more; when the tip already contains the merge commit, only the tag is pushed. Still refused, or a list difference: no tag, no package, the merge kept and the reason printed; the next merge takes the next number, as today. No list file: today's tag call.
5. A release is the same build on `stable`: `node scripts/ship/slim-package.js stable <version>` starts from `origin/<base>`, writes `<version>` into `package.json` and `.claude-plugin/plugin.json`, builds commit (parents `[old stable, base head]`, the first `[base head]`) and tag locally, and prints the `git push --atomic` line; the owner's yes pushes. `check --all` runs on the base head: the slim commit has no tests.
6. Dev settings and the reinstall fallback follow `dev-package` instead of `main`. `main` stays a valid install source. The update's `PARTS` check against the tag is unchanged (owner).
7. The old-key notice prints only when git key `trickster.autoMerge` is true and the switch `autoMerge` is not on.
8. The call text the hook logs is cut only at a separator outside quotes, joins a `\` line end, drops redirects (`2>&1`, `> file`) and keeps up to 20 calls (today 4). A loop with a variable, a script and a call over 30 s into its chain stay refused; only the text changes: `your own call was not recognised: type it as one plain command (no loop, script, variable or long chain)`.
9. `trickster verdict <word> --as <role> …`: the role only picks among the logged lines of that word and sha whose agent is that role. No such line: refused, so it grants nothing. Without `--as`: as today. The three reviewer texts pass it.
10. A path in a spec or card is read without its line suffix: `a/b.js:102`, `a/b.js:12-20`, `a/b.js:12,20` all mean `a/b.js`.
11. A `Targets:` line that starts with `none` holds no reviewer back for a picture check.
12. Fix A: a gate list or config value is derived from a scan, with a test that keeps it equal, and every consumer of the old value is searched before the first commit and named in the hand-off.
13. Fix B: in round 1 a reviewer searches for each finding's class and lists every place; never a sample.
14. Fix C: a `builder`, `codex` or `test-writer` start on a story with an open round-cap question is refused: `#<id> has an open round-cap question: no fix brief before it is answered (trickster next <id>)`. `trickster next <id>` prints that question first.
15. Fix D: on the GitHub route every round ships first (ship merges the base), and the reviewers start on the shipped head. `trickster:pr-shipper` does every ship outside Light, the first too (#1152).
16. `modes.md`, unattended (night or Away): the orchestrator does the batch's gap lists and leftovers itself, the same night; only a big screen change or a hard decision waits for the owner. The round-cap texts (`notice.md`, `agents/card-reviewer.md`) say the answer to question 1.
17. `batch.md` (#1169): at about 70% of the batch merged, the orchestrator drafts the next batch as one proposal (specs, critique, one Q&A); nothing of it builds before Batch done.
18. A shipped text stands without unshipped docs. The seven pointers to this repo's specs go (six skill files, `modes.md` twice). Only `modes.md` misses a fact: its knob line names 5 of about 25 knobs; it adds "`trickster settings` lists them all".

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The slim package for both channels | 4 |
| B | Notices and callers that tell the truth | 3 |
| C | Spec declarations read as written | 2 |
| D | Fewer fix rounds, fixes A to D | 4 |
| E | Unattended leftovers and the next batch | 2 |

One branch, one PR, in this order; 15 build items:
- A1 list file and check (2, 3) · A2 `slim-package.js` (4, 5) · A3 the merge's publish step (4) · A4 channel refs, `README.md` links as URLs, release text of `CLAUDE.md`, the seven pointers (5, 6, 18)
- B1 the old-key notice (7) · B2 the logged call text and refusal texts (8) · B3 `--as` and the reviewer texts (9)
- C1 the line suffix (10) · C2 `Targets: none` (11)
- D1 builder text (12) · D2 `rules/review-buckets.md`, read by both reviewers (13) · D3 start refusal and `next` line (14) · D4 the order texts (15)
- E1 the unattended and round-cap texts (16) · E2 the `batch.md` line, change note (17)

## Touches
| What | Files |
|---|---|
| A, new | `.claude-plugin/package-files.json`, `scripts/ship/slim-package.js` |
| A | `scripts/checks/mechanical.js`, `scripts/ship/dev-release.js`, `scripts/ship/merge.js`, `scripts/install/plugin-settings.js`, `scripts/install/plugin-update.js`, `README.md`, `CLAUDE.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `skills/orchestrate/job-card.md`, `skills/orchestrate/ux-round.md`, `skills/regroup/SKILL.md`, `skills/setup/reference.md`, `skills/update/SKILL.md`, `scripts/install/setup.js` |
| B | `scripts/install/update.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/story/placement.js`, `scripts/story/verdict.js`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md` |
| C | `scripts/story/cards.js`, `scripts/hooks/picture-hold.js` |
| D | `agents/builder.md`, `agents/pr-shipper.md`, `rules/review-buckets.md`, `scripts/hooks/agents-status-recover.js`, `scripts/story/workflow-lines.js`, `scripts/story/next.js`, `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md` |
| E | `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `docs/changes/1172-gaps-run-22-12.md` |
| Old tests | `test/journeys/auto-merge-switch.test.js`, `test/journeys/update.test.js`, `test/helpers/dev-pin.js`, `test/helpers/fake-gh.js`, `test/journeys/verdict-command.test.js`, `test/dev-pin-merge.test.js`, `test/setup-install-part3.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/story/placement-caller.test.js`, `test/specs.test.js`, `test/loosen-reviewers.test.js` |
| New tests, lanes | `test/journeys/slim-package.test.js`, `test/journeys/gaps-run-22-12.test.js`, `test/unit/gaps-run-22-12.test.js`, `test/unit/package-files.test.js`, `trickster.config.json` |

Merged first, sharing files: #830, #934, #1003, #895, #1065, #1135; compare Touches again then.

## Alternatives and non-goals
- Not chosen: folders or excludes (owner; question 4); `dev-package` in `branches.protected`: the push hook has no exceptions, so it would refuse the merge's own push.

## Next run
Lost built fact · `triage accept --main` on itself · verdicts kept over a docs-only change · batch report file · #1157, #1151, #1163, #1162, #1167, #1147.

## Safety (risky route)
- Threat model: sloppy agent or second clone; a hand push to `dev-package`, an older package over a newer one, a link or user-side path in the list, a half-published version, a wrong role on a verdict.
- A: the merge pushes only `dev-package` and its tag, never forced. The next merge replaces a hand push; `/trickster:update` checks the copy against the tag, a fresh install does not. A GitHub rule on both branches is the owner's to add.
- B: only the hook's own log names a caller. An unread call is judged as today: refused beside a logged agent line, passed when the window holds none.

## Design probe
Uncovered: another plugin project: Spec value 4 (the list file opts it in).
General form: one list, one builder, two channels.
Wins: 24 MB less per installed version.
Cost: one list line per new product file.
Changeability: one file.

## Rollout
1. Merge (the old pinned code tags it). Then `node scripts/ship/slim-package.js dev` builds `dev-package` from the newest dev tag, once.
2. Then `/trickster:update` moves a dev project's ref; until then it follows `main`. No migration.
3. Every clone updates before its next merge: old code tags without a package.
4. Undo in two steps: the ref back to `main` and every dev project updated, then the publish step out (`dev-package` cannot fast-forward to `main`).

## Contract
- New: `dev-package`, the list file, `--as`, the refusal of value 14. Changed: the dev ref, the plan-edit refusal.
- Gone for users: this repo's own MCP servers from `.mcp.json`.

## Test plan
Red fails today, guard passes. Real CLI and hooks, fake `gh`.

Journey slim-package (`test/journeys/slim-package.test.js`):
- the listed tree runs `doctor` and `story list` in a temp project with no user-side path (red)
- an `agents/`, `skills/` or `rules/` text naming a `docs/` file outside the package fails it (red); URLs, folders, placeholders and the user's own `docs/rules/`, `docs/parity.md`, `docs/architecture.md` pass (guard)
- an update from it passes the `PARTS` check (red)
- a dev merge publishes tag and package in one push (red); two at once end with the newer package and both tags (red); a refused push leaves neither and keeps the merge (red); no list file: today's tag call (guard)
- a list difference builds nothing (red)
- `stable <version>` builds commit and tag with both version fields and pushes nothing (red)

Journey gaps-run-22-12 (`test/journeys/gaps-run-22-12.test.js`):
- old key true: switch on prints nothing (red), switch off prints the line (guard)
- beside a running agent: `story idea … 2>&1 | tail -6`, a separator inside quotes, a `\` line end and a fifth call pass (red); a `$i` loop, a script and a call after 30 s get the new text (red); an agent's own call is refused (guard)
- two reviewers type the same APPROVED at one sha with `--as`: each fact has its own role (red); `--as` of a role with no line is refused (red)
- a file declared as `path:102` ships (red), an undeclared one not (guard)
- `Targets: none` starts the reviewer (red); a confirmed target holds it (guard)
- a builder start with an open cap question: refused (red); after its answer: allowed (guard)

Rules (unit): quote-aware cut, unclosed quote, redirects, 20 calls; the line suffix with a Windows drive path left alone; list check rows.
Texts (values 12, 13, 15 to 17): not pinned.

## Open questions
1. Round cap on a night run: `notice.md` says the owner answers it, never the orchestrator. Your leftovers rule says the opposite.
   - a (Recommended): unattended, the orchestrator answers `more` once; still open after it, or a safety gate finding: it waits.
   - b: it gives any answer but `drop`, logged as its own. c: the cap stays the owner's.
2. `hooks/band/band.test.tsx` is a test inside `PARTS`: without it the `PARTS` check refuses every update.
   - a (Recommended): it ships as the one exception. b: the `PARTS` check skips it.
3. `.mcp.json` (context7, playwright) reaches every user today.
   - a (Recommended): it stays out. b: it ships.
4. New since your answer: Claude Code can fetch only named folders (`sparsePaths` in the project settings). Measured: 547 files.
   - a (Recommended): use it. No list, no second branch, no publish step: values 2 to 5 and questions 2 and 3 fall away, part A becomes one item (settings, reinstall line, README, value 18). Price: folders, not exact files, so five of our root files still ship (`CLAUDE.md`, `trickster.config.json`, `.mcp.json`, two git files), a new user types two commands, and `docs/onboarding.md` becomes a URL in skill `where` and `bin/trickster.js`. A real install is tried first; b if it fails.
   - b: keep the exact list and the `dev-package` branch as written.

## Critique
Critic: spec-reviewer 1172-spec-reviewer at 7b3853c, 8 findings
- A failed slim push breaks other clones → Spec value 4
- A stale list ships silently on stable → Spec value 3
- The swap is not fixed → Spec value 9
- The 30 s shape, Safety overstates → Spec value 8
- Release and first build not buildable → Spec value 5
- No threat model → Spec value 4, under Safety; `branches.protected` declined (Alternatives)
- A built-in may replace part A → Open question 4
- Cuts → Spec value 1 (done)

## Status
Drafted 21-12, revised after the critique; not agreed, not built. Not verified: a real install with `sparsePaths`.
