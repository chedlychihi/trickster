# Job card: one brief format for trickster:builder and Codex

After the spec is agreed and `trickster:test-writer`'s fact is recorded (or the card takes the tiny route), the main conversation reads
the code once and writes the card; `trickster story card save <id> <card.md> --for builder|codex|either [--route tiny|normal|risky]` saves it and prints its route (refused with a
section missing, on a main story (use its sub-stories), without a required `tests-written` fact, or a risky card without `## First real run`). A `trickster:builder` brief is only
`trickster story card brief <id>` ("Job card on story #<id>, branch <b>"); it reads the card with `card show <id>`.
A Codex card gets the sandbox and patch rules from skill `codex` appended (`trickster story card rules codex`).
The tiny route skips the fact at card time (never `--for codex`): its builder writes the failing-test commit and ends its report with the fact line, then the fix commit.
Visual-only fixes commit target values as a test source, compare the screen to Targets, and add no CSS unit test.

## The card's sections (a `## ` heading each)

- **Problem**: what is wrong or missing, in a few lines.
- **Files**: the files to change, one bullet each with a `path`, and the search that finds the rest.
- **Build**: one bullet per change, each naming its file in backticks (the review checks it).
- **Tests**: one bullet per test file or rule, the files in backticks; already failing, or the tiny-route builder writes them first.
  What this breaks elsewhere: the existing tests and config that assert the behaviour this card changes (git grep the old value or name), listed so tests-first updates them.
- **Spec values**: the spec's path and the exact values it fixes (texts, limits, names, who may do what), word for word.
  A screen change: the spec's `## Compare list`, word for word; `card brief` refuses without confirmed Targets.
- **Probe**: the last line of Problem (rule design-probe).
- **Don't touch**: files and folders other agents own (a `dir/**` or `dir/` covers everything under it).
- **Extras** (when needed): drawings, before / after pictures; target pictures: the spec's Targets line.
- **Failure modes** (a Files path under `runtime.protected`): crash halfway, stale state, two at once, a resumed agent,
  a manual change; each with its test or "n/a: <reason>".
- **Done**: the exact checks and files that must exist when the job is finished.
- **You'd accept when**: the spec's, copied; the hand-off ticks each with its proof.

Review (`trickster:card-reviewer`): `trickster story card review <card.md> <diff-stat.txt> --base origin/<base> --branch <b>`
(`git diff --stat origin/<base>...<branch>`): unmet Build / Tests bullets, files outside the card or in Don't touch,
"Tests first" before the code.

## Cloud build

`trickster story card brief <id> --cloud` adds this part (docs/specs/cloud-return.md):
The cloud is Linux and this project runs on Windows: keep the Windows rules.
- Paths passed to `import()` or a loader are file URLs (`pathToFileURL`); never a bare drive path (`C:/…`) in an
  environment value such as `NODE_OPTIONS`.
- Folder links are junctions, never file symlinks (a symlink fails with EPERM on Windows).
- Paths with spaces stay quoted: argument arrays, never a shell string.
- The Windows run stays a review step: the branch runs on Windows before its merge.
- Your last commit is the Status update only (`docs/specs/**.md`, `README.md`, {{history}}): the watcher reads it as the build's end.

## Rules for this job (read before anything)

The project: {{brief}} Other agents work in parallel on this computer: stay inside your own worktree and your files.

1. [codex] Read the project's `AGENTS.md` or `CLAUDE.md` and the files this job names.
1. [builder] Read only this card and the agent traps (`trickster rule rule:agent-traps`); other docs only when the card names them.
2. [builder] Your own worktree and branch, never the main checkout (skill `worktree`): `git fetch origin`, then
   `git worktree add -b <branch> {{wt}} origin/<base>` for a new branch; the branch the brief names already exists (it
   holds the spec and the failing tests): `git worktree add {{wt}} <branch>`. Never commit, merge or push on a protected branch; never `--no-verify`; no `git stash`.
3. Tests first: run the card's tests once, see them fail for the right reason, then change the code until they pass.
4. Before you finish: {{builderCheck}}
   For `touched` and `all`, `builderCheckOn` chooses PC or GitHub; affected test files run on the PC first in both settings. GitHub takes 3 to 8 minutes (at most 9); on Windows that stays the only run on Windows before merge when GitHub runs the larger check. `new` runs its test files on the PC; `none` runs nothing. Without the base's `prGate.ci: github`, both act as `touched`.
   Never the full suite or `npm test` while building; the full suite runs once at ship.
5. Docs: only the lines your change makes wrong, in the same branch; a doc at its size limit gets no new line (say so).
6. [builder] Commit on your branch (the message ends with the co-author line you were given). Only the card's end check with `builderCheckOn: github` may push and open its draft PR; ship takes it after review.
7. Write `{{prbody}}` in the project's PR template (`prGate.prTemplate`), every placeholder replaced.
8. [codex] Stop every process you started. Final answer: branch, commits, tests (numbers), then `## Open after this job`.
8. [builder] Stop every process you started. Hand-off in `{{handoff}}` ("Processes left: none"), then
   `trickster story handoff write <id> --status DONE --branch <b> --worktree <abs> --pr-body <abs> --tests <n/m>`;
   report in 12 lines at most, first `DONE…` (or `DONE_WITH_CONCERNS…` / `BLOCKED…`). The last line, after "Processes left": `fact: built branch=<b> commit=<sha>`; the hook records the built fact.
