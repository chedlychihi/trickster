<!-- template: spec v3 -->
# Feature spec: setup flow gaps from a first run (#793, #794)

Goal: a new Python and web project gets through `/trickster:setup` without finding the missing steps itself.

## Spec values

1. Detection, subfolder frontend: when the root has no UI, `setup --detect` looks one level down (tracked or
   untracked, not ignored folders) for a `package.json` with a UI package. The first by name gives `ui` with the
   command `npm --prefix <dir> run dev` (else `run start`, else empty), the url as for a root UI, and `files` the
   screen file types under `<dir>/**` (`html`, `css`, `scss`, `jsx`, `tsx`, `vue`, `svelte`, `astro`), so a server or
   config file asks no Look OK. Each such folder with a `test` script adds a lane `test-<dir>`
   (`npm --prefix <dir> test`, files `<dir>/**`), after the root lanes. A root UI keeps today's result. A folder name
   outside `[A-Za-z0-9._-]` is skipped.
2. No `origin` remote: setup offers to create the GitHub repository with the question tool (Private, Public, Not now),
   then runs `gh repo create "<folder name>" --private|--public --source . --remote origin` only on that answer. Step 12
   then says the order: commit on a setup branch, then push the base branch first, then work on branches. The owner
   runs that push (`git push origin HEAD:<base>`) in their own terminal: Claude Code's deny rules refuse it, the git
   hook allows it on an empty remote (#791). Without `gh`, it prints the create and push commands and goes on.
3. One end question replaces step 10: a multi-select with four options, tools, skills, references (skill
   `references`) and screen targets (left out without a UI). A ticked option runs its offer; an unticked one is not
   asked again in this setup.
4. `CLAUDE.md` long architecture text: the split table has a row `architecture` with home `docs/architecture.md`.
   On a yes the lines move there and `CLAUDE.md` keeps one line pointing to it. An existing file is appended to.
5. Screen measuring needs the package and the browser, both at the repository root: `npm install -D playwright`, then
   `npx playwright install chromium`, and `node_modules/` in `.gitignore`. The owner runs the installs.
6. A question round holds at most 4 questions: the 5 goals questions of step 2 go in two rounds.

## Touches

`scripts/install/analyse.js` (and `setup.js` if `ui.files` needs passing on), `skills/setup/SKILL.md` (at most 90
lines, it has 87: shorten as you add), `skills/setup/reference.md`, this spec.

## Alternatives and non-goals

Deeper search than one level: not built. Several frontends: only the first gives `ui`. rtk is the one suggested
tool (#908; its install is `trickster setup --rtk`); `found.suggestedTools` lists only tools this PC lacks.

## Design probe

Uncovered: monorepos with `apps/<name>/package.json` (two levels down) are not found; the owner adds them.
General form: a frontend folder is data (`ui.files`, lane files), not a new config key.
Wins: the common `web/` or `frontend/` layout works on the first run.
Cost: one folder listing.
Changeability: depth is one place in `analyse.js`.

## Rollout

New setups and re-runs get it with the next version; a configured project changes only what its owner picks.

## Contract

`setup --detect` keeps its JSON shape; only `answers.lanes` and `answers.extras.ui` gain entries.

## Test plan

- Journey: a temp repository with `app.py`, `tests/` and `web/package.json` (vite, `dev`, `test`): `setup --detect`
  proposes `ui` and the lane `test-web`; writing the answers gives a valid config.
- Rules: root UI unchanged; an ignored folder and a folder with a space in its name give nothing.
- Skill text: values 2 to 6 are in `skills/setup/SKILL.md`, which stays within 90 lines.

## Status

08-12: specced and reviewed (owner: offer to create the remote, one end question, `docs/architecture.md`). tests first: ce56d68d. Built: detection and skill text.
