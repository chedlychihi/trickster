<!-- template: spec v4 -->
# The guard reads past a redirect (story #1371)

Feature: the shell guards read a command to its end, also past a redirect.
Goal: a flag that skips the commit checks is refused wherever it stands in the command.
Concepts: problem parser differential; design fail closed (refuse if either reading refuses); implementation shell redirection operators; code `parse` (`scripts/hooks/shell-traps.js`), `scan` (`scripts/hooks/shell-runs.js`), `parse` (`scripts/hooks/trust-guard.js`)
What it is: The guards no longer treat the `&` or `|` inside a redirect as the end of a command, so they check the words that follow it.
Why: `parse` ends a command at every `&`, also the one inside `2>&1`. `git commit -m x 2>&1 -n` and `git push 2>&1 --no-verify` pass, and the shell hands the flag to git.
How it works for you: A guarded flag after a redirect is refused like anywhere else; ordinary redirects stay silent.
What changes: An agent that skips the checks by accident or in a hurry is stopped; you can trust that it cannot. Route: risky (a safety hook).
Who: every agent and the main conversation, at every shell call.
Use case: a commit or push with a redirect before the flag that skips the git hooks.
Reuse: extends `parse` (`shell-traps.js`); `scan` (`shell-runs.js`) already keeps `>&` and `&>` whole and gains `>|`; the two readings extend `withCleaned`'s "judged as well as, never instead". `trickster map parts scripts/hooks`: not tried.
Not included: a flag held in a variable, brace expansion, an escaped letter (`\-n`) or splatting (deliberate evasion; the threat model is a careless agent).
Open questions: `fact-guard.js` also cuts at every `&` with its own split, so a subagent's `trickster story log 5 x 2>&1 --kind decision` passes today (tried). Fix it here too? Recommended: yes, as one more build item and a table row.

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
| A | A redirect ends no command in the guards' readers | 2 |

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
4. A line is judged in two readings, and either one can refuse: with the redirect inside its command, and cut at its `&` or `|` as today. This covers `&>` in a plain `sh`, and keeps every refusal of today.
5. `>&file`, `&>file`, `&>>file` and `>|file` are writes to that file, for every check that judges where a command writes. `>&1` and `>&-` write to no file.
6. Quoted text stays text: a commit message with `2>&1 -n` in it passes.
7. Nothing that is refused today passes afterwards, and no ordinary command is refused that passes today, except the forms of value 1 with a flag the guard refuses anyway.

## Touches
**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `scripts/hooks/shell-traps.js` `parse` | redirect operators; the second reading | `trapFor`; `git-flags.js` `refusal`; `no-python.js` `runsPython`; `wide-run.js` `commands` (its `plain` drops the new operator and target); `lost-worktree.js` `foldersOf` (each reading starts at the session folder); `story-refs.js` `ghRefWrite` |
| `scripts/hooks/shell-runs.js` `scan`, through `git-flags-nest.js` `nesting` | `>\|` cuts no command, both readings | `git-flags.js` `check`; `bodiesOf` (`agent-verbs.js`, `own-folders.js`) |
| `scripts/hooks/trust-guard.js` `parse` | only if a table row fails | `secret-read.js`, `secret-words.js` (`commandOf`), `fact-guard.js` |
| `docs/changes/1371-guard-redirects.md` | new note | none |

- Today `bash >|log -c "<guarded commit>"` passes (tried): `scan` cuts at the `|`. The `2>&1`, `<&3` and `&>` forms of it are refused.
- `secret-read.js` does not use `shell-traps.js`: it reads with `trust-guard.js`'s `parse`.
- `trust-guard.js`: its `&` cut hits `<&` and `&>`; three write forms tried, all refused today.

**Gone or changed**: changed `function parse` (A); changed `function scan` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/unit/shell-traps.test.js, test/unit/no-python.test.js, test/unit/phase1-hooks.test.js | keep | today's answers hold (value 7) | A |
| test/install/git-flags-nested.test.js, test/install/shell-runs.test.js, test/story/shell-runs-agent.test.js | keep | the nesting and substitution readings | A |
| test/install/setup-install.test.js, test/install/hook-unwrap.test.js, test/ship/story-branch-gates.test.js | keep | git-flags and story refs | A |
| test/install/wide-run.test.js, test/unit/lost-worktree.test.js, test/unit/lost-worktree-more.test.js, test/unit/lost-worktree-journey.test.js | keep | the other users of `parse` | A |
| test/unit/secret-read-gate.test.js, test/unit/rtk-guard.test.js, test/unit/hook-refusal-texts.test.js | keep | trust-guard's reader | A |

**Lanes**: unit, plus those the files select (`install`, `ship`, `story` hold hook tests).
**Build items**: 2 (`parse` with its users; `scan`); 3 with the open question.
**In flight**: open PRs #691, #692 and #693 change no file in `scripts/hooks/` (checked 26-12).

## Alternatives and non-goals
| Way | Result |
|---|---|
| Only teach the reader the redirect, one reading | rejected: lines refused today would pass, e.g. `echo a >& git commit -n` or `python 2>&1 x.py` |
| Refuse any guarded command that holds a redirect | rejected: refuses ordinary commands (value 7) |
| Redirect reading added beside today's | chosen: today's refusals hold by construction |

Non-goals: no new setting; no new message; no shared reader for the three splitters; `python 2>&1 x.py` stays refused as today.

## Design probe
Uncovered: the `fact-guard.js` split: Open questions; the evasion forms: Not included.
General form: every guard judges the redirect reading beside today's; one attack table runs against each reader.
Wins: closes the bypass now; a new redirect form is one table row.
Cost: a line with a redirect is read twice, inside git-flags' 2 s budget; time not measured.
Changeability: the operators live in `parse` and `scan`; the forms live in the test table.
Loop: the security review of #1369 opened it; the attack table closes it and notices a new form once it is a row.

## Rollout
No config or state format change. An older pinned copy reads as before. Undo: revert.

## Contract
- Changed: more lines with a redirect are refused, with today's messages.
- Kept: every refusal of today, the refusal texts, exit codes.

## Test plan
Journey redirect (test/unit/guard-redirects.test.js):
  1. every form of value 1 before `-n`, `-nm`, `--no-verify` on commit and push, both tools → refused
  2. value 3, each with a refused and a harmless second command → as today
  3. value 4: `echo a &>x git commit -n`, `git commit -m x &>log -n`, `echo a >& git commit -n` → refused
  4. value 5: each write form to a protected file → refused; to an ordinary file → passes
  5. value 6: the forms inside a quoted message → passes
  6. one case for each user of a reader, with its own refused word after `2>&1`; `bash >|log -c` with a guarded commit → refused
  7. ordinary commands with `2>&1`, `2>/dev/null`, `&>/dev/null`, `| tee` → same answer as before, `node --test <file> 2>&1` among them

Test files: `test/unit/guard-redirects.test.js`

## Status
Draft, 26-12. Open questions: one (`fact-guard.js`).
