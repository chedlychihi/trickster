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
Not included: a flag held in a variable, brace expansion, an escaped letter (`\-n`) or splatting (deliberate evasion); `$(...)` that the shell runs inside an unquoted heredoc body, with a redirect before the flag (the new reading skips heredoc bodies).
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
| `<&$fd`, `<&${fd}`, `<&"$fd"` (`<&` and any one word) | redirect from the descriptor the word holds | same as Bash | parse error, nothing runs |
| `*>&1` | `*` is a file pattern, then `>&1` | same as Bash | redirect (also `3>&1`) |
| `>&file` | writes the file | error, nothing runs | parse error |
| `&>file`, `&>>file` | writes the file | `&`, then a redirect: two commands | parse error |
| `>\|file` | writes the file | writes the file | parse error |

Bash, dash and PowerShell 5.1.26100 tried on this PC (26-12); PowerShell 7 not tried (not installed). The guard treats every form as a redirect in both tools: where the shell refuses the line, nothing runs.

2. The words after the redirect belong to the same command, so every check sees them. A redirect before the verb (`</dev/null git commit -n`, `git </dev/null commit -n`) does not hide it: every check also judges the line without its redirects.
3. `&&`, a single `&`, `;`, `|`, `|&` and a new line end a command as today. `cmd & git commit -n` stays two commands.
4. A line is judged in readings. Each is a separate run of the whole check, never one joined list, and any can refuse.

| Reading | What it is | Judged by | When |
|---|---|---|---|
| typed | the line as it is today | shell gates, `fact-guard` | always |
| new | a redirect between descriptors, or `<&` and its word, becomes one space; `&>`, `>&file`, `>\|` become `>`; `&>>` becomes `>>`; all else (comments, braces) is copied as typed; quoted text, comments and heredoc bodies are skipped | shell gates, `fact-guard` | a redirect outside quotes was rewritten |
| without redirects | from the new reading (the typed line if nothing was rewritten), outside quotes: an optional number or `*`, then `>`, `>>` or `<`, spaces and one word, quoted or not, become one space; `<<`, `<<<`, `<(` and `>(` stay. The shell gates remove only a redirect with a word of the same command behind it (`env >/dev/null` stays) | shell gates, `fact-guard` | something was removed |

- `runGates`, per gate: typed, then the rtk readings, then, for the typed line and then each rtk reading, its new reading and its reading without redirects.
- `fact-guard`: all of `refusal` on typed, new, without redirects, in that order; the first refusal's text is shown.
- `fact-guard`'s owner-variable check (`main`, every caller: `trickster switch 2>&1 $name`) judges the same three readings.
- The note "Read behind rtk" is added only when the refused reading came from rtk. `rtk git push 2>&1 --no-verify` is refused with the note: only the new reading of its rtk reading refuses.
5. `>&file`, `&>file`, `&>>file` and `>|file` are writes to that file, for every check that judges where a command writes. `>&1` and `>&-` write to no file.
6. Quoted text stays text: a commit message with `2>&1 -n` in it passes.
7. Nothing that is refused today passes afterwards, and no ordinary command is refused that passes today, except a line that is refused today without its redirect.

## Touches
**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `scripts/hooks/redirects.js` (new) | exports `joined(line, powershell)` (the new reading) and `dropped(line, powershell)` (without redirects), each `null` when nothing changed; both walk the line with `cleaned` | `shell-gates.js`, `fact-guard.js` |
| `scripts/hooks/shell-runs.js` `cleaned(line, powershell, redirect)` | with `redirect` given, every character is copied as typed and `redirect(out, text, at)` is asked only outside quotes, comments and heredocs; edits in place, at most 4 added lines (256 of 260) | `withCleaned`, `agent-verbs.js` `texts`, `ask-gate.js` pass two arguments: unchanged |
| `scripts/hooks/shell-gates.js` `runGates` | judges the new readings in value 4's order, inside the same deadline | `main` |
| `scripts/hooks/fact-guard.js` `refusal` | judges the three readings | `main`, the export |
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

Non-goals: no new setting; no new refusal text for a flag; `parse` in `shell-traps.js` and `trust-guard.js` unchanged; `python 2>&1 x.py` stays refused as today.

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
- New, only when the deadline passes on a new reading of a line without rtk: `Blocked: the line with a redirect took too long to read; run each command as its own call.` A line behind rtk keeps today's text.
- Kept: every refusal of today, the refusal texts, exit codes.

## Test plan
Journey redirect (test/unit/guard-redirects.test.js), through the hooks as `hooks.json` starts them (`shell-gates`, `fact-guard`):
  1. every form of value 1, both tools: before `-n`, `-nm`, `--no-verify` on commit and `--no-verify` on push → refused; `git push 2>&1 -n` (a dry run) → passes
  2. value 3, each with a refused and a harmless second command → as today
  3. value 4: `echo a &>x git commit -n`, `git commit -m x &>log -n`, `echo a >& git commit -n` → refused
  4. value 4: `git commit -m x 2>&1; export GIT_CONFIG_COUNT=1` → passes, as today
  5. value 5: the gate table below; a subagent's `echo x >&out.txt` → passes
  6. value 6: the forms inside a quoted message, a comment or a `cat <<'EOF'` body → passes
  7. a line `# don't` before the bypass → refused; a comment after a redirect → the same answer as without the redirect
  8. `rtk git push 2>&1 --no-verify` and `echo $(git push 2>&1 --no-verify)` → refused; no "Read behind rtk" note for a line without rtk
  9. one case for each gate that reads a line: the gate table below
  10. from a subagent: `trickster story 2>&1 done 5`, `trickster story log 5 x 2>&1 --kind decision`, `trickster story 2>/dev/null answer 5 yes`, `trickster story < in done 5` (a `<`), `trickster story > "a b" done 5` (a quoted target), `gh variable 2>/dev/null set X`, `gh variable >|l set X` → refused
  11. the 63 everyday lines of `test/fixtures/guard-redirects-lines.md`, one table, both tools, as main conversation and as subagent → 57 pass; refused: `python 2>&1 x.py` and `node server.js &> out.log & sleep 2` (as today), the two `node … 2>&1 <<'EOF'` lines and the two lines whose comment names a skip flag, fixture lines 66 and 68 (new: all four are refused today without the redirect)
  12. passes: PowerShell `1..3 | % { Start-Sleep 30 } 2>&1` and `if ($a) { python }`; Bash `# don't`, a new line, `sleep 30 2>&1`

Gate table (rows 5 and 9); only a row that passes today counts as failing first:

| Gate | Exact command | Who | Setup | Today | After |
|---|---|---|---|---|---|
| git-flags | `git commit -m x 2>&1 -n` | main | none | passes | refused |
| git-flags, nesting | `bash >\|log -c "git commit -n"` | main | none | passes | refused |
| git-flags, subagent | `trickster audit 2>&1 --stories` | subagent | none | passes | refused |
| no-python | `python -m 2>&1 pdb` | main | none | passes | refused |
| shell-traps | `node 2>&1 <<'EOF'`, `x`, `EOF` (3 lines) | main | none | passes | refused |
| pr-format | `gh pr 2>&1 create --title x --body y` | main | a PR template with a `## ` heading | passes | refused |
| lost-worktree | `git 2>&1 commit -m x` | main | the folder is a worktree whose `.git` file was removed | passes | refused |
| wide-run | `npm 2>&1 test` | main | `origin/main` holds `prGate.ci` `github`; the test script is `node --test` | passes | refused |
| secret-read | `cat <&3 .env` | main | `.env` exists | refused | refused |
| fact-guard, write | `echo x >&.trickster/runs.jsonl` | subagent | none | passes | refused |

  13. main conversation: `trickster switch 2>&1 $name` → refused; without the variable, and `echo $name 2>&1` → passes
  14. from a subagent: `trickster story <&$fd done 5`, also `${fd}` and `"$fd"` → refused
  15. `git commit -m x 2>&1` with a clock an earlier hook of the process started → passes
  16. `</dev/null git commit -n`, `git </dev/null commit -n`, `git 2>/dev/null commit -n` → refused; without `-n` → passes

Test files: `test/unit/guard-redirects.test.js`

## Critique
Critic: spec-reviewer 26-12 at 3ec89679, 6 findings
- 1: one shared reading replaces the changed readers → Spec value 4
- 2: `parts` and `rawCalls` were not listed → Spec value 2
- 3: `fact-guard` cuts inside a redirect too → Spec value 2
- 4: a redirect's target stays among `fact-guard`'s words → Spec value 4
- 5: one joined list carries state between readings → Spec value 4
- 6: value 7 forbade refusals the fix must add → Spec value 7
Read as its builder 26-12 at 678114c2, 8 points, all taken: the redirect step changes only redirects, row 11's answers, row 1's flags, the third reading, the order and texts in `runGates`, the heredoc limit, one gate table, the names.
Owner: recommended answers, unattended 26-12, values 4aad69cc, main 1f0bd97da

## Status
Draft, 26-12; critiqued at 3ec89679, reworked 26-12; the owner-variable check added to value 4 while building (test row 13). Open questions: none.
tests first: 22458d46
