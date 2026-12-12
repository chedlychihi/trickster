<!-- template: spec v4 -->
# One home for every fact: specs fold into living pages, docs stop growing (story #906)

Feature: a spec lives only while its feature is planned and built; afterwards what is still true moves into one living page per feature area and the spec file goes. The check
  refuses new growth, copied passages and stray files. The same pattern holds for trickster itself and for the projects it works on.
Goal: the owner, 12-12: no overgrowing docs, no scattered files, a clear pattern for the core, the features and the things trickster builds. Measured 12-12 on this repository: 169 specs,
  1.9 MB, about 470,000 tokens, 104 of them new since 01-12; 39 specs and docs that no other page names; rules, skills and agents together about 50,000 tokens with few repeats.
Who: the owner and teammates (read one page per feature); agents (get the page of the files they touch); the main conversation (starts the folding); one cheap docs agent (folds).
Flow:
  1. A feature is agreed as a spec in `docs/specs/`, as today.
  2. Its story merges. At Batch done the docs agent folds the specs of the merged stories into their areas' pages, in one docs PR, and removes the spec files.
  3. A contradiction between a page, a spec and the code that the agent cannot settle comes to the owner in one short list.
  4. Somebody changes code of an area. The check says when its page was not looked at; the builder's brief names that page from the start.
  5. Somebody writes a doc too long, a copied passage or a file outside the pattern. The check refuses it and names the right home.
Who can do what: fold: the docs agent, on its own branch, reviewed like any docs PR. Settle a contradiction: the owner. Raise a size limit: by hand in the PR with its reason, as today.
Created / changed: `docs/features/<area>.md` pages; spec files removed after the fold; on the story the commit that holds its spec.
Ends / cleanup: a spec ends with its fold; its pictures go too, except the ones a page shows; git and the story keep the original.
Settings: `runtime.docsMap` (exists: code folder to page), `docs.sizes` (value 7), `work.profiles.<name>.docs` (value 11).
Notifications: none of their own; one line at Batch done, the refusals in the check.
Reuse: `scripts/audit/doc-sizes.js` (the ratchet; it looks at 7 places today and at none of `docs/specs`, `rules`, `skills`, `agents`), `scripts/audit/doc-templates.js` (`module-note`, the page's
  template, used by no page today), `scripts/checks/docs-impact.js` with `runtime.docsMap` (empty in this repository), `scripts/audit/docs-hygiene.js` (dead paths), agent `docs-checker`, skill `docs-check`.
  New: the copied-passage check for docs; `scripts/audit/near-copies.js` compares JavaScript functions only.
Not included: the code map and shared code parts (#695, #314); which rules and skills the light core keeps (#661); the content of the team playbook (#893); rewriting rules and skills that are right;
  the changelog, which keeps its change files and collects them at release.
Open questions: value 3 (when a spec is folded), value 4 (what is kept of a spec), value 8 (the areas of this repository).

## Use cases

- The owner wants to read how a feature works today when its specs are spread over ten files → Spec value 1
- An agent wants the agreed values of the code it changes when its job starts → Spec value 6
- The owner wants to know why something was decided when they doubt it months later → Spec value 4
- The owner wants no second description of the same fact when a doc is written → Spec value 9
- The owner wants docs to stop growing when ten stories a day merge → Spec value 7
- The owner wants a contradiction shown, not settled by a guess, when two specs disagree → Spec value 5
- A teammate wants to know where a new text belongs when they write one → Spec value 2
- A reader of the code wants the reference in a comment to lead somewhere when the spec is gone → Spec value 10
- The owner wants today's 169 specs folded without stopping the work when the pattern starts → Spec value 8
- A project's owner wants the same pattern without a big move when trickster arrives → Spec value 11
- Another open story still builds on the spec when the fold comes → Spec value 3

## User journeys

First and daily:
- 1. a story merges 2. the batch ends 3. its values stand on the area's page and the spec file is gone → test: docs-fold
- 1. a builder starts 2. its brief names one page 3. it reads no old spec → test: docs-brief
Failure and recovery:
- 1. a spec and the code disagree 2. the fold of that value stops 3. the owner's list names both → test: docs-fold
- 1. a doc grows past its limit 2. the check refuses and names what to do 3. the shorter text passes → test: docs-limits
Another person or machine:
- 1. a teammate's open branch uses a spec 2. the fold leaves that spec → test: docs-fold
Leaving and off:
- 1. the knob is off 2. specs stay, nothing is refused → test: docs-off

## Spec values

1. A living page: `docs/features/<area>.md`, template `module-note` with two more sections: What it does, Agreed values, Settings, Data, Why it is so, Tests. Present tense, what is true on main
   now. At most 15 KB; a page over it is split into `<area>-<part>.md`, each in `runtime.docsMap`.
2. One home per kind: what is planned, `docs/specs/`; what is true, `docs/features/`; how people and agents work, `rules/`, with the project's own in `docs/rules/`; the steps of a task, `skills/`; a role,
   `agents/`; what changed for users, `docs/changes/` and the changelog. The others link to the home. A new `.md` outside these and the project's own listed places is refused with the home named.
3. A spec is folded at Batch done, all merged stories of the batch in one docs PR. Not folded yet: a spec with an open part, or one that an open story or an open branch names. The fold never
   delays a merge, a batch or a release.
4. Kept on the page: each agreed value that is still true, settings, contracts, and in "Why it is so" one line per decision with the declined options, the date and the story. Not kept: rounds, critique, test
   plan, use cases, journeys. The story records the last commit that holds its spec, and `trickster story show` prints how to read it.
5. Every kept value is checked against the code (file:line in the hand-off). Spec and code agree: kept. Two specs disagree and the code follows one: that one is kept, the other goes to "Why it is so". The code
   follows neither, or it cannot be told: the value goes on the owner's list, at most 10 a PR, and its spec stays until it is answered.
6. A job card's brief names the pages of its files through `runtime.docsMap`. A change in an area whose page was not touched prints the docs-impact line, as today.
7. Sizes, as a ratchet: a file at or under its limit may grow to it; a file over it today may stay and only shrink. Limits: a spec 15 KB, a page 15 KB, a rule 6 KB, a skill or agent file 6 KB, CLAUDE.md 8 KB;
   a project changes them in `docs.sizes`. The refusal names the limit, the size and the place the text could move to.
8. This repository: the 169 specs are folded area by area, one PR each, between other work, never two at once: story list, ship and merge, checks and CI, dashboard, hooks and safety, install and update, codex,
   modes and profiles, agents and skills, config and shared code. The first one is codex, the smallest, as the trial: the owner reads its page before the second starts.
9. A copied passage: two sentences or 120 characters, word for word the same as in another doc, is refused in changed lines only, naming the other file. Not counted: frontmatter, templates, code blocks,
   tables of commands and an override of a rule.
10. References: the fold changes every mention of the removed spec in code, tests and docs to the page in the same PR. A value keeps its name on the page, `(#857.6)`, so `docs/specs/spec-ready.md, value 6`
   becomes `docs/features/stories.md #857.6`. The check refuses a reference to a spec that is gone.
11. `work.profiles.<name>.docs`: `block` (default), `warn` or `off`. In a project with no `docs/features/` nothing changes until its first spec is merged; then the Batch done question proposes the areas once.
   A project's existing docs are never moved or cut without its owner's yes.
12. `trickster docs` prints the index: a line per page, rule and open spec with its title and size, read from the files. There is no index file to keep current.

## Touches

**Files and callers**: `scripts/audit/doc-sizes.js` (limits by kind, places), `scripts/audit/doc-templates.js`, `scripts/audit/docs-hygiene.js` (gone specs, stray files), new `scripts/audit/doc-copies.js`,
  `scripts/audit/run.js`, `scripts/audit/baseline.js`; `scripts/checks/docs-impact.js`; `scripts/checks/specs-done.js` and `scripts/story/specs.js`, `scripts/story/design-probe.js`, `scripts/story/cloud.js`,
  `scripts/codex/kinds.js`, `scripts/checks/cheap-gates.js` (they read `docs/specs`); `scripts/story/cards.js` (the brief's page line); `scripts/story/cli-cards.js` (Batch done); new `scripts/docs-cli.js` (index,
  `docs fold --list`); `scripts/lib/config.js`, `scripts/lib/config-work.js`; `rules/doc-templates.md`, `rules/feature-spec.md`, `agents/docs-checker.md`, `skills/docs-check/SKILL.md`, `skills/orchestrate/batch.md`.
**Old tests**: `test/phase4-tests-first.test.js` (sizes), `test/audit-smells.test.js` (hygiene); 11 test files that read a spec file, found by grep at build time.
**Lanes**: docs, unit, story, lib.
**Build items**: 7, then one docs PR per area.
**In flight**: after #857, #894, #855 and #713 (specs, cards, Batch done); before #695 and #661.

## Alternatives and non-goals

An archive folder: declined 12-12, nobody keeps one current description. Keeping every spec with an index: declined 12-12, old and new specs can still say different things. Warnings only: declined 12-12, that is how
docs overgrow. Refusing everything over a limit: declined 12-12, 61 long specs would stop other work. All specs in one go: declined 12-12, too big to review. Folding in the feature's own PR: parallel PRs would
meet on the same page, and the builder would write docs while its values can still change.

## Design probe

Uncovered: a fact that belongs to two areas → Spec value 2
General form: `runtime.docsMap` is the one map from code to its page; the brief, the docs-impact line and the fold read it
Wins: an agent reads one page of 15 KB where it reads several specs today; a doubt is answered by "Why it is so".
Cost: the fold of today's specs reads about 470,000 tokens once, on a cheap model, spread over ten PRs; afterwards only each batch's specs.
Changeability: limits, kinds and homes are one table in `scripts/audit/doc-sizes.js`.

## Rollout

Optional config keys, no format step. The limits start with today's sizes as the baseline, so no open branch turns red. An older pinned copy ignores the new keys.

## Contract

New: `trickster docs`, `trickster docs fold --list`, `docs.sizes`, `work.profiles.<name>.docs`, the brief's `Pages:` line, the refusals of values 2, 7, 9 and 10. Changed: `doctor --audit` covers more places.
Kept: `docs/specs/` for open work, the templates, `runtime.docsMap`.

## Test plan

Journey docs-fold (`test/journeys/docs-structure.test.js`):
  1. A batch with two merged stories → `docs fold --list` names their specs and their pages
  2. A spec an open story or branch names → not in the list, with the reason
  3. A folded spec is gone but still referenced → refused, the reference named
Journey docs-brief (`test/journeys/docs-structure.test.js`):
  1. A card whose files lie in a mapped folder → its brief names the page
Journey docs-limits (`test/unit/docs-structure.test.js`):
  1. A new doc over its limit, an old one that grew, a copied passage, a stray file → each refused with its home or limit
  2. An old one over its limit and unchanged or shorter → passes
Journey docs-off (`test/unit/docs-structure.test.js`):
  1. `off` and `warn` → nothing refused
Rules (unit tests): the size table by kind; copies across line breaks and CRLF; what is not counted; the index on an empty project; a page split in two parts in the map.
First real run: the codex area of this repository, read by the owner.
Test files: `test/journeys/docs-structure.test.js`, `test/unit/docs-structure.test.js`

## Critique

Scope round 12-12: one living page per feature; new growth is refused, what is too big may stay and only shrink; area by area, one PR each.

## Status
draft 12-12. Next: the critic, then the Q&A round.
