<!-- template: spec v4 -->
# Base branch name from the branches that exist (#1350)
Feature: base branch name
Goal: setup and its messages name the project's real main branch.
Concepts: problem convention-based default detection; code shared resolver (`repo-state.js:defaultBase`)
Use case: a new folder, or a clone without `origin/HEAD`, is on `main` but is told `master`.
## Use cases
- An owner runs setup without `origin/HEAD` and sees the branch that exists → Spec value 1
## User journeys
First and daily:
- 1. run setup in a hand-connected or new project 2. the named base is the real one → test: base-name
Failure and recovery: none: no candidate gives `main` with an origin, else git's setting, two give one by rule
Another person or machine: none: same as First and daily above
Leaving and off: none: a read only, nothing is created
## Spec values
1. `origin/HEAD`, when its target branch exists; else the candidates: fetched `origin/main`, `origin/master`, or with neither fetched the local `main`, `master` plus the unborn checked-out one. One: it. Two: the checked-out one if among them, else `main`. None: with an origin set `main`, without one `init.defaultBranch`, else `main`.
2. No network. The config's `branches.base` always wins.
3. `analyse` asks the same resolver, `found = defaultBase(root, env)`: `base` = `dev` if that branch exists, else `found`; `live` = an existing `main`, else an existing `master`, else `found`. Setup also reads origin's branch list: with no saved `live` and neither name known here, `live` = `main`, else `master`, on origin or checked out without a commit; an unreachable origin changes nothing.
4. For the owner: setup proposes origin's own default branch (`trunk`, `develop`) as base, so it is protected.
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | which branch is the base | 2 |
## Touches
| Caller of `defaultBase` | What a changed answer does |
|---|---|
| `repoState` (no config base), read by the rows below | `has-base` / `other-branches` are judged against the real name |
| `first-push.js` | config base wins; without one it pushes the named local branch, and only to an empty origin |
| `checks/setup.js` (doctor) | the line names the real base |
| `fresh-repo.js:summary` (`setup --detect` `repo.base`) | same; `skills/setup/reference.md` has Claude copy it into `branches.base` only on `no-git` |
| `fresh-repo.js:run` (`git init -b`) | unchanged: no git means no branches |
| `takeover/remote.js:remote` | unchanged: `has-base` and `other-branches` are treated alike |
| `lib/settings.js:teamOf` ("switch to X") | names the real base |
| `analyse.js:analyse` (new), read by `setup.js:detect` and `takeover/remote.js:mainBranch` | the proposed `base` and `live` follow value 3 |
- **Protected branches:** they come from the config's `live` and `base`, which setup proposes from `analyse`. Today an unborn `master` gets `main`/`main` (tried 26-12). Never simply `live = defaultBase`: a clone with default `dev` would leave `main` unprotected.
- **Not callers:** `lib/config-base.js`, `git-guard.js:wayOut`, `hooks/pinned.js` read `origin/HEAD` themselves.
- **Gone or changed:** changed `defaultBase` order (A); changed `analyse` base and live (A).
- **Old tests:** keep `test/story/first-hour.test.js` (`origin/HEAD` first) and `test/install/fresh-repo-setup.test.js`.
- **Older spec:** `../features/install-and-update.md`, repo-state table, points here.
- **Reuse:** extends `defaultBase` and `analyse`. **Lanes:** not checked. **In flight:** no open PR touches `analyse.js` or `repo-state.js`. **Build items:** 2.
## Alternatives and non-goals
`git ls-remote --symref` for origin's default: rejected, network. `dev` as a candidate: rejected, it is never guessed to be origin's default. Non-goals: setting `origin/HEAD`; `trunk` and other names as candidates.
## Design probe
Uncovered: a main branch of another name without `origin/HEAD` → Not included
General form: one resolver, now also behind setup's proposal.
Wins: a right name with no typed command.
Cost: a few local git reads.
Changeability: the candidate names are one list in `defaultBase`.
Loop: none: a read at each call, nothing stays open.
## Rollout
Next version; no config or state change. Undo: revert.
## Contract
Output lines keep their wording. Branch names in them, and setup's proposed `base` and `live`, may change.
## Test plan
Journey base-name (`test/install/base-name.test.js`), temp repositories, no network. Rows without `origin/HEAD` delete it after the fetch and assert it is absent (git 2.54 writes it on a plain fetch).

| Case | `init.defaultBranch` | Expected (`analyse` base/live where paired) |
|---|---|---|
| unborn `master` | `main` | `master`, `master`/`master` |
| unborn `main`, fetched origin has only `master` | `main` | `master`, `master`/`master` |
| default `trunk` (`origin/HEAD`) | `main` | `trunk`/`trunk` |
| default `develop`, `main` exists | `main` | `develop`/`main` |
| default `dev`, `main` exists | `main` | `dev`/`main`, as today |
| work branch, local `main`, no remote | `master` | `main` |
| fetched both, on a work branch | `trunk` | `main` |
| fetched both, `master` checked out | `trunk` | `master`, `master`/`main` |
| after a rename: `origin/HEAD` still `master`, `main` fetched | `main` | `master`, `master`/`main` |
| `origin/HEAD` names a pruned `master`, `main` fetched | `master` | `main`, `main`/`main` |
| single-branch clone of a work branch | `master` | `main`, `main`/`main` |
| `main` only on origin (single-branch clone of `develop`) | `master` | `develop`/`main`, saved as protected |
| every row: a `main` or `master` on origin or local that was proposed for protection before stays proposed | | holds |
| hand-added remote, fetched `origin/main`, on a work branch | `master` | `main` |
| no `main` or `master` anywhere, on a work branch | `master` | `master` |
| `origin/HEAD` names `release/2`, `origin/main` fetched | `master` | `release/2` |
| config `branches.base: dev`, on `main` | `master` | `repoState` says `dev` |
## Critique
Critic: spec-reviewer 26-12 at 55ae4ac68, 5 findings.
- 1: a new list in `analyse` would unprotect a real `master` → Spec value 3
- 2: two resolvers disagree about the real main branch → owner: setup proposes origin's own default branch (recommended, unattended 26-12)
- 3: a work branch with a local `main` was still told `master` → Spec value 1
- 4: with both fetched, git's setting could name a branch nobody has → Spec value 1
- 5: tests with a hand-added remote could pass without the fix → Spec value 1 (the rows delete `origin/HEAD` first)
Owner: recommended answers, unattended 26-12, values 0764a34c, main 6aaca17f6
## Status
26-12: written, critic taken; nothing built; tests first: this branch's `Tests first:` commit. Open questions: none (value 4 goes in the return report).
