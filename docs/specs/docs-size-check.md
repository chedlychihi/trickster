<!-- template: spec v4 -->
# Docs stop growing: one size check for every kind of doc, and no doc outside the known places (story #910)

Feature: the check refuses a doc that grows past its limit and a new doc in a place where no docs live. A doc that is already too long may stay, it just may not get longer.
Goal: the owner, 12-12 (#906, docs and rules with one structure): no overgrowing docs, no scattered files; the growth stops first, the pages follow in #906. Measured 12-12: 169 specs, 104 of them new since 01-12,
  50 over 15 KB; 4 of 73 rules, skill files and agents over 6 KB. Today's size check looks at `CLAUDE.md`, `AGENTS.md`, `docs/rules`, `docs/architecture`, `docs/dev`, `.claude/agents` and `.claude/skills` only.
Who: anyone who writes a doc in a branch: agents, the owner, teammates. The check reads, nobody runs anything new.
Flow:
  1. Somebody changes or adds a doc in a branch and runs the check.
  2. Every doc the branch changed is compared with its kind's limit and with its own size on the base branch.
  3. Over the limit and longer than before: refused, with the size, the limit and what to do. Otherwise nothing is said.
Who can do what: the owner changes the limits and the strictness for their clone; CI uses the project's own values.
Created / changed: nothing is written; there is no new baseline file.
Ends / cleanup: none.
Settings: `work.profiles.<name>.docs` (value 5), `docs.homes` (value 4).
Notifications: the refusal in the check only.
Reuse: `docSize` in `scripts/audit/doc-sizes.js` (bytes with Unix line ends), `scanBase` and `baseRef` as `scripts/checks/cheap-gates.js` uses them (the fresh remote base, so a stale local main blames nobody), the profile reader the other gates use. The ratchet with its
  baseline and the 800 line limit in `scripts/audit/doc-lines.js` stay as they are for the places they cover.
Not included: folding specs into pages, copied passages and references to removed specs (#906); shortening any doc that is too long today; the changelog.
Open questions: none.

## Use cases

- The owner wants docs to stop growing when ten stories a day merge → Spec value 1
- An agent wants to add its critique and status to a long spec when the spec is agreed → Spec value 2
- A project's owner wants no red check for old long docs when trickster is updated → Spec value 1
- A teammate wants to know where a text belongs when they write a new doc → Spec value 4
- The owner wants a looser check for a while when a big doc is being moved → Spec value 5

## User journeys

First and daily:
- 1. a branch adds a short doc 2. the check says nothing → test: docs-growth
Failure and recovery:
- 1. a spec grows past 15 KB 2. the check refuses it and says by how much 3. it is shortened and passes → test: docs-growth
- 1. a new doc lies in a folder without docs 2. refused, the known places are named 3. it is moved and passes → test: docs-homes
Another person or machine:
- 1. a teammate's older branch has a long spec 2. it passes as long as they do not lengthen it → test: docs-growth
Leaving and off:
- 1. the knob is `off` 2. nothing is refused → test: docs-growth-off

## Spec values

1. A doc the branch changed is refused when it is over its kind's limit and more than 400 bytes longer than on the merge base with the base branch (a typo or one new line is never refused). A moved doc is compared with its old file. A doc that is new in the branch
   is refused when it is over the limit. A doc the branch did not change is never judged.
2. Limits: a spec 15 KB, a rule 6 KB, a skill file 6 KB, an agent 6 KB, any other doc 15 KB; `CLAUDE.md` keeps its 8 KB. In a spec, the sections `## Critique` and `## Status` and the `Owner:` line are not counted, neither now nor on the base.
   Not judged: the changelog, `docs/changes/`, `LICENSE`, files under a test folder.
3. The refusal is one line per doc: `<file>: <size> KB, limit <limit> KB, <n> KB longer than on <base>: shorten it or move a part to its own file`.
4. A new `.md` is refused outside the known places, and the line names them. Known places, each with everything below it: the folders in `docs.homes`; without that key, every top folder, and every folder directly in `docs/`, that holds a tracked `.md` on the merge base, plus `docs/specs`,
   `docs/rules`, `docs/changes`, `docs/features`, `docs/templates`. A `README.md` is fine anywhere; a project without any docs is never refused. This repository sets `docs.homes`: `docs/specs`, `docs/features`, `docs/rules`, `docs/changes`, `docs/references`, `docs/templates`, `rules`, `skills`, `agents`.
5. `work.profiles.<name>.docs`: `{ growth: "block" | "warn" | "off", sizes: { spec, rule, skill, agent, doc } }` in KB, default `block` and the limits of value 2. `warn` prints the same lines and passes.
   The project's values stand in `trickster.config.json`, and CI uses them with the project's default profile.
6. It runs with the other cheap checks, in the local check and in CI. Without a merge base (a checkout without history) it passes with one line: the size check did not run, and the command that fetches the history.

## Touches

**Files and callers**: new `scripts/checks/doc-growth.js`; `scripts/checks/cheap-gates.js` (the list of cheap checks); `scripts/lib/config.js` (`docs.homes`), `scripts/lib/config-work.js` (the knob);
  `trickster.config.json` (this repository's homes); `rules/doc-templates.md` (its Sizes part), `docs/checks.md`.
**Old tests**: the tests that list the profile's keys and the cheap checks, found by grep at build time.
**Lanes**: unit, docs, lib.
**Build items**: 3.
**In flight**: after #857 (spec ready).

## Alternatives and non-goals

More places in today's ratchet: declined, a file without a baseline number is refused when it is over 15 KB, so every project with long docs would be red after the update, and 50 numbers would have to be kept by hand here.
Refusing every doc over its limit: declined by the owner 12-12, long docs would stop other work. Warnings only: declined by the owner 12-12, that is how docs overgrow.

## Design probe

Uncovered: a doc that grows a little in many branches at once → each is judged against its own merge base; the next change of that doc is refused
General form: one table of kinds with a pattern and a limit
Wins: no doc over its limit gets longer again, in any project, without a file to maintain.
Cost: one git call for the changed files and one per changed doc over its limit.
Changeability: a kind or a limit is one line in the table.

## Rollout

Both keys are optional, no format step. No project turns red by updating.

## Contract

New: the two refusals, `docs.homes`, `work.profiles.<name>.docs`. Kept: the ratchet, the 800 line limit, `doctor --audit`.

## Test plan

Journey docs-growth (`test/unit/doc-growth.test.js`):
  1. A long spec made longer → refused with both numbers; shorter, the same or 400 bytes more → passes
  2. The local main is old, and main's own growth came in by a merge → nothing said
  3. A long spec gets critique, owner and status lines → passes
  4. A new spec over the limit → refused; moved and not longer → passes
  5. A long spec the branch did not touch → nothing said
Journey docs-homes (`test/unit/doc-growth.test.js`):
  1. A new doc in a folder without docs → refused, the places named; with `docs.homes` → only those count; a new skill's folder under `skills` → passes
  2. A `README.md` anywhere, and the first doc of a project without docs → pass
Journey docs-growth-off (`test/unit/doc-growth.test.js`):
  1. `warn` prints and passes, `off` says nothing; no merge base → one line, passes
Rules (unit tests): Windows line ends count as one byte; each kind's limit; a file name with a space and an accent.
Test files: `test/unit/doc-growth.test.js`

## Critique

Scope round 12-12 (with #906): new growth is refused, what is too long may stay.
Critic: spec-reviewer 12-12 on the #906 draft at 333baa65, 8 findings; about this part:
- the size check exists and only lacks places, ship it first → owner: yes, as this story
- "only shrink" refuses the critique and status lines every spec gets → Spec value 2
- the known places lack real files and a project cannot name its own → Spec value 4
Critic: spec-reviewer 12-12 at f5855249, 4 findings
- a stale main or a moved file would refuse honest work → Reuse, Spec value 1
- one letter more would be refused, and the critique counted on one side only → Spec values 1 and 2
- a new skill's folder would be refused → Spec value 4
- CI has no profile of its own: the project's profile values are in the committed config, now said → Spec value 5

## Status
draft 12-12, both critic reads folded in. Next: the owner's yes, then the test-writer after #857 is on main.
