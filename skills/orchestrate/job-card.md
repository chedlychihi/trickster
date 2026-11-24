# Job card: one brief format for trickster:builder and Codex

After the spec is agreed and `trickster:test-writer`'s fact is recorded, the main conversation reads the code once and writes
the card; `trickster story card save <id> <card.md> --for builder|codex|either` saves it on the story (refused with a
section missing, on a main story (use its sub-stories), or without a required `tests-written` fact). A `trickster:builder` brief is only
`trickster story card brief <id>` ("Job card on story #<id>, branch <b>"); it reads the card with `card show <id>`.
A Codex card gets the sandbox and patch rules from skill `codex` appended (`trickster story card rules codex`).

## The card's sections (a `## ` heading each)

- **Problem**: what is wrong or missing, in a few lines.
- **Files**: the files to change, one bullet each with a `path`, and the search that finds the rest.
- **Build**: one bullet per change, each naming its file in backticks (the review checks it).
- **Tests**: one bullet per test file or rule, the files in backticks; they are already written and failing.
- **Spec values**: the spec's path and the exact values it fixes (texts, limits, names, who may do what), word for word.
- **Don't touch**: files and folders other agents own (a `dir/**` or `dir/` covers everything under it).
- **Extras** (when needed): drawings, before / after pictures.
- **Failure modes** (a Files path under `runtime.protected`): crash halfway, stale state, two at once, a resumed agent,
  a manual change; each with its test or "n/a: <reason>".
- **Done**: the exact checks and files that must exist when the job is finished.
- **You'd accept when**: the spec's, copied; the hand-off ticks each with its proof.

Review (`trickster:card-reviewer`): `trickster story card review <card.md> <diff-stat.txt> --base origin/<base> --branch <b>`
(`git diff --stat origin/<base>...<branch>`): unmet Build / Tests bullets, files outside the card or in Don't touch,
"Tests first" before the code.

## Rules for this job (read before anything)

The project: {{brief}} Other agents work in parallel on this computer: stay inside your own worktree and your files.

1. [codex] Read the project's `AGENTS.md` or `CLAUDE.md` and the files this job names.
1. [builder] Read only this card and the agent traps (`trickster rule rule:agent-traps`); other docs only when the card names them.
2. [builder] Your own worktree and branch, never the main checkout (skill `worktree`): `git fetch origin`, then
   `git worktree add -b <branch> {{wt}} origin/<base>` for a new branch; the branch the brief names already exists (it
   holds the spec and the failing tests): `git worktree add {{wt}} <branch>`. Never commit, merge or push on a protected branch; never `--no-verify`; no `git stash`.
3. Tests first: run the card's tests once, see them fail for the right reason, then change the code until they pass.
4. Before you finish: the test files the change affects, then `trickster doctor --audit`; no file past 800 lines.
5. Docs: only the lines your change makes wrong, in the same branch; a doc at its size limit gets no new line (say so).
6. [builder] Commit on your branch (the message ends with the co-author line you were given). Do NOT push and do NOT open a PR.
7. Write `{{prbody}}` in the project's PR template (`prGate.prTemplate`), every placeholder replaced.
8. [codex] Stop every process you started. Final answer: branch, commits, tests (numbers), then `## Open after this job`.
8. [builder] Stop every process you started. Hand-off in `{{handoff}}` ("Processes left: none"), then
   `trickster story handoff write <id> --status DONE --branch <b> --worktree <abs> --pr-body <abs> --tests <n/m>`;
   report in 12 lines at most, first `DONE…` (or `DONE_WITH_CONCERNS…` / `BLOCKED…`). The hook records the built fact.
