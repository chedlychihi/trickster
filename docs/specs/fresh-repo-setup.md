<!-- template: spec v4 -->
# Setup on a fresh repository (#697)

Goal: a new project goes from a plain folder to its first story with no command typed by hand.

## Problem
First trial on an empty repo (`games`, 18-12): setup ends by telling the owner to run a push that trickster itself
refuses to Claude, and does nothing in a folder with no git or no GitHub `origin`.

## Threat model
The gate defends against a sloppy agent, not the owner (trust model of 05-12). The owner's proof for the one push to
the base is the Allow tap on its own verb, `trickster first-push`; an agent's call of it is refused by the command.
Bug classes tested: a push to an origin that has a branch, a push to any ref but the base, the verb run by an agent,
an unreadable origin read as empty, two clones racing for the first push.

## Behaviour
1. **One repo-state check** (`repoState`), read by setup and by doctor. Each state has one action:

   | State | Action |
   |---|---|
   | `no-git` | offer `git init -b <base>`; `<base>` is git's `init.defaultBranch`, else `main`, named in the question, the owner may type another |
   | `no-commit` | the first commit (value 3), part of setup's own yes |
   | `no-origin` | offer `gh repo create <folder name>`, private or public (asked), then `origin` is set |
   | `unsupported-origin` | not a GitHub URL: one line `origin <url> is not on GitHub: trickster supports GitHub only`; the fresh-repo steps stop, the rest of setup runs as today |
   | `unreadable-origin` | `git ls-remote` failed (auth, network): unknown, never empty; one line names the command to retry; stop |
   | `empty-origin` | no branch (tags do not count): the first push (value 4) |
   | `other-branches` | branches but not the base: refused, naming the branches and the two ways on (`branches.base` set to one of them in setup's base question, or the base created on GitHub); stop |
   | `has-base` | as today: a setup branch and one PR |

   Without a config, `<base>` here and in `no-git` follows the branches that exist first: `base-name.md` (#1350).

   A local bare path as `origin` counts as GitHub only when `TRICKSTER_TEST_ORIGIN=1` (journeys); it grants no gate.
2. Each offer takes one yes; a no changes nothing and stops the fresh-repo steps with the command to run by hand.
   Without `gh`, or `gh` not logged in, or the name taken: the `gh repo create` and `git remote add` commands are printed
   and setup continues with the rest.
3. **First commit:** only the files setup wrote (`trickster.config.json`, `.gitignore`, `.claude/settings.json`,
   `CLAUDE.md`, the two playbooks), `git add -- <files>`, subject `Set up trickster`, the owner's git identity. Hooks run
   (secret scan included); a hit stops setup with the hook's lines. `git-guard` allows a commit on the protected base
   only while the base is unborn (no commit yet); every later commit there is refused as today.
4. **First push:** `trickster first-push` re-reads the state right before it pushes and goes on only on
   `empty-origin`; it pushes the base alone with `git push --force-with-lease=refs/heads/<base>: origin
   HEAD:refs/heads/<base>` (creates, never replaces), through the existing pre-push exception (#791). Refused for an
   agent (the same check as `trickster switch`). Setup and update add `ask` rules on the verb (Bash, PowerShell and
   `node … first-push` forms, as for `approve`). A rejected push (a race) prints the remote's line and the state again.
5. After the first push the clone stays on the base; the first story branches off it as usual. No `dev` branch choice.
6. Every step says what it did in one line; a failed step names what to run and stops; a rerun continues from the
   state it finds and never repeats a done step (no second init, commit, repo or push).

## Use cases
- A plain folder becomes a GitHub repository with trickster set up and its base pushed → Spec value 1
- An empty GitHub repository already cloned: only the first push → Spec value 4
- A repository with history: today's setup branch and PR → Spec value 1
- An agent tries the first push itself: refused → Spec value 4

## User journeys
First and daily:
- plain folder: init, commit, repo, push, each with one yes; the next story branches off the base. → test: fresh-repo-setup
Failure and recovery:
- push fails or races: the state and the retry command; a rerun goes on from there. → test: fresh-repo-setup
- `gh` missing or not logged in, origin unreadable, other branches: one line each and the command. → test: fresh-repo-setup
Another person or machine:
- a second clone after the first push sees `has-base` and takes today's path. → test: fresh-repo-setup
Leaving and off:
- every no leaves the folder as it was; nothing to undo. → test: fresh-repo-setup

## Spec values
1. One state check, eight states, one action each. 2. One yes per step; a no changes nothing. 3. The first commit holds
only setup's files; hooks run. 4. The first push creates the base only, by the owner's Allow tap, never for an agent.
5. No `dev` choice. 6. Reruns repeat nothing.

## Touches
**Files and callers:** `scripts/install/setup.js` (calls the state check and the offers), `bin/trickster.js` (verb
`first-push`), new `scripts/install/repo-state.js` (the check), new `scripts/install/first-push.js` (the push),
`scripts/checks/setup.js` (doctor reads the state), `scripts/git-guard.js` (unborn-base commit),
`scripts/install/plugin-settings.js` (ask rules), `skills/setup/SKILL.md`, `skills/setup/reference.md`.
**Old tests:** setup journeys, git-guard tests, plugin-settings tests. **Lanes:** a hook and a gate: risky route.
**Reuse:** `noBranches` (git-guard.js) for the empty read, the agent refusal of `switches.js`, the `ASK` list of
plugin-settings.js. No config format change.

## Alternatives and non-goals
A `--yes` flag: rejected, an agent can pass it. A one-time code: rejected by the owner (19-12). A long-lived `dev`
branch: dropped by the owner (19-12). Non-goals: non-GitHub remotes, migrating an existing repo's history.

## Design probe
Uncovered: none found.
General form: one repo-state check that setup and doctor read.
Wins: a new project reaches its first story with no typed command.
Cost: two small scripts, one verb, one git-guard exception.
Changeability: a new state is one row and one action.

## Rollout
Next trickster version; update adds the new ask rules. No state or config format change.

## Contract
The verb `trickster first-push`; the state names in doctor's output.

## Test plan
Journey fresh-repo-setup (`test/journeys/fresh-repo-setup.test.js`) on temp folders (spaces, non-ASCII letters) with a local bare origin
(`TRICKSTER_TEST_ORIGIN=1`) and a fake `gh`; temp repos set their own git identity. Cases: plain folder end to end;
git without origin (public and private); empty origin pushes once, a rerun pushes nothing; origin with the base takes
the setup branch; other branches refused; tag-only origin counts as empty; unreadable origin stops; declined steps
change nothing; no `gh` prints the commands; failed push then rerun; a race (base created between check and push) is
refused without overwrite; the verb with an agent's payload is refused; a secret in a setup file stops the commit;
git-guard allows the unborn-base commit once and refuses the next.

## Status
18-12: owner Q&A (setup pushes the first commit; plain folder offered init and the GitHub repo).
19-12: spec critic (8 findings) and owner Q&A: Allow tap proof, no `dev` choice, base detected and shown, GitHub only.
19-12: tests first: the commit "Tests first: fresh-repo setup (failing)" on this branch (journey fresh-repo-setup, ask-rule test in setup-install-deny).
A Codex draft (9 of 12 old journeys) is kept in the session scratchpad as a starting point.
