<!-- template: spec -->
# Take over: how it is built (#1212)

Belongs to `take-over.md`; its tables are in `take-over-data.md`.

## Rules for the builder

They fill gaps of `take-over.md`; where the two differ, this file decides.

### What "done" means (`do` has only these words; compared with the merge base of the fetched main branch)
| `do` | Done when |
|---|---|
| `keep`, `yours`, `leave` | the file is byte for byte the one of the merge base. Changed or gone: open. Exception: `CLAUDE.md`, `.claude/settings.json`, `.gitignore`, see below |
| `retire` | the file is gone, or for a hook its entry in `.claude/settings.json` |
| `replace` | as `retire`, and `to` names an existing trickster part, or the file its facts went to |
| `turn into` | agent: `extend check` passes; plan file: every line covered and each story exists; pull request: its story exists; test command: a lane of that name |
| `finish first` | the pull request is merged or closed; not readable: open, "not checked" |
- Setup's own files are compared by content. `CLAUDE.md`, `.gitignore`: each line that is gone needs an `items[]` entry (`file`, `lines`, `left` = where it went). `.claude/settings.json`: each hook, permission, plugin and other key of the merge base is still there, or has a row.
- `items[]` may name `CLAUDE.md` and other rule files, not only plan files.

### Where it reads
- First `git fetch origin`. The checkout must be the main branch at the same commit as `origin/<main>`: `--plan` refuses otherwise and names the way out (`git switch <main>`, `git pull`; unpushed commits: push them or open a pull request first). Plain `audit` prints it as a warning. Main branch: `analyse().base`.
- Tracked files only (`git ls-files --cached`), a function of its own in `scripts/takeover/survey.js`; lists are never cut (`sweep` cuts at 50).
- Just before the branch is made: fetch again. Main moved: only parts whose `sha` changed are read and asked again.
- Uncommitted `.claude/settings.json` does not stop the run when `onlyTrickster` (`scripts/install/plugin-settings.js`) finds only trickster's lines (no file in HEAD: compare with `{}`). Every other uncommitted named file does.

### The way back, exact order (replaces the order in value 11)
- Before the merge: README step 2, then step 4, then `git switch <main>`, close the pull request, delete the branch.
- After the merge: README steps 1 to 5 as they stand; step 5 is the revert.
- A red `--check` ends with the way back, what stays after it (the plugin: step 3; `.trickster/`: step 4) and how to go on. A green one ends with `/trickster:settings`.
- Both texts say first: `Step 4 deletes your stories. The old plan files hold what stood in them on <at>, nothing newer.`

### Stories
- `trickster audit --stories`: the one form that writes. Only on `chore/trickster-takeover`, only from `.trickster-baselines/takeover.json`, main conversation only. Claude Code asks: its ask rules stand beside `trickster setup` in `ASK` of `scripts/install/plugin-settings.js`. `--plan <file>` only checks and prints; `<file>` lies in the scratchpad until the yes.
- It calls `addStory` in the process (`stage: "inbox"`), title through `titleFromText` (120 characters), the whole text and `file:lines` in the details. No shell, no `story add`.
- After each story its number goes into the plan file before the next is made; an entry with a number is skipped. The details hold `takeover: <part id>`: a story with the same mark is taken over, never made twice.
- New keys: `items[].title`, `broken[].title`; `parts[].story` for a pull request. Numbers with the clone letter (`a-4`).

### Left-over references
- Open (exit 1) only where something would call it: `.claude/settings.json`, `.mcp.json`, `package.json` scripts, `.github/workflows/`, git hook files, `trickster.config.json`, and `.claude/agents|skills|commands`, `CLAUDE.md`, `AGENTS.md`. Files: by path or file name. Agents: only as `subagent_type`, `@name`, `.claude/agents/<name>` or in backticks.
- Everywhere else: `note: README.md:12 still names docs/plan.md`, no exit code, the file stays as it is.
- `.claude/settings.local.json` is private and not in git: a hook there that calls a removed script is named before the table, and that script is **keep**.
- Never searched: `takeover.json`.

### Git hooks
- New `chainAgain(top)` in `scripts/lib/git-hooks.js`: writes only `core.hooksPath` (`--local`). Conditions: `chain.json` exists; the present `core.hooksPath` is the same real folder as its `path` (each resolved from the checkout's top); all three stubs and `pinned.js` are in `githooks/`. Else nothing changes. It never calls `installGitHooks`.
- Called in `startSetupCheck` (`scripts/hooks/setup-check.js`) before the runner starts, in Away too. Line: `Git hooks: an install had switched them to <path>; trickster's run first again, then yours.`
- A session on a branch without the config chains nothing (`pinned.js:207` stops there): name it in the row.
- The new refusal goes into `hooks/pinned.js:240`; `git-guard.js:47` gets the same words for direct calls. Main branch: `git symbolic-ref --short refs/remotes/origin/HEAD`, else `origin/<your main branch>`. `ascii` cuts the text at 400 characters. `pinned.js` stays at 260 lines.

### Tests set aside
- `broken[]`: `file`, `since`, `story` with its clone letter (`a-4`), `lane`. Doctor reads it from the checkout. In another clone the note names the files, not the stories, and no Done check runs.
- jest: `^<rootDir>/<file>$`-style pattern, dots escaped, and the project's own `testPathIgnorePatterns` repeated beside it; both proven on a real jest project before the build. Not provable: the lane is not split.
- `node --test`: `laneNotes` (`scripts/checks/doctor.js`) names a test file that no lane runs; files in `broken[]` are left out of that note.
- Test files: `--check` blocks on a `broken[]` entry with no story, or whose file or folder is not at the base. A folder entry covers its files. Each test file no lane command names and nothing sets aside, and each `--exclude` or `--ignore` path without an entry, is named in a `note:` and in the pull request (every name; excluded paths first, each by name; of the rest a folder with more than 10, or past 20 files every folder with several, is one line). A test file is a `test` or `spec` name, or a script under `test/` or `__tests__/` (`fixtures/` never counts, `helpers/` only by a test name); other languages are said not to be looked at; it blocks nothing. A lane that names no test file is named as picking its files itself.

### Room, and the two stories before this one
- `bin/trickster.js`: `USAGE` moves to `scripts/lib/usage.js` as the first commit of part A; no other change in it.
- Setup's description, at most 182 characters (test of #1211): `Use when the user types /trickster:setup or trickster audit, asks to install or set up trickster or how it works, or a clone has a trickster.config.json but no pinned copy yet.`
- `skills/setup/SKILL.md`: one line pointing to `takeover.md`; the rest there.
- Rounds: the ready set of #1211 is one of the goals questions. Its topics and writing come after the merge, with steps 10 and 11. `4 rounds` counts only what is asked before the table's yes.
- A false hit in a JSON file cannot be marked: the user rewords or moves the value. The text offers the mark only for `CLAUDE.md`.

## Spec values
See the main spec, [take-over.md](take-over.md).

## Test plan
See the main spec, [take-over.md](take-over.md).

## Status
See the main spec, [take-over.md](take-over.md).

## Touched files
Touches: the files another story also declares
  `agents/ux-reviewer.md`
  `skills/orchestrate/SKILL.md`
  `skills/session-end/SKILL.md`
  `skills/setup/SKILL.md`
  `skills/setup/reference.md`
  `skills/skills/SKILL.md`
  `test/docs/phase4b-docs-targets.test.js`
  `test/docs/phase4b-docs.test.js`
  `test/helpers/takeover-tree.js`
  `test/helpers/takeover.js`
  `test/install/plugin-install.test.js`
  `test/install/setup-asks.test.js`
  `test/install/takeover-back.test.js`
  `test/install/takeover-proof.test.js`
  `test/install/takeover-secrets.test.js`
  `test/install/takeover.test.js`
  `test/lib/hooks-again.test.js`
  `test/lib/older-branch.test.js`
  `test/unit/takeover-fixes.test.js`
  `test/unit/takeover-rules.test.js`
  `test/unit/workflow-map.test.js`
