<!-- template: spec v4 -->
# Risk follows the change, not the folder (#1265)

Feature: Risk-based review: the security review looks at what can break something, once, and comes back only when that changed.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a gate file that changed after its approval and still merges; a harmless name that hides real hook code; an extra look that is needed and refused.
Goal: a story with one risky file pays for one look at that file, not for a second one after every other change.
Who: every project's agents and whoever waits for them. Notifications: none new. Settings: none.
Reuse: the approval rule (`keeps` and `carryOf` in `scripts/ship/approval-carry.js`), the risky list (`riskyHit` in `scripts/story/route.js`), the steering texts of `scripts/checks/short-path.js`.
Not included: `trickster.config.json` stays risky as a whole (it holds the gates' own switches; 3 of 38 risky pull requests since 21-12 came from it alone); a risky pull request by day still waits for the user; the card review's own rule; a setting for the harmless names.

**Measured 23-12** (this repository, read only):

| What | Number |
|---|---|
| Merged since 10-12 / risky by the list | 211 / 170 (81 %) |
| Security reviews that were a repeat, last 6 days | 147 |
| of these: after an approval, no risky file changed | 60 |
| of the 60: today's rule kept the approval already, the look ran all the same | 28 |
| of the 60: this story's rule would keep it | 24 (1 of them found a fault) |
| of the 60: a steering text or build file changed, the look stays | 8 |
| Still risky when tests and drawings count as harmless | 170 of 170: they never come alone |

So the list is not the waste; the repeated look is.

## Use cases
- Fixes a text or a normal script after the security approval → Spec value 1
- Asks what is next on a story whose approval still counts → Spec value 2
- Starts a security review that nothing calls for → Spec value 3
- Wants an extra look all the same → Spec value 3
- Reviews a story with one risky file of twenty → Spec value 4
- Moves a chip in the section above the message box by 2 px → Spec value 5
- Writes a React hook in `src/hooks/` → Spec value 5
- Changes the settings file only → Not included

## User journeys
First and daily:
- 1. The security reviewer approved a story 2. a normal script changes after it 3. `trickster next` says the approval still counts and names no second look 4. the merge takes it once the card reviewer read the new head. → test: risk-follows
Failure and recovery:
- 1. After the approval a gate file changes too 2. `trickster next` names that file and asks for the look 3. the merge refuses without it. → test: risk-follows
Another person or machine:
- 1. A teammate's clone without the approval's commit asks 2. nothing is guessed: the look is asked again. → test: risk-follows
Leaving and off:
- 1. The user turned `approvalCarry` off 2. every change asks for both looks, as today. → test: risk-follows

## Spec values
1. **The security approval stays** over a change after it when every changed file is ordinary. A file is not ordinary when it is on the risky list; steers agents (a steering text as the short path knows it); decides what gets installed or built (`package.json`, lock files, `*.yml`, `*.yaml`, `*.toml`); or is a link, a submodule or changes its mode. The rest of the rule is as today: a hand-solved merge, an unread diff, a rebase or a changed approval gate asks again. The card review's own rule does not change, so an ordinary code change is still read, by the card reviewer.
2. **`trickster next` tells the truth:** for each reviewer whose approval is at an older commit it asks the same rule the merge asks. It counts: `security-reviewer approved at <sha>: still counts`. It does not: `security-reviewer approved at <sha>, head <sha>: re-review (<file> changed)`. Not readable: re-review, with the reason.
3. **No look that changes nothing:** the start of a security reviewer on a head where its approval counts is refused with that sentence and the way on: a line `Look again: <why>` in the brief starts it. A resumed reviewer is not asked.
4. **What it reads:** `trickster next` names the risky files of the branch: `security-reviewer reads: <files>` (five, then `+n`). The reviewer reads these, what they call and what calls them; the rest is the card reviewer's. With none on the list (a route picked by hand) it reads the whole change.
5. **Harmless by name.** These no longer count because of the folder or a word in their name; any other entry of the list, a project's own `riskyPaths` and `runtime.protected` still make them risky:

   | Name | Lifted from |
   |---|---|
   | A test file (`test/**`, `**/__tests__/**`, `**/*.test.*`, `**/*.spec.*`) | the core's folder and word entries: `hooks`, `install`, `auth`, `secret`, `permission` |
   | A React hook: `use-…` or `use` and a capital letter, ending `.js`, `.jsx`, `.ts` or `.tsx`, in a `hooks` folder | the `hooks` folder only: `useAuth.ts` stays risky by its word |
   | What only draws the section above the message box: `draw`, `compact`, `chips`, `icons`, `letters`, `pages`, `rows`, `sentences`, `block` in `hooks/band/` | the `hooks` folder only |

   A new file in such a folder is risky until it is named here. A folder or glob in a card counts as before.
6. **The card reviewer can call the look:** when an ordinary file it reads decides what a gate does (a helper a gate calls), it answers CHANGES with the class `needs-security-look`; the next start of the security reviewer is then never refused.

## Touches
**Files and callers**: `scripts/ship/approval-carry.js` (247 of 260 lines: the new test of a file goes to new `scripts/ship/approval-subject.js`, which joins `GATE_FILES`), `scripts/lib/config-router.js` (the harmless names, beside the risky ones), `scripts/story/route.js` (`riskyHit` and `routeOf` read them through one function), `scripts/checks/short-path.js` (its steering test exported), `scripts/story/next.js`, `scripts/hooks/review-gate.js`, `agents/security-reviewer.md`, `agents/card-reviewer.md`, `skills/orchestrate/approvals.md`, and last the checks page.
**Gone or changed**: the last two rows of the table in `approvals.md`; `re-review` without a reason.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/approval-subjects.test.js` | update | the rows for ordinary files change for security; `test/auth.test.js` too | A |
| `test/unit/phase5c-checks-router.test.js` | keep | the list itself does not change | B |
| `test/story/work-router.test.js` | keep | `src/git/hooks/pre.js` stays risky | B |
| `test/merge/merge-pipeline.test.js` | update | the re-review line has its reason | A |

**Lanes**: unit, story, merge, hooks. **Build items**: 7. **Route**: risky (the approval gate itself).
**In flight**: automatic hand-offs (#1256) changes `next.js` too and ships first; pictures apart (#1252) updates `approval-subjects.test.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The approval stays, and next and the start say so (values 1 to 3) | 4 |
| B | What is read, the harmless names, the card reviewer's call (values 4 to 6) | 3 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| The approval stays until a risky file changes | shorten the risky list: measured, 170 of 170 stay risky | the reviewer rates each change itself: costs a run to save one | no security review: it alone stopped 15 of 88 looks in three days |

## Design probe
Relies on it: Yes: every merge of a risky story asks this rule.
Uncovered: An ordinary helper that a gate calls keeps the approval; the card reviewer is the one who sees it (1 of 24 last week).
General form: A check runs again only when what it judges changed.
Wins: 52 of the last 147 repeated security reviews (35 %) would not have run, about 4 minutes each.
Loop: An approval opens it, the merge closes it. A wrong stay is caught by the card reviewer (value 6); the retro counts repeated looks, so a rise shows.
Cost: One git read at a reviewer's start; `next` reads it only for stories with an older approval.
Changeability: One file says what an ordinary file is; the harmless names stand beside the risky ones.

## Rollout
- With the next update; no setting, no format step. `trickster switch approvalCarry off` turns value 1 off and with it values 2 and 3.
- A story in flight is judged by the new rule at its next merge call.

## Contract
- Changed: when a security approval counts; the lines of `trickster next`; the refusal at the start.
- Unchanged: who must approve, the card approval, `trickster verdict`, the switch, the risky list's entries.

## Test plan
Journey risk-follows (`test/journeys/risk-follows.test.js`):
  1. Approved, then an ordinary script and a doc change → the security approval counts, the card's does not; `next` says both.
  2. Then a file on the risky list, a steering text, `package.json`, a lock file, a `.yml`, a link, a mode change (one case each) → it does not count, the file is named in `next` and in the merge's refusal.
  3. The approval's commit is missing here, or the switch is off → asked again.
  4. Start of the security reviewer where the approval counts → refused with the sentence; with `Look again: <why>`, after a CHANGES with `needs-security-look`, or resumed → starts.
Rules (`test/unit/risk-names.test.js`): each row of value 5, its counter-example (`user-prompt.js`, `hooks/band/register.tsx`, `useAuth.ts`, a new file, a project's own `riskyPaths`, a folder in a card) and the five-file line of value 4.
First real run: `trickster next` and `trickster merge` on a throwaway repository with an approved story, before the merge.
Test files: `test/journeys/risk-follows.test.js`, `test/unit/risk-names.test.js`

## Status
- 23-12: drafted after the owner's "we consider too many things risky" and "Yes, before release". Next: critic.
