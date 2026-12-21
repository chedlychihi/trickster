<!-- template: spec -->
# Story truth, part 0b: ask verbs and the plain-form guard (story #689)

Replaced by `story-agent-guard.md` (#1113): no ask rules; a subagent is blocked instead.

Feature: part 0b of `docs/specs/story-truth.md` (its value 1): the second PR of part 0. The threat model
  (T), the Not-taken list and the order: `story-truth-part0.md`. Moved here unchanged to keep each file
  under 260 lines.

## Spec values


B1. Every state-changing command, classed once (the test of row b3 fails on an unclassed word):

   - ask (0b adds the rule; 15 entries): `story resolve`, `story drop`, `story done`, `story delete`,
     `story merge`, `story main merge`, `story main retire`, `story batch set`, `story batch clear`,
     `story batch done`, `story sweep apply`, `story restore <copy or --seen>`, `doctor --restore`,
     `import`, `story release-import`;
   - owner-only today, unchanged: `story answer`, `story fact … --force`, `story set … --force`, `story
     fact … look-ok`, `story retro close` (the call log and `fact-guard.js:66-76`); `approve`, `setup`,
     `profile` (ask today);
   - free: `story add`, `idea`, `set`, `step`, `hold`, `resume`, `move`, `log`, `card`, `fact` (a core
     kind needs `--force`), `triage accept|snooze`, `main add|rename`, `learn`, `estimate`, `plan`,
     `handoff`;
   - never held, never asked: `story watch` (the daemon of `dashboard/launch.js:113`, and `--once`),
     `story batch show|line`, `story restore` with no argument, every print.

   `story triage <id> decline|duplicate` is refused for every caller, exit 1: `Use trickster story resolve
   <id> wont-do|duplicate --to <n> (the owner allows it)`; `triage accept` is not an ask verb. Later
   parts add their verb and row: `story link` (1), `story undo` (3), `story repair` (4), `batch add` (5).
B2. The rules. `scripts/hooks/ask-verbs.js` (new) holds the ask list once. `ASK` in `plugin-settings.js`
   gains six forms per entry, as `profile` has: `Bash(trickster <words>:*)`, `Bash(trickster.cmd
   <words>:*)`, the two for `PowerShell`, `Bash(node *trickster* <words>*)` and its `PowerShell` twin
   (15 entries: 90 rules; `story restore` uses `<words> *` so the bare print does not ask).
   `prepareSettings` adds them at every setup and update; no `REPAIRS` step. This repo's
   `.claude/settings.json` is regenerated in the same PR (it lacks `profile`'s six today).
B3. The plain-form guard, `fact-guard.js`, all in the hook input, no new file read but the config:
   - a subagent (`agent_id`), Bash or PowerShell: a command part that BEGINS with the launcher
     (`trickster`, `trickster.cmd`, `trickster.exe`, or `node <a path holding trickster>`) followed by an
     ask entry's words is refused. The raw part is tested, quotes kept: text inside a commit message, a PR
     title or body, `echo` or `grep` never begins a part with the launcher, so none is refused (review 6);
   - every caller, Write or Edit: `file_path`, made absolute with `resolved` (as `isGitConfig` does), is
     `stories.json`, `facts.jsonl`, `view.json`, `sync.json`, `check-snapshot.json`, `runs.jsonl`,
     `checks.json` or `backups/list/manifest.jsonl` in the state folder (`stateDir` of the config; default
     `.trickster`), or lies under `<state>/pkg/`. No alias work beyond `resolved`;
   - a subagent, Bash or PowerShell: today's `runs.jsonl|checks.json` word rule (`:52-54`) gains the same
     names; its known limits stay (T);
   - a subagent, Write or Edit of `trickster.config.json`: an Edit whose `old_string` or `new_string`
     holds `"state"` or `"trickster":`, and a Write whose `state` or `trickster` value differs from the
     file on disk (or that does not parse), is refused. A lane's command edited: passes.
   `hooks/hooks.json`, `git-flags*.js` and `hooks/pinned.js` are unchanged (so the git-hooks copy of
   `pinned.js` gains no `require`: security M8). A hook that crashes or times out passes, as today.
B4. Messages. `refusal()` returns the `why`; `main` prints `Blocked: <why>. <tail>` once (no second
   `Blocked:`), exit 2. For the new rules the tail is `Report it in your hand-off.`

   | Rule | why |
   |---|---|
   | an ask verb by a subagent | `story <verb> is the owner's: Claude Code asks the owner, a subagent never runs it` |
   | a tool file (Write, Edit, shell) | `<name> is trickster's own file: no tool writes it; use its command` |
   | the pinned copy | `<state>/pkg is the pinned copy: only trickster update writes it` |
   | the config keys | `trickster.config.json: the state folder and the pin change only through trickster update` |

   `profile.json` and `approvals.json` keep today's text (`skips git hooks or writes a trust file`).
B5. The CLI: no gate, no caller detection. With `TRICKSTER_AGENT` set or in Away, `resolve`, `drop`,
   `done`, `triage`, `main` and `sweep apply` behave as today (a `proposal`, or today's refusal): the three
   tests `story-management.test.js:189-205`, `story-types.test.js:100`, `work-router.test.js:134` stay
   unchanged, and so does that code. Two additions: `codex/jobs.js:99` sets `TRICKSTER_AGENT=codex` after
   the scrub (Codex has no hook: it reaches the proposal path); `story batch set|clear|done`, `story
   delete` and `story merge` with `TRICKSTER_AGENT` set or in Away exit 1, `story <verb>: waits for the
   owner`, nothing written. The owner's own terminal: allowed; the CLI cannot tell it from a tool call.
B6. The proof. The tap leaves nothing and the CLI checks nothing, as for `trickster profile`. For the
   main conversation the stop is the `ask` rule; for a subagent, the hook (B3), not the prompt.

0b Touches: `scripts/hooks/ask-verbs.js` (new, ~20), `install/plugin-settings.js` (+5),
`hooks/fact-guard.js` (160 lines: +35; `trustFile` stays), `story/cli-cards.js:148` and `story/cli.js:151,
203` (+6, `cli.js` 255 -> 257), `story/cli-inbox.js:88` (the triage refusal, +3), `codex/jobs.js:99` (+1),
`.claude/settings.json` (+96 lines of rules). Texts, one line each (these commands ask the owner; in Away
they propose): `skills/checkup/SKILL.md:21,25`, `skills/session-end/SKILL.md:16,20`,
`skills/orchestrate/list.md:53`, `skills/orchestrate/batch.md:32`, `skills/triage/SKILL.md` (decline and
duplicate through `story resolve`). Not changed, since `story watch` is not an ask verb:
`agents/tracker.md:18`, `skills/ship-a-branch/SKILL.md:27`, `rules/collaborating.md:4`,
`story/orchestrate.js:44`, `story/print.js:45`. Size: about 75 lines of code, 100 of settings, 10 of
texts, 250 of tests: 430.

0b tests (lane `story`: `test/journeys/story-ask-hook.test.js`, `test/journeys/story-ask-cli.test.js`;
lane `unit`: `test/ask-rules.test.js`; each in `files` and `command`):

| # | File | Case | Assertion |
|---|---|---|---|
| b1 | ask-rules | setup on empty settings | each of the 15 entries has its six rules |
| b2 | ask-rules | update on settings that hold them | written once; the owner's own rules kept |
| b3 | ask-rules | each `COMMANDS` word, `command === "…"`, `case "…"` of `scripts/story/cli*.js` | is in B1 |
| b4 | ask-hook | subagent, each entry, both shells, `trickster`, `.cmd`, `node bin/trickster.js` | exit 2, B4 text |
| b4b | ask-hook | the same output | holds `Blocked:` once and the tail `Report it in your hand-off.` |
| b5 | ask-hook | subagent: `git commit -m "fix story done check"`, `gh pr create --title "story merge"` | exit 0 |
| b5b | ask-hook | subagent: `echo trickster story resolve 5`, `grep "story batch set" x` | exit 0 |
| b6 | ask-hook | subagent: `story watch --once`, `batch show`, `restore`, `triage 5 accept`, `show 5` | exit 0 |
| b7 | ask-hook | no `agent_id`, each entry | exit 0 (the prompt is Claude Code's) |
| b8 | ask-hook | Write, Edit of each named file and of `pkg/v1/x.js`, every caller | exit 2, the B4 text exact |
| b9 | ask-hook | Write of `test/fixtures/x/facts.jsonl`; `cat .trickster/facts.jsonl` | exit 0 |
| b10 | ask-hook | subagent `echo x >> .trickster/facts.jsonl`, `Set-Content .trickster\view.json` | exit 2 |
| b11 | ask-hook | subagent Edit of the config: `"state"` in `new_string`; a lane command | exit 2; exit 0 |
| b12 | ask-hook | main conversation Edit of the config's `state` | exit 0 |
| b13 | ask-hook | `profile.json` Write | today's text, unchanged |
| b14 | ask-hook | an input that does not parse; a config that throws | exit 0, no throw (as today) |
| b15 | ask-cli | `triage 5 decline`, `triage 5 duplicate 6` | exit 1, names `story resolve` |
| b16 | ask-cli | `TRICKSTER_AGENT=codex`: `batch set`, `batch clear`, `delete 5`, `merge 5 6` | exit 1, list equal |
| b17 | ask-cli | Away: the same four | exit 1, list byte-equal |
| b18 | ask-cli | Away: `story watch --once`, `batch show`, `restore` | run, exit 0 |
| b19 | ask-cli | the Codex job environment | holds `TRICKSTER_AGENT=codex` |
| b20 | ask-cli | no agent, not Away, each entry | runs as today (the terminal) |
| b21 | ask-hook | `npx trickster story resolve 5 done`, a quoted verb, a script file | exit 0: the limit, pinned |

Updated: `test/story-management.test.js:189-205` (decline moves to `resolve wont-do`; the proposal
assertion stays). Must pass unchanged: `story-types.test.js:100` is updated the same way;
`work-router.test.js:121,134`, `profile-proof.test.js`. The real run, pasted into Status: a builder agent
types `trickster story resolve <id> wont-do` (blocked); the main conversation types it with `Bash(trickster
*)` allowed (the Allow prompt shows).

## Test plan

Failing first: `Tests first: #689 part 0b ask verbs (failing)`, rows b1-b21 above. Temp folders with
spaces and non-ASCII letters; no test starts a watcher or a server.

## Status

Part 0b: written 05-12 (owner decisions 17, 18); reviewed before its build. Nothing built.
