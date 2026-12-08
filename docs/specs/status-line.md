<!-- template: spec v3 -->
# Feature spec: status line with the running agents (#785)

Goal: the terminal shows who is working, with no step anyone has to remember.

## Spec values

1. The status line's first line: repository folder, branch, context bar with percent, lines added and removed, model.
   A value Claude Code does not send is left out (context: `--%`).
2. Under it, the running agents from `<state>/agents-active.json` (the agents-status hook's list, entries under 12 h):
   a dot in the role's colour (`color:` of `agents/<role>.md`, else grey), role, `#<story>` when the job has one, age
   (`4m`, `1h04`; orange from 30 min, red from 60).
3. Agents sit in columns of fixed width, as many as `COLUMNS` fits (at least one; unknown width: one), at most 5 rows,
   then `+N more`. A long role is cut with an ellipsis. No agent: only the first line.
4. Every shown text has its control characters removed. Bad input, no config or an unreadable list never prints an
   error: what can be shown is shown, exit 0.
5. The command is `node "<main checkout>/<state>/githooks/pinned.js" statusline`, so it runs the verified pinned copy
   and survives updates. `statusLine` goes in `.claude/settings.local.json` (this clone) with `refreshInterval` 10.
6. Setup proposes it in its summary. When the user already has a `statusLine` (user, project or local settings),
   setup keeps it, says so in one line, and writes only if the user then asks.
7. `trickster setup --statusline` turns it on in an installed project, replacing a status line only with `--replace`.
   Every other key of the settings file is kept; an invalid settings file is named and left unchanged.
8. The list is the repository's: agents of other sessions on the same clone show too.

## Touches

`scripts/hooks/` (the status line and its registration), `scripts/install/setup.js` and a small settings writer,
`bin/trickster.js`, `docs/checks.md` or `README.md` (one line), `test/**`.

## Alternatives and non-goals

A plugin cannot set the main status line for the user. `subagentStatusLine` styles Claude Code's own agent panel,
not this list. Not built: per-session filtering, a config key for columns or colours, a `statusline off` command
(delete the key).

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

08-12: specced (owner: full line, agent columns, keep theirs and ask, trickster alone). Next: tests first.
