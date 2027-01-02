# Ship and merge
Covers: scripts/ship/

How a built commit reaches the base branch and what is cleaned up after it. Lanes, check profiles and the CI workflow: [checks](../checks.md).
File names without a folder are in `scripts/ship/`. "GitHub route" is `prGate.ci: "github"`; "local route" is `"local"`, the default.

## Main rules

1. The base changes only through trickster's merge, on the exact version that was reviewed and is green.
2. A test comes before the code, and someone who did not build it approves.
3. Risky work waits for you unless you switched it on. A change of the config, a CI workflow or the permission settings always waits (one exception: version and test-file lines of the config).
4. An approval stays valid only while the reviewed files do not change.
5. A red main stops every merge except its repair.

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- The difference between Away and a night run: both become one way, with one rule for risky PRs and no separate night numbers.
- The check levels `quick`, `standard` and `strict`; a security review is asked for risky work only.

## The path

| Step | Who starts it | What happens |
|---|---|---|
| 1. Ship | trickster, else `trickster ship` | sync, checks, push, PR |
| 2. Review | `trickster next` | reviewers record verdicts on the pushed head |
| 3. Merge | trickster, else `trickster merge <pr>` | gates, proof, merge commit |
| 4. After | the merge | version tag, clean-up, story Done |

## Ship (`ship.js`)

- Refused: a protected branch, uncommitted files, a PR body that does not fit the template.
- A `fix/` branch with no story gets one, outside the in-flight limit (`story.js`).
- The base is merged into the branch; a conflict stops the ship (`base.js`). A head that may merge while behind is left as it is (`behind-ok.js`).
- Before any push: files another story declares, a new audit finding, old tests of removed parts, secrets in the PR title or text, and missing pictures or words of a screen story stop it.
- A fix, a short change or an area page may share a file with another story when a trial merge is clean (`scripts/story/overlap.js`).
- A file an earlier green ship of this branch held, and the other branch has not changed, only warns; a story on the same branch is never a clash.
- `--base` other than the base or live branch also scans for secrets everything added over the base.
- GitHub route: only the cheap gates run here (secret scan, tests first, deleted tests, doc size, area page: `scripts/checks/cheap-gates.js`). CI runs the lanes.
- Local route: the light check runs the lanes and posts the status `prGate.status`. An unapproved lane command stops the ship (exit 5). Only the owner approves, never an agent.
- The PR is found or created, never twice. A later ship sends a changed text, never over an edit made on GitHub (`pr-text.js`).
- GitHub route: the PR opens as a draft and leaves draft once its head has a green run (`opens-green.js`).
- A part of a big story ships with `--part` into one draft PR, which stays a draft while a part is open.
- One built line may name several parts (`part=A,B`); one approval at that commit, or at one that holds it, ticks each.
- One ship of a branch at a time (`queue.js`); on the local route, waiting ships go in the plan's order.
- A reopened story ships a new PR, from its own branch only.
- Trickster starts the ship itself at a built head (GitHub route) or an approved one (local route), never at `builders` 0, and gives up after two dead starts (`auto-ship.js`).

## What a merge asks (`merge.js`, `review-refusal.js`)

Every blocker is named in one refusal.

| Gate | Asks | File |
|---|---|---|
| Target | the PR goes into `branches.base` or `branches.live` | `merge.js` |
| Config | the base's config and template judge, never the PR's | `context.js` |
| Proof | the required checks are green on the exact head (local route: the status) | `pr-checks.js`, `proof.js` |
| Tests first | a `Tests first:` commit before the first code commit, read from git | `scripts/checks/feature-tests.js` |
| Card review | APPROVED at the head, unless the profile's review is `none` and nothing else asks | `review-refusal.js` |
| Security review | APPROVED at the head for a risky route or file, a text that steers agents, or a card reviewer's call | `review-refusal.js` |
| Open points | no unanswered CHANGES, low or checklist line | `review-refusal.js` |
| Own story | the story that records the PR, else the unfinished one on its branch that records no PR; a PR no story records gets one, kind `other` (never an approval); refused: a title naming a story that does not record it, or a branch whose unfinished story records another PR | `story.js` |
| Screens | the user's Look OK and the design check, where `ui` asks | `look-gate.js`, `design-gate.js` |
| Audit and lint | no new finding in a changed file | `ci-merge.js`, `merge-gate.js` |
| Red main | only the repair merges | `main-red.js` |

- The base is always read as origin's branch, never a tag of the same name (`scripts/lib/branches.js`).
- Nobody merges with `gh pr merge`: a hook refuses it (`scripts/hooks/git-flags.js`).
- `gh pr merge` runs inside `trickster merge`, pinned to the judged head, as a merge commit that carries the PR text.

## A PR behind its base (`behind-ok.js`, `bring-in.js`)

| Case | What the merge does |
|---|---|
| Clean merge, no shared file | merges as it is; ship and the end check keep the head too |
| GitHub says `BEHIND`, or a shared, risky, workflow or config file came in, or 3 behind merges with no green main run; your own PR (its author is the login `gh` uses) on a work-prefix or `claude/` branch | merges the base in, pushes, waits for the checks, merges |
| The same, another author or an unread login | refused, nothing pushed: the line says who updates it |
| Conflict | refused, the files named |
| Base moved during the wait and no longer fits | refused: run merge again |

## Which run proves a PR

- GitHub route: the runs named in `prGate.requiredChecks`. A generated `trickster-ci` run not named there never blocks; its result is printed (`ci-result.js`).
- A `strict` profile also requires the systems in its `ci.required`.
- The merge waits up to `prGate.ciWaitMinutes` (`--no-wait` stops at once) and asks for a full run when a needed system was skipped (`full-check.js`).
- The workflow file on the base must be the generated one (`ci-workflow.js`).
- A PR that edits `.github/**` or the config is also run by the local merge gate, unless the owner's switch `localGate` is off.
- Local merge gate (local route, or that case): the base's lanes on the head, merged with the base when behind, in a temporary worktree (`merge-gate.js`).

## Approvals carried to a new head (`approval-carry.js`)

- An approval counts at the reviewed commit. It carries over clean merges of the base and Version commits.
- A yes given before the PR was recorded counts as soon as the ship records it. Old lens verdicts never approve.
- Over new commits the card approval stays for `CHANGELOG.md` and `docs/changes/` only.
- The security approval stays over ordinary files; risky files, gate code, steering texts, build and start files ask again (`approval-subject.js`). Then the card reviewer reads the new head.
- A rebase, a force push, a hand-resolved merge or anything unreadable carries nothing.
- A PR that edits the approval gate's own files needs a fresh review when those files change.
- Owner switch `approvalCarry off` ends all carrying.

## One merge at a time

- One merge per repository (`merge-lock.js`). A second `merge <pr>` is queued and judged as whoever asked (`merge-queue.js`).
- The entry keeps the PR's head: a head that changed merges nothing and asks to merge again. The same caller asking again moves the entry to the new head; another caller is told who holds it.

## Who may merge by itself

| Rule | File |
|---|---|
| `--auto` needs the owner's switch `autoMerge` | `auto-merge.js` |
| A risky PR also needs a night run, or `riskyMerge` by day outside Away, asked by the main conversation or by trickster's own start; a ship-blocker's fix waits in a night run, and a risky one also by day | `auto-merge.js`, `own-start.js` |
| A PR that changes the config, a workflow or `.claude/settings*.json` is the owner's (one exception: version or test-file lines in the config) | `away-merge.js`, `settings-diff.js` |
| In Away: `autoMerge` on, the main conversation, no config or workflow change, no ship-blocker fix | `away-merge.js` |
| Trickster starts `merge --auto` once per approved, green head; a start held by risk or a red main is made again when the hold ends | `auto-next.js` |

## Red main (`main-red.js`, GitHub route)

- A repair is always a new fix story, never a reopened Done one: `ship` on a Done story prints the command.
- A red nightly or by-hand run holds no merge: fix it as an ordinary fix story; `--repair` on a main that is not red prints the command.
- The watch tells a held merge once per red: the "red for N minutes" text is not part of what it tells by.

- Main's own push run is read; while it is red, every other merge waits with one line.
- The repair is a story made with `trickster story add "…" --kind fix --repair`. Only work committed after the red counts as it.
- The repair's failing test is the one red on main; its review stays.
- Somebody is called: the story list says what to start, rerun (an outage) or decide.
- A red lane on main itself is never excused as "already red on the base" (`scripts/lanes/replay-red.js`).

## After the merge

- Dev channel: only your own PR takes a Version commit (another author's is merged on GitHub).
- Dev channel: one `Version <v>` commit on the PR before the merge (checks of the head carry to it where they can), then the tag and the main checkout's update (`dev-release.js`). A red gate pushes nothing. GitHub answers with an error: the PR is read again (merged at our head counts as our merge), the tag is tried 3 times.
- A branch goes, local or on GitHub, only when the pull request's author is the login `gh` uses; else it stays with one line (the sweep too).
- The story's worktree, local branch and GitHub branch go, each only at the merged commit and never by force; hand-offs are moved first; what stays is named with its reason (`scripts/story/worktree-do.js`, setting `cleanup`: `on`, `local`, `off`).
- What could not be removed is recorded and tried again. Older leftovers go once, after a dry-run list and the user's yes (`scripts/story/cleanup.js`).
- The watcher moves the story (`scripts/story/watcher.js`); auto-merge is offered once (`scripts/lib/offers.js`).

## Owner switches that change these rules (`scripts/lib/switches.js`)

| Switch | Default | When changed |
|---|---|---|
| `autoMerge` | off | on: green, approved PRs merge by themselves |
| `riskyMerge` | off | on: risky ones too, by day |
| `nightRun` | off | until that time, risky ones too |
| `approvalCarry` | on | off: every new head needs fresh reviews |
| `localGate` | on | off: no local gate for config and workflow PRs on the GitHub route |
