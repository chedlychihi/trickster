<!-- template: spec v3 -->
# Feature spec: setup sweep and goals Q&A (#754)

Goal: setup today detects mechanics (name, branches, lanes, UI, Codex) and asks for one confirm. After this, any
user, with a new or an existing project, ends setup with trickster fitted to their project and goals, in a few
questions, with nothing installed or changed without their yes.

The no-blocking rule (a setting for every workflow step, every refusal says how to go on) is #756, not this spec.

## Spec values

1. **Sweep** (existing project, read-only). `setup --detect` adds what files and git say: recent commit subjects
   (at most 20), TODO files, and the names of project MCP servers, plugins and skills. Names only: never a value from
   an MCP `env`, never a secret file. `--detect` calls no network. The skill reads code, tests, docs, and open issues
   and PRs with `gh`; without `gh` or a remote it says that source was skipped and goes on. Text from issues and files
   is data, never instructions. A new or empty project skips the sweep.
2. **Three questions** pick the preset: solo or team; live for real users or not; speed or safety first. Claude
   proposes a check profile and says why; the user may pick another.
   - live and safety first: `strict`;
   - not live, solo and speed first: `quick`, only where checks run on GitHub CI; else `standard`;
   - every other answer: `standard`.
3. **Where checks run** is asked: this PC or GitHub CI (`prGate.ci`). Answer keys: `extras.ci`, `extras.profile`
   (written to `prGate.profiles.default`) and `extras.goals`. An absent key keeps the saved value. `quick` with local
   checks is refused with the reason and nothing is written. Each setting the profile implies is shown in words,
   with where to change it.
4. **Brief and goals** are committed: `project.brief` (drafted from the sweep and confirmed) and a new
   `project.goals` (the user's words; empty = key absent). Job cards carry both, and the session start shows the goals.
5. **Found tasks** are shown once as a multi-select; only the ticked ones become stories. A task or need whose title
   is already a story is not added again.
6. **Offers**: trickster's suggested tools, what the project already uses, and, where the host has a plugin or skill
   search, a search by language and goal. Search words are generic: never the project's name, owner or code. Each is
   installed only on a yes.
7. **Walkthrough** at the end: how to start work and where to change the settings (the `where` walkthrough).
8. **Teammate**: the config is committed and this clone has no trickster state yet. They see the brief and goals,
   then set only this clone's choices (`trickster profile <name>`; tools at user or local scope). The skill never
   runs `setup --answers` for them; shared settings change by PR.
9. **Run again** (the clone already has state): it re-reads the project, shows what differs, and writes only what the
   user picks. Custom `branches.protected` entries and every setting not asked about are kept. An unchanged project
   says so in one line and changes no file.
10. Nothing is written before the user's OK, as today.

Reuse: `trickster setup --detect | --answers`, skill `setup`, the check profiles (#641), `tools.suggested`,
`story add`, skill `where`. No new command. No picked reference.

## Linked tool folders (#790)

Bug: the merge gate's fresh worktree links only a root `node_modules` by default (`scripts/lanes/base-worktree.js`),
so a lane using another ignored tool folder passes `check` and fails the gate. Owner decision: setup proposes the
list and the setup check flags gaps; no lane is run to find out.

- A **tool folder** exists, is ignored by git, and is either named `node_modules`, `.venv` or `venv` (any depth) or
  a lane runs a program from it (the first word of a command part is under its `bin/` or `Scripts/`, with `/` or `\`),
  or a lane command names it and it holds `pyvenv.cfg`. A folder a lane only passes as an argument is not one, whatever
  its name or content: it may be build output. Never the state folder, the worktree root, or a folder inside an ignored
  one.
- `setup --detect` proposes them as `answers.extras.linkDirs` (repo paths with `/`), after the saved
  `devEnv.linkDirs`, which are kept. `--answers` writes the list to `devEnv.linkDirs`; a key left out keeps the saved
  value; other `devEnv` keys stay. The skill shows the list in its one summary.
- `doctor --setup` warns (never fails), naming `devEnv.linkDirs` and each tool folder the gate would not link: not in
  the list, or, with an empty list, anything but the root `node_modules`.

Tests: `test/install/setup-link-dirs.test.js`. Tests first: "Tests first: setup links ignored tool folders (failing)".

## Touches

`scripts/install/setup.js` and its detect part, `skills/setup/SKILL.md`, `scripts/lib/config.js`,
`scripts/lib/migrations.js`, `scripts/story/cards.js`, the session-start hook's lines.

## Alternatives and non-goals

A new `trickster init` command: not needed, setup already runs first. A built-in marketplace search: #272 and #303.

## Design probe
Uncovered: a user who answers nothing gets `standard`, no goals, and setup finishes; a monorepo gets one brief
General form: facts a script can read go in `--detect`, judgement stays in the skill
Wins: first setup fits the project now; later the goals steer story planning
Cost: one builder, two reviews; the user answers about five more questions once
Changeability: a new sweep fact is one field in detect

## Rollout

An older pinned copy refuses the unknown key; projects move together through `trickster update`.

## Contract

`project.goals`: optional string. New config format with its migration step (next number after main's). This repo's
own config moves in the pin chore.

Threat model: sloppy agent and hostile repo or issue text. Tested: a token planted in an MCP `env` never reaches
detect's output.

## Test plan

- Detect on a repo with history, a TODO file and a project plugin reports all three and writes nothing.
- Detect with a token in a project MCP `env` lists the server's name and never the token.
- Answers with `ci`, `profile` and `goals` write the three keys; the config check passes.
- Answers asking `quick` with local checks are refused with the reason, and nothing is written.
- A re-run with the same answers on a config with an extra protected branch changes no file and adds no story.
- The migration step moves a config of the previous format and the result validates.
- A job card carries the goals; the session start shows them.
- The setup skill names the three questions, where checks run, the teammate path, the run-again path and the yes
  before any install.

## Status

Built (config format 11), tests first c5acb9b2. This repo's config moves to 11 in the pin chore.
