<!-- template: spec v4 -->
# A code map agents ask: who uses a part, what a change touches, what exists already (story #314, with #695)

Feature: one command answers three questions about a project's own code, read fresh from the files each time. Specs, tests, builds and the overlap check ask it instead of guessing, and a part that
  was copied is proposed as one shared part.
Goal: the owner, 12-12: trickster has its own code map and works with it; graphify goes. Today `reuse-first` says "search its words", and nothing tells a spec who else uses a function.
  Measured 13-12 on this repository: a map of all 952 JavaScript files is built in 0.35 s. A search by words found neither `esc` for "escape html" nor `copyTree` for "copy folder"; a list of the 326
  parts used by 3 files or more holds both, in 28 KB.
Who: the main conversation and the spec, test and builder agents (ask); the owner (gets better specs, and a proposal when something exists three times).
Flow:
  1. A spec starts. The writer runs `trickster map parts <folder>` and reads what exists; the Reuse line names a part or says none fits.
  2. The Touches line is drafted from `trickster map touches <files>`: users, tests, open stories on the same files.
  3. A builder who changes a function runs `trickster map uses <name>` and looks at each caller.
  4. Batch done compares the code for copies; a thing that exists three times is proposed as one step of work.
Who can do what: anyone reads the map. Nothing writes it. Only the owner accepts a proposal.
Created / changed: nothing is saved; a proposal is an entry in the triage list (#713).
Ends / cleanup: none to clean.
Settings: `map.files` (value 6); `work.profiles.<name>.sharedParts` (value 7).
Notifications: none of their own.
Reuse: `scan` and `resolve` in `scripts/lanes/import-map.js` (who imports whom), `tokenize` and the similarity in `scripts/audit/near-copies.js`, the Touches of open stories in `scripts/story/specs.js`, the triage list of #713. New: the
  reading of names and their comment; none exists (searched `parts`, `exports`, `definitions` under `scripts`).
Not included: which tests a check may skip (`import-map.js` `affected` keeps that gate, its rules unchanged); drawings of the code; changing code by itself; calls that only happen at run time; a map across repositories.
Open questions: none for the draft; the owner's second round decides values 2, 5 and 7.

## Use cases

- A spec writer wants to see what exists when a new screen or command is drafted → Spec value 2
- A builder wants every caller when a function's result changes → Spec value 3
- The main conversation wants the files, tests and stories a change meets when a card is written → Spec value 4
- The owner wants one part instead of three copies when the same thing was built again → Spec value 7
- A project in Python or C# wants answers too when it installs trickster → Spec value 5
- A project with a million lines wants an answer in seconds when an agent asks → Spec value 6
- An agent wants to know the map's limits when a name is built at run time → Spec value 8
- A project that used graphify wants no broken step when it updates → Spec value 9

## User journeys

First and daily:
- 1. a spec for a new dialog starts 2. `map parts` lists the dialog that exists 3. the Reuse line names it → test: code-map
- 1. a function changes 2. `map uses` lists its callers 3. a file is edited 4. the next question sees the edit → test: code-map
Failure and recovery:
- 1. a file cannot be read or parsed 2. the answer comes, with the file named as not read → test: code-map
- 1. the name exists in four files 2. the answer shows the four, each with its own users → test: code-map
Another person or machine:
- 1. a teammate asks on another branch 2. the answer is that branch's, nothing is shared or stale → test: code-map
Leaving and off:
- 1. `sharedParts` is off 2. the questions still work, nothing is proposed → test: shared-parts

## Spec values

1. One command, three questions: `trickster map parts|uses|touches`. It reads the project's tracked files at the moment of the question, so there is no file to keep, no refresh after a merge and no difference between branches.
   Text output by default, `--json` for scripts. It changes nothing.
2. `map parts [<folder>] [--from <n>]`: what exists already. One line per named function, class or constant used by 3 files or more (`--from`), most used first: `<users> <file>:<line> <name>: <first line of its comment>`. At most
   120 lines, then `<n> more: name a folder`. No search by words: the reader judges the list, because a guess by words missed the obvious parts (Goal). `<folder>` also lists its own parts used by fewer files.
3. `map uses <file or name>`: who uses it. The files that import it and name it, tests apart, then the files that reach it through one more step, counted. A name with several homes is shown once per home.
4. `map touches <files…>` (none: the branch's changes): the users of the changed parts, the tests that reach them, and the open stories whose Touches name one of these files. Its output is the draft of a spec's
   "Files and callers"; a human or agent shortens it.
5. Languages: one table, a row per language: file endings, how an import looks, how a definition looks, how a comment looks. Rows at the start: JavaScript and TypeScript, Python, C#, Java, Go. Another text file
   counts as a user when it holds the file's path. A language without a row is named: `not read: 214 .rb files`. No parser and no dependency.
6. Size: `git ls-files` and `map.files` (globs, default everything tracked but lock files, minified and over 1 MB). Over 10 seconds it answers with what it read and says how much is missing.
7. Copies: at Batch done the functions changed in the batch are compared with the rest (`near-copies.js`: 15 lines or more, 85% alike, now for every language of value 5). Two alike: one line in the report. Three or more, or the
   same copy twice in the retro: one proposal in the triage list, `one shared part for <n> copies: <files>`, as a step or a small story, only on the owner's yes. At most 2 a batch. `none: <why>` is remembered, the same
   group is not proposed again. `work.profiles.<name>.sharedParts`: `propose` (default), `report` or `off`.
8. Honest answers: each ends with what it cannot see: files not read, files that load others by a computed name, names that are too common (under 3 letters). A question that finds nothing says what it searched.
9. graphify goes: `scripts/install/graph.js`, the key `graph.afterMerge` (a config step removes it), its line in the welcome hook and in `claude-tools.js`. A user's own graphify and its folder are not touched.
10. Who asks, one line in each place: skill `reuse-first` step 1 (`map parts`), the spec's Reuse and Touches lines (`rules/feature-spec.md`), `agents/test-writer.md` and `agents/builder.md` (`map uses` before a shared part changes), the
    design probe's "General form". A Reuse line that says "none exists" names the `map parts` folder it read.

## Touches

**Files and callers**: part 1: new `scripts/map/read.js` (the table and the reading), `scripts/map/answers.js`, `scripts/map/cli.js`; `bin/trickster.js` (one line); `scripts/lanes/import-map.js` (its `scan` moves to the table, `affected` answers the same);
  `skills/reuse-first/SKILL.md`, `rules/feature-spec.md`, `rules/design-probe.md`, `agents/test-writer.md`, `agents/builder.md`; out: `scripts/install/graph.js` with its call in `scripts/ship/merge.js`, `scripts/lib/config-tools.js`, `scripts/lib/migrations.js`.
  Part 2: `scripts/audit/near-copies.js`, the proposal at Batch done (`scripts/story/cli-cards.js`), `scripts/lib/config-work.js`.
**Old tests**: those of `import-map.js` (kept as they are: the gate must answer the same), of `graph.js` (removed with it), of `near-copies.js`, of the config steps.
**Lanes**: lib, unit, merge, story, docs.
**Build items**: 5 in part 1, 3 in part 2.
**In flight**: after #713 (the triage list) for part 2; #908 changes `config-tools.js` and `claude-tools.js` too, whoever is second takes main in.

## Alternatives and non-goals

graphify: declined by the owner 12-12, an outside tool with its own graph to refresh. A saved map: nothing to gain at 0.35 s, and it can be stale. A real parser per language: exact, but a dependency each. A search by words or by
meaning: tried, see Goal; by meaning needs a model call for what an agent can read in a list. Two commands, one per story: the same reading twice.

## Design probe

Uncovered: a project in a language without a row → Spec value 5
General form: the language table serves the map, the test selection and the copies; the next language is one row
Wins: Touches lines stop being guesses; the stale-spec check (#894) and the overlap check compare real users.
Cost: about 2,000 tokens for one folder's list, once per spec; no minutes in CI.
Changeability: questions in `scripts/map/answers.js`, languages in one table.

## Rollout

One config step removes `graph`. Part 1 first. The probe script of 13-12 becomes the first version of `read.js`.

## Contract

New: `trickster map parts|uses|touches`, `map.files`, `sharedParts`. Removed: `graph.afterMerge`. Kept: `doctor --audit` and its baseline for copies; the affected-tests choice of a check.

## Test plan

Journey code-map (`test/journeys/code-map.test.js`, a sample project in JavaScript and Python):
  1. `parts` of a folder → the shared function first, with file, line, users and comment; a private one only when its folder is named
  2. `uses` a function → its callers and tests; after an edit the next answer has the new caller, with nothing saved in between
  3. `touches` the branch → users, tests and the open story on the same file
  4. One name in four files, an unreadable file, a computed import, a language without a row → shown apart, named as not read
Journey shared-parts (`test/journeys/shared-parts.test.js`):
  1. Three copies in one batch → one proposal; declined → not again; two copies → one line
  2. `report` and `off` → no proposal
Rules (unit tests): one row per language with its import, definition and comment; the 120 lines and the count of the rest; the time limit; `affected` picks the same tests as before for this repository's last 20 merges.
First real run: `map parts scripts/lib` and `map touches` for the next three specs here; each user the spec missed is counted.
Test files: `test/journeys/code-map.test.js`, `test/journeys/shared-parts.test.js`, `test/unit/code-map.test.js`

## Critique

Scope round 12-12: no graphify; trickster's own map; it answers both questions from the start; #314 and #695 in one spec.

## Status
draft 1 of 13-12. Next: the critic, then the owner's second round.
