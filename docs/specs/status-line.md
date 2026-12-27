<!-- template: spec v3 -->
# Feature spec: status line with the running agents (#785)

Goal: the terminal shows who is working, with no step anyone has to remember.

## Spec values

1. The status line's first line: repository folder, branch, context bar with percent, lines added and removed, model.
   A value Claude Code does not send is left out (context: `--%`).
2. Under it, the running agents from `<state>/agents-active.json` (the agents-status hook's list, entries under 12 h):
   role name (the band's role table, else the raw name) in its colour, the job's words with `#<story>` once after them,
   age (`<1 min`, `4 min`, `1 h 04`; orange from 30 min, red from 60).
3. One agent a row, at most 5 rows, then `+N more`. A long role or title is cut with an ellipsis (title width from
   `COLUMNS`); number and age are never cut. No agent: only the first line.
   Each agent row and the `+N more` line start with an invisible mark (SGR `22;55`), so the agents band (`docs/specs/agents-band.md`) takes them out while it draws the same agents.
4. Every shown text has its escapes, control characters and direction marks removed. Bad input, no config or an unreadable list never prints an
   error: what can be shown is shown, exit 0.
5. The command is `node "<main checkout>/<state>/githooks/pinned.js" statusline`, so it runs the verified pinned copy
   and survives updates. `statusLine` goes in `.claude/settings.local.json` (this clone) with `refreshInterval` 10.
6. Setup proposes it in its summary. When the user already has a `statusLine` (user, project or local settings),
   setup keeps it, says so in one line, and writes only if the user then asks.
7. `trickster setup --statusline` turns it on in an installed project, replacing a status line only with `--replace`.
   Every other key of the settings file is kept; an invalid settings file is named and left unchanged.
8. This session's agents only: the agents-status hook stores `session_id` on an entry; an entry without one (cloud,
   older) shows everywhere. Entries are read with `agentsOf` (`scripts/dashboard/running.js`), oldest first. An agent
   killed with no stop event stays until the list's 12 h limit.
9. `setup --statusline` itself makes `<state>/githooks/pinned.js` and its `plugin.json` when missing (git hooks
   declined). The settings file is the main checkout's `.claude/settings.local.json`, added to `.gitignore`; the path in
   the command is quoted with `shPath`. The setup skill carries the step, so a teammate gets the proposal.
10. Fixed look: role column 18 cells, bar 10 cells, branch from git in the session's folder, folder name of the repository
    top, 24-bit colour codes. A role is shown text; it reaches a path only when it matches `[a-z0-9-]+`.

## Touches

`scripts/hooks/` (the status line, its registration, `session_id` in `agents-status.js`), `scripts/install/setup.js`
and a small settings writer, `bin/trickster.js`, `skills/setup/`, `docs/checks.md` or `README.md` (one line),
`test/unit/`, `test/install/` (their lanes' `testGlob` folders).

Threat model: hostile text in a job, branch or model name; a role used as a file path; an existing settings file
overwritten or broken.

## Alternatives and non-goals

A plugin cannot set the main status line for the user. `subagentStatusLine` styles Claude Code's own agent panel,
not this list. Not built: a config key for columns or colours, a `statusline off` command (delete the key).

## Design probe

Uncovered: surfaces that draw no status line (the desktop app); the dashboard serves them.
General form: any row source could add lines; only agents exist.
Wins: reuses the list trickster already keeps; no new hook, no new state.
Cost: one node start and a package hash every 10 s per open session.
Changeability: layout lives in one pure function.

## Rollout

Merge, release 0.1.4 with it, then `trickster setup --statusline --replace` on the owner's clone.

## Contract

`trickster hook statusline` reads Claude Code's status line JSON on stdin and writes lines to stdout.

## Test plan

- Rule tests of the layout: columns by width, row cap, ages, cut role, control characters, empty list, bad input.
- Journey: setup writes `statusLine` in local settings; keeps an existing one; `--statusline --replace`; invalid file.
- Journey: the written command run with fake stdin prints a listed agent.
- First real run: this repo's terminal with two agents running.

## Status

08-12: specced (owner: full line, agent columns, keep theirs and ask, trickster alone).
tests first: the commit "Tests first: status line with the running agents (failing)". Next: build.
built: values 1 to 10. Next: review, then the first real run in a terminal.
