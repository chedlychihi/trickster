<!-- template: spec v4 -->
# A code map agents ask: who uses a part, what a change touches, what exists already (story #314)

Feature: one command answers three questions about a project's own code, read fresh from the files each time. Specs, tests, builds and cards ask it instead of guessing.
  It also answers the "detect" and "use" halves of #695; what is left of #695 is the proposal to merge copies, its own story after this one.
Goal: the owner, 12-12: trickster has its own code map and works with it; graphify goes. Today `reuse-first` says "search its words", and nothing tells a spec who else uses a function.
  Measured 13-12 on this repository, JavaScript only: a map of all 952 files is built in 0.35 s. A search by words found neither `esc` (`scripts/dashboard/html.js`) for "escape html" nor `copyTree` for "copy folder"; a list of
  the 326 parts used by 3 files or more holds both (place 2 and place 246), in 28 KB, about 7,000 tokens.
Who: the main conversation and the spec, test and builder agents (ask); the owner (gets better specs).
Flow:
  1. A spec starts. The writer runs `trickster map parts <folder>` and reads what exists; the Reuse line names a part or says none fits.
  2. The Touches line is drafted from `trickster map touches <files>`: users, tests, open stories on the same files.
  3. A builder who changes a function runs `trickster map uses <name>` and looks at each caller.
Who can do what: anyone reads the map. Nothing writes it.
Created / changed: nothing is saved.
Ends / cleanup: none to clean.
Settings: none.
Notifications: none of their own.
Reuse: `scan` and `resolve` in `scripts/lanes/import-map.js`, called as they are (the result cache builds its key from them, so they do not move); its `closure` for the tests that reach a file; `scripts/story/overlap.js` for the open
  stories on the same files. New: the reading of names with their comment; none exists (searched `parts`, `exports`, `definitions` under `scripts`).
Not included: the proposal to make one shared part of three copies (#695, after #713's triage list); C#, Java and Go imports (value 5, a follow-up row each); which tests a check may skip (`affected` keeps that gate); drawings of
  the code; a map across repositories.
Open questions: none.

## Use cases

- A spec writer wants to see what exists when a new screen or command is drafted → Spec value 2
- A builder wants every caller when a function's result changes → Spec value 3
- The main conversation wants the files, tests and stories a change meets when a card is written → Spec value 4
- A project in C# wants an answer too when it installs trickster → Spec value 5
- A large project wants an answer and not a hang when an agent asks → Spec value 6
- An agent wants to know the map's limits when a name is reached in an unusual way → Spec value 7
- A project that used graphify wants no broken step when it updates → Spec value 8
- The owner wants one part instead of three copies when the same thing was built again → follow-up #695

## User journeys

First and daily:
- 1. a spec for a new dialog starts 2. `map parts` lists the dialog that exists 3. the Reuse line names it → test: code-map
- 1. a function changes 2. `map uses` lists its callers 3. a new file calls it, not yet added to git 4. the next answer has it → test: code-map
Failure and recovery:
- 1. a file cannot be read 2. the answer comes, with the file named as not read → test: code-map
- 1. the name exists in four files 2. the answer shows the four, each with its own users → test: code-map
Another person or machine:
- 1. a teammate asks on another branch 2. the answer is that branch's, nothing is shared or stale → test: code-map
Leaving and off:
- 1. a project updates that had `graph.afterMerge` on 2. the key is gone, its graphify folder is untouched → test: code-map

## Spec values

1. One command, three questions: `trickster map parts|uses|touches`. It reads the project's files at the moment of the question (`git ls-files -co --exclude-standard`: new files too), so there is nothing to keep, nothing to
   refresh after a merge and no difference between branches. Text by default, `--json` for scripts. It changes nothing.
2. `map parts [<folder>]`: what exists already. One line per named function, class or constant used by 3 files or more, most used first: `<users> <file>:<line> <name>: <first line of its comment>`, without the last piece when it
   has no comment. At most 400 lines, then `<n> more: name a folder`. With a folder: that folder only, its less used parts too. No search by words: the reader judges the list, because a guess by words missed the obvious
   parts (Goal).
3. `map uses <file or name>`: who uses it. Each line says how it is known: `imports` (the file imports it and names it) or `by name` (it only holds the name). Tests apart. A file that passes it on (a re-export) is followed one step,
   so its users count too. A name with several homes is shown once per home.
4. `map touches [<files…>]` (none: the branch's changes): the users of the changed parts, the tests that reach them, and the open stories that declare or change one of these files. It is the draft of a spec's "Files and callers";
   the writer shortens it.
5. Languages: one table. JavaScript and TypeScript, and Python, with their imports (Python: dotted and relative modules, `__init__.py`). C#, Java and Go import a namespace or a folder, not a file: their parts are listed and their
   users found `by name`. Any other language is named: `not read: 214 .rb files`. Documents that name the file are one count, `docs: 6`, never users. No parser, no dependency.
6. Time: 10 seconds for one question. Then it answers with what it read and its first line says `partial: 8,200 of 31,000 files read`. Lock files, minified files and files over 1 MB are left out.
7. Honest answers: each ends with what it cannot see, only the lines that apply: files not read, files that load others by a computed name, helpers that take a path in pieces, a name changed on import, names under 3 letters. A
   question that finds nothing says what it searched.
8. graphify goes: `scripts/install/graph.js`, the key `graph.afterMerge`, `graphify` and `uv` in `claude-tools.js`. A config step removes the key; a project's own `tools.suggested` keeps its names, graphify included, shown as a name
   without an install line. A user's own graphify and its folder are not touched.
9. Who asks, one line in each place: skill `reuse-first` step 1 (`map parts`), the spec's Reuse and Touches lines, the test-writer and the builder (`map uses` before a shared part changes), the design probe's "General form". A
   Reuse line that says "none exists" names the `map parts` folder it read.

## Touches

**Files and callers**: new `scripts/map/read.js` (the table and the reading), `scripts/map/answers.js`, `scripts/map/cli.js`; `bin/trickster.js` (one line). `scripts/lanes/import-map.js` is only called; its other readers (`scripts/lanes/cache.js`,
  `scripts/lanes/check.js`, `scripts/lib/config-router.js`) see no change. `scripts/story/overlap.js` is only called.
  Texts: `skills/reuse-first/SKILL.md`, `rules/feature-spec.md` (at its size limit: a line goes out for each that comes in), `rules/design-probe.md`, `agents/test-writer.md`, `agents/builder.md`.
  Out: `scripts/install/graph.js`, its call in `scripts/ship/merge.js`, the entries in `scripts/claude-tools.js`, the key in `scripts/lib/config-tools.js`, a step in `scripts/lib/migrations.js`, `graph` in `trickster.config.json`, the lines in
  `docs/parity.md` and `docs/specs/switch-part-c.md`, the comments in `scripts/lib/background.js`.
**Old tests**: `test/switch-part-c-start.test.js` (graph after a merge, and this repository's own key), `test/switch-part-c-tools.test.js`, `test/switch-part-c-setup.test.js`, `test/tools/claude-tools.test.js`.
**Lanes**: lib, unit, merge, install, docs; the two new test files go into their lane's command and files.
**Build items**: 5, one part.
**In flight**: #908 changes `config-tools.js` and `claude-tools.js` too; whoever is second takes main in.

## Alternatives and non-goals

graphify: declined by the owner 12-12, an outside tool with its own graph to refresh. A saved map: nothing to gain at 0.35 s, and it can be stale. A real parser per language: exact, but a dependency each. A search by words: tried, see
Goal; by meaning needs a model call for what an agent can read in a list. The copies in the same story: they wait for #713 and need a place to remember a "no"; the map does not.

## Design probe

Uncovered: exact users in C#, Java and Go → follow-up, a row each
General form: one reading, three questions; #695 and the stale-spec check (#894) can ask the same module
Wins: Touches lines stop being guesses; a Reuse line rests on a list, not on a lucky search.
Cost: up to 7,000 tokens for the whole list, about 2,000 for one folder, once per spec; no minutes in CI.
Changeability: questions in `scripts/map/answers.js`, languages in one table.

## Rollout

One config step removes `graph`. One part, one PR.

## Contract

New: `trickster map parts|uses|touches`. Removed: `graph.afterMerge`. Kept: `doctor --audit` and its baseline for copies; the affected-tests choice of a check; the result cache's key.

## Test plan

Journey code-map (`test/journeys/code-map.test.js`, a sample project in JavaScript, Python and C#):
  1. `parts` → the shared function first, with file, line, users and comment; a private one only when its folder is named
  2. `uses` a function → its callers, one through a re-export, tests apart; an untracked new caller is in the next answer
  3. `touches` the branch → users, tests and the open story on the same file
  4. One name in four files, an unreadable file, a computed import, a C# file, a language without a row → shown apart, marked `by name` or named as not read; a document that names the file is not a user
  5. The time limit reached → a partial answer that says so
  6. A config with `graph.afterMerge` → updated without it, the graphify folder untouched
Rules (unit tests): one row per language with its import, definition and comment; on this repository `esc` and `copyTree` are in the list.
First real run: `map touches` for the next three specs here; each user the spec had missed is counted.
Test files: `test/journeys/code-map.test.js`, `test/unit/code-map.test.js`

## Critique

Scope round 12-12: no graphify; trickster's own map; it answers both questions from the start; #314 and #695 thought through together.
Critic: spec-reviewer 13-12 at 81837771, 9 findings
- the result cache reads `scan` too, moving it risks stale greens → Reuse, it stays
- the copy finder knows JavaScript only → Not included, #695
- the copies are a second job with their own state and wait → Not included, #695
- an import is not a file in C#, Java and Go; re-exports and helpers → Spec values 3, 5 and 7
- new files were invisible until added to git → Spec value 1
- documents counted as users → Spec value 5
- `overlap.js` already knows the open stories; two time limits → Reuse, Spec value 6
- the 120-line cap hid `copyTree`; the numbers were not marked as JavaScript → Spec value 2, Goal
- graphify's callers and tests were incomplete → Touches, Spec value 8
Owner: agreed 13-12, values 4350feb8, main 11695b483

## Status

agreed 13-12 by the owner, all values as written. Built (values 1 to 8; the texts of value 9 come after this change).
