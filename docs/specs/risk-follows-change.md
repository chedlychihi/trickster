<!-- template: spec v4 -->
# Risk follows the change, not the folder (#1265)

Feature: Risk-based review: the security review looks at what can break something, once, and comes back only when that changed.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a gate file that changed after its approval and still merges; a harmless name that hides real hook code; a needed look refused; code nobody read.
Goal: a story with one risky file pays for one security look, not for a second one after every other change.
Who: every project's agents, and whoever waits for them. Notifications: none new. Settings: one switch, off by default.
Reuse: the approval rule (`carryOf` in `scripts/ship/approval-carry.js`), the risky list (`riskyHit` in `scripts/story/route.js`), the steering texts of `scripts/checks/short-path.js`, the switch table.
Not included: following which normal script a gate calls (it saves clearly less); a setting for the harmless names; the Away rules; a workflow or permission file, which only the user merges.

**Measured 23-12** (this repository, read only):

| What | Number |
|---|---|
| Merged since 10-12 / risky by the list | 211 / 170 (81 %) |
| Repeated security looks, last 6 days | 147 |
| of these: after an approval, with no risky file changed | 60 |
| of the 60: today's rule kept the approval, the look ran all the same | 28 → value 2, 3 |
| of the 60: this story's rule keeps it | 24 → value 1 (1 of them found a fault) |
| Still risky when tests and drawings count as harmless | 170 of 170: they never come alone |
| Pull requests risky through the settings file alone | 42 of 211; 97 of its 109 changes only added a test file to a list or moved the version |

## Use cases
- Fixes a normal script after the security approval → Spec value 1
- Asks what is next on a story whose approval still counts → Spec value 2
- Starts a security look that nothing calls for, or wants one all the same → Spec value 3
- Reviews a story with one risky file of twenty → Spec value 4
- Moves a chip in the section above the message box by 2 px → Spec value 5
- Writes a React hook in `src/hooks/` → Spec value 5
- Reads a normal helper that decides what a gate does → Spec value 6
- Adds a test file to a list in the settings file → Spec value 7
- Wants approved risky work merged by day without being asked → Spec value 8

## User journeys
First and daily:
- 1. The security reviewer approved 2. a normal script changes 3. `trickster next` says the approval still counts 4. the card reviewer reads the new head 5. it merges. → test: risk-follows
Failure and recovery:
- 1. After the approval a gate file changes too 2. `trickster next` names the file and asks for the look 3. the merge refuses without it. → test: risk-follows
Another person or machine:
- 1. A teammate's clone without the approval's commit asks 2. nothing is guessed: the look is asked again. → test: risk-follows
Leaving and off:
- 1. The user turned `approvalCarry` off 2. every change asks for both looks, as today. → test: risk-follows

## Spec values
1. **The security approval stays** while every file changed since it is ordinary. All of today's conditions hold too (no hand-solved merge, rebase or unread diff; a changed approval gate asks again).

   | Asks again | Which |
   |---|---|
   | Risky | on the risky list, by value 5 and 7 |
   | Decides for a gate without being on that list | a second fixed list, for the stay only: `scripts/story/{facts,round-cap,verdict,verdict-record,verdict-lows,verdict-lens,fact-lines,call-log,clone}.js`, `scripts/lib/{config,config-check,config-merge,config-base,branches,source,main-checkout}.js`, `scripts/lanes/{runner,approve-cli}.js`, `bin/trickster.js` |
   | Steers agents | a steering text, as the short path knows it |
   | Installs, builds or starts something | by name in any folder: `package.json` (but its version), lock files, `*.yml`, `*.yaml`, `*.toml`, `*.sh`, `*.ps1`, `*.cmd`, `*.bat`, `*.config.*`, `.mcp.json`, `.npmrc`, `.gitattributes`, `Dockerfile*`, `Makefile`, and all in `.claude-plugin/` and `.trickster-baselines/` |
   | Is no plain file | any mode but 100644, before or after: a link, a submodule, an executable file |
   | Every file | when the approved head held only specs, docs and tests (a spec look never covers the build), or no file of the branch is on the risky list (a route picked by hand) |

   **Somebody reads every change:** a security approval kept over a code change needs the card reviewer's approval at the new head, on every route.
2. **`trickster next` tells the truth.** For each reviewer with an older approval it asks the rule the merge asks: `security-reviewer approved at <sha>: still counts`, or `…, head <sha>: re-review (<file> changed)`. Not readable: re-review, with the reason.
3. **No look that changes nothing.** The start of a security reviewer where its approval counts is refused with that sentence and the way on: a line `Look again: <why>` in the brief. Never refused: a resumed or recovered agent, a brief with `Spec pass:`, a Codex review, an open CHANGES that waits for this role (an isolation review's), anything not readable in time. A merge that still asks for a look names that line.
4. **What it reads:** `trickster next` prints `security-reviewer reads: <files>`, every file of the branch value 1 would ask again for (five, then `+n` and the command that prints all). The reviewer reads these, what they call and what calls them; the rest is the card reviewer's. None on the list: the whole change.
5. **Harmless by name.** Lifted from the named core entries only; any other entry, `runtime.protected` and what a project wrote itself in `riskyPaths` still count. A new file in such a folder stays risky.

   | Name | Lifted from |
   |---|---|
   | A test file (`test/**`, `**/__tests__/**`, `**/*.test.*`, `**/*.spec.*`) | `hooks`, `install`, `auth`, `secret`, `permission` |
   | A React hook: `use-…` or `use` and a capital letter, as typed, ending `.jsx`, `.ts` or `.tsx`, with no folder on its way that begins with a dot | `hooks` only: `useAuth.ts` stays risky by its word, a `.js` file stays risky |
   | What only draws the section above the message box: `draw`, `compact`, `chips`, `icons`, `letters`, `pages`, `rows`, `sentences`, `block` in `hooks/band/` | `hooks` only |

6. **The card reviewer can call the look:** a verdict, also an APPROVED, with the class `needs-security-look` ends the security approval at any commit, the head included; `next` and the merge say so. Only a security approval given after the call, at its commit or a later one, answers it. The class never counts as a repeat, and no fix round is spent.
7. **The settings file counts by what changed.** `trickster.config.json` is not risky when its change, read from git, only moves `version`, or adds plain names of test files to a lane's `files` and `testGlob` that this lane then runs. Any other key, a source file or a pattern added (it can switch off the lane that catches the rest), a removed, renamed or doubled entry, a key written twice or an unreadable file is risky as today. Such a pull request may merge by itself like a normal one, not in Away and not in a merge train. A card that names the file is not risky by that name; the merge judges the real change.
8. **Risky work merges by day too, when the user wants it:** a new switch `riskyMerge` (off by default, the user's only; chat: "risky merge on"). With it and `autoMerge` on, `trickster merge <pr> --auto` takes a risky, approved, green pull request by day as it does in a night run, for the main conversation only. Never in Away. A ship-blocker's fix, a workflow, a permission file and a safety setting still wait for the user, by day too.

## Touches
**Files and callers**: new `scripts/ship/approval-subject.js` (what is ordinary; joins `GATE_FILES`), new `scripts/ship/settings-diff.js` (value 7; joins `GATE_FILES` too), `scripts/ship/approval-carry.js`, `scripts/ship/review-refusal.js`, `scripts/ship/auto-merge.js`, `scripts/lib/config-router.js` (the harmless names), `scripts/story/route.js` (`routeOf` calls `riskyHit`), `scripts/checks/short-path.js`, `scripts/lib/profile.js` with its callers `scripts/ship/merge.js`, `scripts/ship/profile-gate.js` and `scripts/lanes/check-github.js`, `scripts/hooks/review-settle.js`, `scripts/hooks/agent-gates.js`, `scripts/lib/switches.js`, `scripts/hooks/switch-chat.js`, `scripts/story/next.js`, `scripts/hooks/review-gate.js`, `agents/security-reviewer.md`, `agents/card-reviewer.md`, `skills/orchestrate/approvals.md`, `skills/orchestrate/batch.md`, and last `notice.md` and the checks page.
**Gone or changed**: changed `re-review` (A); changed `anything else, runs again` (B)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/merge-pipeline.test.js` | update | the re-review line has its reason | A |
| `test/unit/workflow-self-fixes.test.js` | keep | the word stands only in an agent's name there | A |
| `test/unit/approval-subjects.test.js` | update | for security: `docs/guide.md`, `docs/pictures/notes.md`, `scripts/plain.*`, code renamed into test, `test/auth.test.js` | B |
| `test/ship/review-once.test.js` | keep | an approval of the base still never counts | B |
| `test/story/work-router.test.js` | keep | `src/git/hooks/pre.js` and the list stay | C |
| `test/unit/phase5c-checks-router.test.js` | keep | `src/git/hooks/pre.js` and the list stay | C |
| `test/merge/auto-merge-switch.test.js` | update | the new switch | D |
| `test/unit/local-gate-switch-registry.test.js` | update | the new switch | D |

**Lanes**: unit, story, merge, ship, hooks. **Build items**: 8, in `docs/specs/risk-follows-change-data.md`. **Route**: risky (the approval gate itself).
**In flight**: automatic hand-offs (#1256) changes `next.js` and `notice.md` and ships first; pictures apart (#1252) updates `approval-subjects.test.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | No needless look (values 2, 3): nothing gets looser | 2 |
| B | The approval stays, and who reads the rest (values 1, 6) | 2 |
| C | The names and the reading list (values 4, 5) | 2 |
| D | The settings file and the day merge (values 7, 8) | 2 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| The approval stays until a risky file changes | shorten the risky list: measured, 170 of 170 stay risky | the reviewer rates each change itself: costs a run to save one | no security review: it alone stopped 15 of 88 looks in three days |

## Design probe
Relies on it: Yes: every merge of a risky story asks this rule.
Uncovered: A normal helper that a gate calls keeps the approval unless the card reviewer calls the look.
General form: A check runs again only when what it judges changed.
Wins: 52 of the last 147 repeated security looks (35 %) would not have run, about 4 minutes each.
Loop: An approval opens it, the merge closes it. A wrong stay is caught by the card reviewer (value 6); the retro counts repeated looks, so a rise shows.
Cost: A few git reads at a reviewer's start and for each story with an older approval; an error means the look is asked.
Changeability: One file says what is ordinary, one table holds the harmless names.

## Rollout
- With the next update; no format step. `trickster switch approvalCarry off` turns values 1 to 3 off.
- Risky work keeps waiting by day until the user types "risky merge on".
- A story in flight is judged by the new rule at its next merge call.

## Contract
- Changed: when a security approval counts; the lines of `trickster next`; the refusal at the start; when the settings file is risky; one new switch.
- Unchanged: who must approve, the card approval's own rule, the risky list's entries, Away, `nightRun`.

## Test plan
Journey risk-follows (`test/journeys/risk-follows.test.js`):
  1. Approved, then a normal script changes → the security approval counts, the card's does not; `next` says both; the merge refuses until the card reviewer approved the new head, also on a story with a normal route.
  2. Then one case for each row of value 1's table → it does not count; `next` and the merge name the file or the reason.
  3. The approval's commit is missing here, or the switch is off → asked again.
  4. The start where the approval counts → refused with the sentence; with `Look again: <why>`, `Spec pass:`, resumed, recovered or after `needs-security-look` → starts.
  5. A card APPROVED with `needs-security-look` → the merge asks for the look again.
Rules (`test/unit/risk-names.test.js`): each row of value 5 with its counter-example (`user-prompt.js`, `useCart.js`, `.claude/hooks/use-guard.ts`, `useAuth.ts`, `hooks/band/register.tsx`, a project's own `riskyPaths`, a folder in a card); the list of value 4.
Rules (`test/merge/settings-and-day-merge.test.js`): each kind of settings change of value 7; `riskyMerge` on and off by day, with `autoMerge` off, asked by an agent, with a workflow file.
Forms a sloppy agent meets: the table in `docs/specs/risk-follows-change-data.md`, each a case in the file its value names.
First real run: `trickster next` and `trickster merge` on a throwaway repository with an approved story, before the merge.
Test files: `test/journeys/risk-follows.test.js`, `test/unit/risk-names.test.js`, `test/merge/settings-and-day-merge.test.js`

## Critique
Critic: spec-reviewer 23-12 at e1324e40, 8 findings, all taken; one part of 6 declined
- 1: a spec look never covers the build; a route picked by hand asks again for every file (value 1)
- 2: a kept approval needs the card reviewer at the new head, on every route (value 1)
- 3: the class ends the approval itself, also on an APPROVED (value 6)
- 4: a second list and the file kinds (value 1)
- 5: the core's entries that `config.js` fills in are not the project's own (Touches)
- 6: the React names are read as typed, `.js` and dot folders stay risky; dropping the row is declined: the user picked it after the critic read the draft
- 7: who is never refused, and the merge names the way on (value 3)
- 8: the missing callers, tests and the true cost
Builder's read, spec-reviewer 23-12 at 95e522e3, 8 findings, all taken: the class at the head itself, the callers of the settings change, the time limit, eight build items instead of 14.
Security's spec look 23-12 at 95e522e3, 7 forms, all taken: a lane that hides tests, the judge guards itself, the lost call, Away. Every change makes a value stricter, none looser.
Owner: agreed 23-12, values ad2e530b, main 110e50e92

## Status
- 23-12: the user's answers: the approval stays until a risky file changes; tests, drawings and React hooks are harmless; risky work may merge by itself by day; only safety settings stay risky. Next: their yes to this text, then failing tests after automatic hand-offs (#1256) merged.
