<!-- template: spec v4 -->
# One home for every fact: finished specs fold into living pages (story #906)

Current rule: #1306 replaces the builder, brief and `docs.fold` rules below; `docs/features/board.md` is the first page. Builders update their area's page in the same pull request; no spec is folded in part one.

Feature: a spec lives while its feature is planned and built. Afterwards what is still true moves to the living page of that feature, and the spec file goes. The same pattern holds for trickster itself and
  for the projects it works on.
Goal: the owner, 12-12: no overgrowing docs, no scattered files, a clear pattern for the core, the features and the things trickster builds. Measured 12-12 on this repository: 169 specs, 1.9 MB, about 470,000
  tokens; 39 specs and docs that no other page names; the dashboard alone has 20 specs whose agreed values are 68 KB.
Who: the owner and teammates (look a feature up on one page); agents (get the page of the files they touch); one docs agent on a cheap model (folds, keeps pages true); the main conversation (starts it).
Flow:
  1. A feature is agreed as a spec in `docs/specs/`, as today, and built.
  2. The batch ends. The docs agent reads what was merged, fixes included, brings the pages up to date, folds the finished specs and removes their files, all in one docs PR.
  3. What it cannot settle between a spec, a page and the code comes to the owner as a short list.
  4. A builder's brief names the page of the files on its card.
  5. Somebody doubts a decision: the page says why it is so, and where the whole spec can be read in git.
Who can do what: fold: the docs agent, on its own branch, reviewed like any docs PR. Settle a contradiction: the owner. A builder never edits a page. (replaced by #1306, 26-12: whoever builds the branch writes the page's new line, and a check asks when it was left out)
Created / changed: `docs/features/<page>.md`; spec files removed after their fold.
Ends / cleanup: a spec ends with its fold, its pictures too, except those a page shows; git keeps the originals.
Settings: `work.profiles.<name>.docs.fold` (value 10), next to the size limits of #910.
Notifications: one line at Batch done; the owner's list when there is one.
Reuse: template `module-note` (`scripts/audit/doc-templates.js`, used by no page today); `scripts/checks/docs-impact.js` (which page belongs to a changed file; its map is empty here); `scripts/audit/docs-hygiene.js`
  (dead paths); agent `docs-checker` and skill `docs-check`, whose daily pass exists; the limits of #910. New: the copied-passage check; `scripts/audit/near-copies.js` compares JavaScript functions only.
Not included: size limits and known places (#910); the code map and shared code parts (#695, #314); which rules and skills the light core keeps (#661); the team playbook's content (#893); rewriting rules and
  skills that are right; the changelog.
Open questions: none.

## Use cases

- The owner wants to read how a feature works today when its specs are spread over ten files → Spec value 1
- An agent wants the agreed values of the code it changes when its job starts → Spec value 7
- The owner wants to know why something was decided when they doubt it months later → Spec value 4
- The owner wants a small fix on the page too when it had no spec → Spec value 3
- The owner wants a contradiction shown, not settled by a guess, when two specs disagree → Spec value 5
- A reader of the code wants a reference to lead somewhere when the spec is gone → Spec value 6
- Another open story still builds on the spec when the fold comes → Spec value 3
- A story is reopened when its spec is already folded → Spec value 6
- The owner wants the same text in one place only when a doc is written → Spec value 8
- The owner wants today's 169 specs folded without stopping the work when the pattern starts → Spec value 9
- A project's owner wants the same pattern without a big move when trickster arrives → Spec value 10

## User journeys

First and daily:
- 1. two stories and a fix merge 2. the batch ends 3. the pages say what is true now and the two specs are gone → test: docs-fold
- 1. a builder starts 2. its brief names the pages of its files → test: docs-brief
Failure and recovery:
- 1. a spec and the code disagree 2. that value is not folded and the spec stays 3. the owner answers 4. the next fold finishes it → test: docs-fold
- 1. a story with a folded spec is reopened 2. the gates find its spec in git → test: docs-folded-gates
Another person or machine:
- 1. a teammate's open branch uses a spec 2. the fold leaves that spec → test: docs-fold
Leaving and off:
- 1. the knob is off 2. specs stay, no page is proposed → test: docs-fold-off

## Spec values

1. A living page: `docs/features/<page>.md`, one per thing a person would look up (Board, Runs, Checks, Ship, Merge), so a big area has several. Template `module-note` with three more sections: What it does, Agreed
   values, Settings, Data, Why it is so, Tests, Folded specs. Present tense, what is true on the base branch now. Over 12 KB the docs agent proposes a split; the limit is 15 KB (#910).
2. The page itself says what code it covers, in its second line: `Covers: scripts/ship/, scripts/merge/*.js`. Two pages may cover the same folder. `runtime.docsMap` still works for a project that has it.
3. The docs agent runs at Batch done, and in the daily docs pass when no batch ended that day. It reads every merge since the last merged docs PR of this
   kind, with or without a spec, and updates the pages whose code changed. It folds a spec when its story is merged, no part of it is open, no open story has it as its spec or names it in its text, and no open branch
   changes it. A mention in a code comment keeps nothing. Code that moved under a page before the docs PR merges: the agent looks at that page again. It never delays a merge, a batch or a release. (replaced by #1306, 26-12: whoever builds the branch writes the page's new line in the same pull request; no spec is folded in part one)
4. Kept on the page: each agreed value that is still true, settings, contracts; in "Why it is so" one line per decision with the declined options, the date and the story. Not kept: rounds, critique, test plan,
   use cases, journeys.
5. Every kept value is checked against the code, file and line in the hand-off. Two specs disagree and the code follows one: that one is kept, the other is named in "Why it is so". The code follows neither, or it
   cannot be told: the value goes on the owner's list, at most 10 a PR, and its spec stays until it is answered. Away: the list waits, the rest goes on.
6. "Folded specs" lists `<spec file> (#<id>, #<id>) <commit>`: every story the spec's title names, and the base branch's last commit that holds the file. That line is the only map from old to new: the gates that look a story's spec up (design probe, spec ready, the
   planner, the merge gate) look the story up there on the base branch and read the spec from that commit when its file is gone; a commit this clone does not have is fetched once, then one line names the fix. Old mentions in code and tests are not rewritten. A new mention of a removed
   spec is refused in changed lines only, naming the page; the Folded specs sections, the change files and the changelog are not looked at.
7. A job card's brief has the line `Pages: <files>`, from value 2. The docs-impact line is no longer printed to a builder; it is the docs agent's reading list. (replaced by #1306, 26-12: the line is `Area page: <file>`, one per covering page)
8. A copied passage in changed lines, 3 sentences or 200 characters word for word the same as in another doc, is refused and the other file named. Not looked at: specs, change files, templates, code blocks, tables, a
   project's override of a rule. Before it is switched on, the docs of this repository are measured: at least 8 of 10 hits looked at by hand must be real copies, else the numbers go up.
9. This repository: one PR per page, never two at once, between other work. A spec belongs to the page that covers most of the files in its Touches; a spec without Touches is placed by the docs agent and named in
   the PR. The first page is a trial, the area with the fewest specs and no open story: a dry run first, with its minutes, tokens and contradictions, then the owner reads the page before the second starts.
   `docs/specs/trickster.md` is split over the pages last; a short overview that links the pages remains.
10. `work.profiles.<name>.docs.fold`: `on` (default), `ask` (the docs PR waits for the owner's yes) or `off`. In a project with no page, nothing happens until 5 merged specs exist; then Batch done proposes the
   pages once. A project's own docs are never moved or cut without its owner's yes. (replaced by #1306, 26-12: `docs.fold` drives the area check: `on` refuses, `ask` prints, `off` says nothing)

## Touches

**Files and callers**: part 1 (normal route): new `scripts/docs/pages.js` (pages, Covers, folded specs) and `scripts/docs/fold.js` (what can be folded, with reasons); `scripts/audit/doc-templates.js`,
  `rules/doc-templates.md`; `scripts/lib/config-work.js` (`fold` beside growth and sizes); `scripts/codex/kinds.js` (pages count as prompts, not code).
  Parts 2 and 3 are later stories: their files are under Rollout.
**Old tests**: tests that read a spec file or list the template's sections, found by grep at build time.
**Lanes**: docs, unit, story, codex.
**Build items**: 4 in part 1, 4 in part 2, 2 in part 3, then one docs PR per page. No fold before part 2 is merged.
**In flight**: after #910, #857, #894, #855 and #713; before #695, which reads the pages' Covers lines, and #661.

## Alternatives and non-goals

An archive folder: declined 12-12, nobody keeps one current description. Keeping every spec with an index: declined 12-12, old and new specs can still say different things. One page per area: declined 12-12, the dashboard
does not fit. (replaced by #1306, 26-12: one page an area; over 15 KB it becomes two) The builder updates the page: declined 12-12, parallel builds meet on the same page. (replaced by #1306, 26-12: whoever builds the branch writes the page's new line) All specs in one go: declined 12-12, too big to review. Rewriting every old mention: declined, 176 code files and 419 test
files name a spec, each fold would touch files other work has open. An index command: not needed, the overview links the pages.

## Design probe

Uncovered: a fact that belongs to two pages → it stands on the page that covers its code, the other links it
General form: the page carries its own map (Covers) and its own history (Folded specs), so no second file has to be kept in step
Wins: an agent reads a page of 15 KB where it reads several specs today.
Cost: today's specs once, about 470,000 tokens to read plus the check of each value against the code, perhaps 2 to 3 times that; the trial measures it. Afterwards only what each batch merged.
Changeability: the template is one line in `scripts/audit/doc-templates.js`.

## Rollout

Later parts, each its own story with these files:
  Part 2 (risky route): `scripts/story/specs.js` (the one lookup by story, all its callers go through it); `scripts/story/design-probe.js` (its second read on the base accepts a folded spec); `scripts/story/cards.js`
  (`targetComparison` reads a spec by its path; the file is full, so the read moves to `scripts/docs/pages.js`); `scripts/story/first-use.js`; `scripts/story/cli-cards.js` (the Pages line); `scripts/checks/cheap-gates.js` and
  `scripts/checks/docs-impact.js` (the docs note goes to the docs agent); `rules/feature-spec.md` (over its size limit: at most 400 bytes more), `agents/docs-checker.md`, `skills/docs-check/SKILL.md`, `skills/orchestrate/batch.md`.
  Part 3: new `scripts/audit/doc-copies.js`, `scripts/audit/run.js`, new `scripts/checks/gone-specs.js` (the refused new mention).

The knob is optional, no format step. The fold of this repository starts only when every clone runs a version that finds a folded spec; `minVersion` is raised before the first fold.

## Contract

New: `docs/features/`, the Covers line, the Folded specs section, the brief's Pages line, `work.profiles.<name>.docs.fold`, two refusals (values 6 and 8). Changed: the docs-impact line goes to the docs agent.
Kept: `docs/specs/` for open work, `runtime.docsMap`.

## Test plan

Journey docs-fold (`test/journeys/docs-structure.test.js`):
  1. Two merged stories and a fix → the fold list names both specs, their pages, and the page the fix changed
  2. A spec an open story or an open branch names → not in the list, with the reason
Journey docs-brief (`test/journeys/docs-structure.test.js`):
  1. A card whose files two pages cover → its brief names both
Journey docs-folded-gates (`test/journeys/docs-structure.test.js`):
  1. A story with a folded spec → design probe, spec ready, the planner and the merge gate read it from git
  2. A sub-story of the folded spec, and a branch made before the fold → found too; a folded spec with an old template mark, and a reopened screen story whose card names the spec by its path, pass too
  3. The commit is missing, also in a checkout without history → one clear line, nothing passes by mistake
Journey docs-fold-off (`test/unit/docs-structure.test.js`):
  1. `off` → empty list, nothing proposed; a project with 4 merged specs → nothing proposed
Rules (unit tests): Covers with a folder and a pattern; a new mention of a folded spec refused, an old one not, and the fold's own PR passes; copies across line breaks and Windows line ends; what is not looked at.
First real run: the trial page of value 9.
Test files: `test/journeys/docs-structure.test.js`, `test/unit/docs-structure.test.js`

## Critique

Scope round 12-12: one living page per feature; new growth is refused, what is too big may stay; area by area, one PR each.
Critic: spec-reviewer 12-12 at 333baa65, 8 findings
- rewriting every old mention touches about 600 files → Spec value 6, only new mentions are refused
- pages drift between folds, fixes have no spec → owner: the docs agent after each batch; Spec value 3
- one page does not hold the dashboard, and codex is not the smallest area → owner: several pages per area; Spec value 9, a dry run first
- gates that look a spec up would refuse a folded one → Spec value 6
- the size check exists already → owner: first, as #910
- known places lack real files; `trickster.md` has no page → #910; owner: split over the pages, last
- the copy check would cry wolf → Spec value 8, measured first
- too big for one story → owner: size check first; here two parts; the index command is cut
Critic: spec-reviewer 12-12 at 7b31cdeb, 4 findings
- a spec serves several stories, the line named one → Spec value 6
- the fold's own PR would be refused → Spec value 6
- a clone or checkout may lack the recorded commit → Spec value 6
- "since its last run" and "names it" were open, a comment would keep every spec → Spec value 3
Critic: spec-reviewer 13-12 at fa426ae7, 8 findings
- one function finds specs by story, its callers were listed as separate work → Touches, part 2
- three more places read a spec by its path → Touches, part 2; Test plan, docs-folded-gates 2
- the design probe reads an old-mark spec a second time on the base → Touches, part 2; Test plan, docs-folded-gates 2
- the docs note is printed by cheap-gates.js → Touches, part 2
- homes and the 15 KB limit exist since #910, only `fold` is new → Touches, part 1
- rules/feature-spec.md is over its size limit → Touches, part 2
- docs/features is missing from the prompt folders → Touches, part 1
- part 1 was too big for one card and mixed routes → three parts
A reopened story keeps its built fact, so its folded spec is not called stale: no change needed.
Owner: agreed 12-12, values 38b83023
Checked: 13-12 at main bba534da2, values unchanged; Touches, Test plan and parts corrected against main bba534da

## Status
agreed 12-12; checked against main 13-12, values unchanged. Part 1 tests first: aaa9e3e9. Next: the builder for part 1.
