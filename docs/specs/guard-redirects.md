<!-- template: spec v4 -->
# The guard reads past a redirect (story #1371)

Feature: the shell guards read a command to its end, also past a redirect.
Goal: a flag that skips the commit checks is refused wherever it stands in the command.
Concepts: problem parser differential; design fail closed (any reading may refuse); implementation shell redirection operators; code `runGates` (`scripts/hooks/shell-gates.js`), `cleaned` (`scripts/hooks/shell-runs.js`), `refusal` (`scripts/hooks/fact-guard.js`)
What it is: The guards judge each line a second time with its redirects taken out of the way, so they see the words that follow one.
Why: The guards' readers end a command at the `&` or `|` inside a redirect. `git commit -m x 2>&1 -n` and `git push 2>&1 --no-verify` pass, and the shell hands the flag to git.
How it works for you: A guarded flag after a redirect is refused like anywhere else; ordinary redirects stay silent.
What changes: An agent that skips the checks by accident or in a hurry is stopped; you can trust that it cannot. Route: risky (a safety hook).
Who: every agent and the main conversation, at every shell call.
Use case: a commit or push with a redirect before the flag that skips the git hooks.
Reuse: `runGates` already judges every gate on extra readings of a line (`readings`, `behind-rtk.js`); `cleaned` tracks quotes, comments, heredocs and `$(...)`; `everyCall` (`scripts/story/call-log.js`) reads with and without redirects. `trickster map parts` was run: it lists `readings` and `behindWrapper`.
Not included: a flag held in a variable, brace expansion, an escaped letter (`\-n`) or splatting (deliberate evasion).
Threat model: a careless agent, not an attacker; bug classes: a cut inside a redirect, words lost after it, a write target missed, state carried between readings, quoted, comment or heredoc text read as a command.
Open questions: none.

## Use cases
- An agent's commit or push holds a redirect before a flag that skips the checks, and the guard must refuse it → Spec value 2

## User journeys
First and daily:
- 1. an agent runs a commit with `2>&1` before `-n` 2. the guard refuses and names the flag 3. the same commit without the flag passes → test: redirect
Failure and recovery: none: a refusal is the only failure path
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting turns this off

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The shell gates judge one more reading of a line with a redirect | 1 |
| B | `fact-guard` judges the same, and the line without its redirects | 1 |

## Spec values
1. One redirect, never the end of a command, with or without spaces where the shell allows them:

| Form | Bash, `sh` that is Bash | plain `sh` (dash) | Windows PowerShell 5.1 |
|---|---|---|---|
| `2>&1` | redirect | redirect | redirect |
| `>&1`, `1>&2`, `>&2`, `>&-`, `>&1-`, `<&3`, `<&-` | redirect | redirect (`>&1-`: error, nothing runs) | parse error, nothing runs |
| `*>&1` | `*` is a file pattern, then `>&1` | same as Bash | redirect (also `3>&1`) |
| `>&file` | writes the file | error, nothing runs | parse error |
| `&>file`, `&>>file` | writes the file | `&`, then a redirect: two commands | parse error |
| `>\|file` | writes the file | writes the file | parse error |

Bash, dash and PowerShell 5.1.26100 tried on this PC (26-12); PowerShell 7 not tried (not installed). The guard treats every form as a redirect in both tools: where the shell refuses the line, nothing runs.

2. The words after the redirect belong to the same command, so every check sees them.
3. `&&`, a single `&`, `;`, `|`, `|&` and a new line end a command as today. `cmd & git commit -n` stays two commands.
4. A line is judged as typed, as today, and once more with redirects between descriptors dropped and `&>`, `>&file`, `>|` written as `>`. Each reading is a separate run of the whole check, never one joined list, and either can refuse. `fact-guard` also judges it with each redirect and its target removed.
5. `>&file`, `&>file`, `&>>file` and `>|file` are writes to that file, for every check that judges where a command writes. `>&1` and `>&-` write to no file.
6. Quoted text stays text: a commit message with `2>&1 -n` in it passes.
7. Nothing that is refused today passes afterwards, and no ordinary command is refused that passes today, except a line that is refused today without its redirect.

## Touches
**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `scripts/hooks/redirects.js` (new) | the redirect patterns: written as `>`, dropped, or removed with the target | `shell-runs.js`, `fact-guard.js` |
| `scripts/hooks/shell-runs.js` `cleaned` | an opt-in redirect step where quotes, comments and heredocs are already known; 256 lines, limit 260 | `withCleaned`, `agent-verbs.js` `texts`, `ask-gate.js`: unchanged |
| `scripts/hooks/shell-gates.js` `runGates` | judges the new reading of the line and of each rtk reading, without the "Read behind rtk" note, inside the same deadline | `main` |
| `scripts/hooks/fact-guard.js` `refusal` | judges the typed line, the new reading and the line without redirects | `main`, the export |
| `docs/changes/1371-guard-redirects.md` (new) | the note | none |

Closed without an edit (their files stay as they are):

| Reader | Through |
|---|---|
| `parse` (`shell-traps.js`): git-flags, no-python, shell-traps, wide-run, lost-worktree, story refs | the new reading in `runGates` |
| `scan` (`>|`) and `rawCalls` (`git-flags-parse.js`: `trickster audit 2>&1 --stories`) | the new reading in `runGates` |
| `parse` (`trust-guard.js`): secret-read | the new reading in `runGates` |
| `parts` (`agent-verbs.js`: `trickster story 2>&1 done 5`, `echo x >&.trickster/runs.jsonl`), trust-guard from `fact-guard` | the new readings in `fact-guard` |

**Gone or changed**: changed `function cleaned` (A); changed `function runGates` (A); changed `function refusal` (B)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/install/hook-timeouts.test.js, test/install/hook-timeouts-attacks.test.js, test/unit/rtk-guard.test.js | keep | `runGates`, its deadline and the rtk note | A |
| test/install/shell-runs.test.js, test/story/shell-runs-agent.test.js | keep | today's readings of `cleaned` | A |
| test/unit/guard-fixes.test.js, test/unit/local-gate-switch-guard.test.js, test/unit/mechanical-refusals.test.js, test/unit/hook-refusal-texts.test.js | keep | `fact-guard`'s answers and texts | B |

**Lanes**: unit, plus those the files select (`install`, `story` hold hook tests).
**Build items**: 2.
**In flight**: open PRs #691, #692 and #693 change no file in `scripts/hooks/` (checked 26-12).

## Alternatives and non-goals
| Way | Result |
|---|---|
| Teach each reader the redirect | rejected: five readers or more, and unlisted ones stay open (`parts`, `rawCalls`) |
| One list holding both readings | rejected: state crosses readings; `git commit -m x 2>&1; export GIT_CONFIG_COUNT=1` would be refused |
| Refuse any guarded command that holds a redirect | rejected: refuses ordinary commands (value 7) |
| One more reading, judged by the whole check | chosen: one step, today's refusals hold by construction |

Non-goals: no new setting; no new message; `parse` in `shell-traps.js` and `trust-guard.js` unchanged; `python 2>&1 x.py` stays refused as today.

## Design probe
Uncovered: the evasion forms: Not included.
General form: one redirect rewrite that both hooks judge, beside the typed line; a reader added later behind them is covered.
Wins: closes the bypass in readers nobody listed; a new redirect form is one table row.
Cost: a pass takes about 23 ms for 2,600 characters, a line with a redirect takes a second one the same again.
Changeability: the patterns live in `redirects.js`; the forms live in the test table.
Loop: the security review of #1369 opened it; the attack table closes it and notices a new form once it is a row.

## Rollout
No config or state format change. An older pinned copy reads as before. Undo: revert.

## Contract
- Changed: more lines with a redirect are refused, with today's messages.
- Kept: every refusal of today, the refusal texts, exit codes.

## Test plan
Journey redirect (test/unit/guard-redirects.test.js), through the hooks as `hooks.json` starts them (`shell-gates`, `fact-guard`):
  1. every form of value 1 before `-n`, `-nm`, `--no-verify` on commit and push, both tools → refused
  2. value 3, each with a refused and a harmless second command → as today
  3. value 4: `echo a &>x git commit -n`, `git commit -m x &>log -n`, `echo a >& git commit -n` → refused
  4. value 4: `git commit -m x 2>&1; export GIT_CONFIG_COUNT=1` → passes, as today
  5. value 5: each write form to a protected file → refused; to an ordinary file → passes
  6. value 6: the forms inside a quoted message, a comment or a heredoc → passes
  7. a line `# don't` before the bypass → refused; a comment after a redirect → the same answer as without the redirect
  8. `rtk git push 2>&1 --no-verify` and `echo $(git push 2>&1 --no-verify)` → refused; no "Read behind rtk" note for a line without rtk
  9. one case for each gate that reads a line, its own refused word after `2>&1`; `bash >|log -c` with a guarded commit; `trickster audit 2>&1 --stories` from a subagent → refused
  10. from a subagent: `trickster story 2>&1 done 5`, `echo x >&.trickster/runs.jsonl`, `trickster story log 5 x 2>&1 --kind decision`, `trickster story 2>/dev/null answer 5 yes`, `gh variable 2>/dev/null set X`, `gh variable >|l set X` → refused
  11. the 63 everyday lines of `test/fixtures/guard-redirects-lines.md`, one table, both tools → same answer as before

Test files: `test/unit/guard-redirects.test.js`

## Critique
Critic: spec-reviewer 26-12 at 3ec89679, 6 findings
- 1: one shared reading replaces the changed readers → Spec value 4
- 2: `parts` and `rawCalls` were not listed → Spec value 2
- 3: `fact-guard` cuts inside a redirect too → Spec value 2
- 4: a redirect's target stays among `fact-guard`'s words → Spec value 4
- 5: one joined list carries state between readings → Spec value 4
- 6: value 7 forbade refusals the fix must add → Spec value 7
Owner: recommended answers, unattended 26-12, values 4129dfc7, main 8108d3624

## Status
Draft, 26-12; critiqued at 3ec89679, reworked 26-12. Open questions: none.
