<!-- template: spec v4 -->
# Base branch name from the branches that exist (#1350)
Feature: base branch name
Goal: setup and its messages name the project's real main branch.
Concepts: problem convention-based default detection; code shared resolver (`repo-state.js:defaultBase`)
Use case: a new folder, or a clone whose remote was added by hand, is on `main` but is told `master`.
## Use cases
- An owner runs setup without `refs/remotes/origin/HEAD` and sees the branch that exists → Spec value 1
## User journeys
First and daily:
- 1. run setup in a hand-connected or new project 2. the named base is the real one → test: base-name
Failure and recovery: none: two candidates or none give today's answer
Another person or machine: none: same as First and daily above
Leaving and off: none: a read only, nothing is created
## Spec values
1. Order: `origin/HEAD`; else the one of fetched `origin/main`, `origin/master`; else, with neither fetched, the checked-out branch if `main` or `master` (also unborn); else `init.defaultBranch`, else `main`. Both fetched: the last step.
2. No network. The config's `branches.base` always wins.
3. Setup never proposes `main` for a project whose checked-out branch is an unborn `master`.
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | which branch is the base | 1. `defaultBase` order (value 1). 2. `analyse.js:branchNames` also counts an unborn checked-out `main`/`master` (value 3) |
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
- **Protected branches:** they come from the config's `live` and `base`, which setup proposes from `analyse` (`setup.js:detect`), not from `defaultBase`. Today `analyse` says `main` on an unborn `master` (read, not tried), so the real main branch would be unprotected: item 2 closes that. `analyse` also feeds `takeover/remote.js:mainBranch` (same gain).
- **Not callers:** `lib/config-base.js`, `git-guard.js:wayOut`, `hooks/pinned.js` read `origin/HEAD` themselves.
- **Gone or changed:** changed `defaultBase` order (A); changed `branchNames` (A).
- **Old tests:** keep `test/story/first-hour.test.js` (`origin/HEAD` first) and `test/install/fresh-repo-setup.test.js`.
- **Older spec:** `fresh-repo-setup.md`, repo-state table, points here (done with this spec).
- **Reuse:** extends `defaultBase` and `branchNames`. **Lanes, in flight:** not checked. **Build items:** 2.
## Alternatives and non-goals
`git ls-remote --symref` for origin's default: rejected, network. `dev` as a candidate: rejected, it is never guessed to be origin's default. Non-goals: setting `origin/HEAD`; other names such as `trunk`.
## Design probe
Uncovered: a main branch of another name without `origin/HEAD` → Not included
General form: one resolver, already shared by the callers above.
Wins: a right name with no typed command.
Cost: two or three local git reads.
Changeability: the candidate names are one list in `defaultBase`.
Loop: none: a read at each call, nothing stays open.
## Rollout
Next version; no config or state change. Undo: revert.
## Contract
Output lines keep their wording; only the branch name in them changes.
## Test plan
Journey base-name (`test/install/base-name.test.js`), temp repositories, no network:
| Case | `init.defaultBranch` | Expected |
|---|---|---|
| unborn `main` | `master` | `main` |
| unborn `master` | `main` | `master`, and `analyse` gives base and live `master` |
| hand-added remote, fetched `origin/main`, on a work branch | `master` | `main` |
| fetched `origin/master` only, on a local `main` | `main` | `master` |
| fetched both, no `origin/HEAD` | `trunk` | `trunk` |
| remote not fetched, on a work branch | `master` | `master` |
| `origin/HEAD` names `release/2`, `origin/main` fetched | `master` | `release/2` |
| config `branches.base: dev`, on `main` | `master` | `repoState` says `dev` |
## Status
26-12: written from the story and the code; nothing built. Open questions: none.
