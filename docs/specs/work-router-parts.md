# Work router: lenses, the security-reviewer and the light path's replacement (stories #300, #310)

The detail of `docs/specs/work-router.md` that does not fit its size limit. That spec's rules win.

## Lens briefs (risky route)

- The card-reviewer started with the brief line `Lens: <name>` reads only `trickster rule rule:lens-<name>` and the
  diff; one quality verdict, no spec verdict; its verdict line carries `lens=<name>`.
- `rules/lens-windows-process.md`: paths compared through realpath (8.3 names, case), argument arrays never a shell
  string, every started child stopped, `process.exitCode` in a child that writes a lot, temp paths with spaces and
  non-ASCII letters, removal that retries and never throws, links refused when copying folders.
- `rules/lens-performance.md`: #270's checklist, only the items for what the project detects (web, API, DB);
  findings low unless measured. Until #270 is built: the web items of #270's log note (compression, caching, lazy
  images, pagination, no duplicate calls, timeouts).

## Security-reviewer (#310)

- `agents/security-reviewer.md`: read-only, tools as the card-reviewer, the strongest model (`model: opus`) at
  `effort: high` (owner 28-11). Input: the card, the hand-off, the branch.
- Checks, each a finding with file:line: hooks (what runs unasked, a bypass, an exit code that lets a refused action
  through); process starts (a shell string, `shell: true`, a program named by config or user input run unapproved,
  children left alive); allow lists (permissions widened, deny lists shortened, an approval skipped); secrets (in
  logs, URLs, test fixtures, the diff); paths (links followed, traversal out of the project, tests touching the
  real home).
- A finding that weakens a safety gate is must-fix. Report: rule `agent-reports`, 8 lines at most, the verdict line
  last (`verdict: … sha=<sha>`), "Processes left: none".

## The tiny route replaces the light path (owner 28-11)

- The tiny route keeps the light path's build chain: one `trickster:builder` writes `Tests first: <fix> (failing)`,
  records `tests-written --by builder` (now allowed on a tiny-route story), then the fix; it runs only the affected
  test files; `trickster check --light` runs the full suite once at ship; no spec-reviewer. In Light mode the main
  conversation is that builder.
- What goes: the light path's own qualifying rule (kind `fix`/`chore`, size `S`, visual-only Files); the route rule
  decides instead. A visual-only CSS fix over 20 lines is now normal.
- Kept: `LIGHT_EXCLUDED` (renamed nowhere; it is the risky core), the reviewer's numstat count (now 20 lines:
  over it, the finding `route up: normal: <n> lines`).
- Migration (`scripts/lib/migrations.js`, with its test): a saved card's `path: "light"` → the story's `route`
  `{ path: "tiny", by: "auto", why: "light path" }`; `prGate.lightPath` dropped from the config (a `false` there
  becomes `prGate.router.tinyMaxLines: 0`, so nothing is tiny by size); `card save --path light` is read as
  `--route tiny` with a note naming `--route`.
- Texts that name the light path move to the tiny route: `agents/builder.md`, `agents/test-writer.md`,
  `agents/card-reviewer.md`, rule `feature-spec` (Workflow 3), skills `orchestrate` (`notice.md`, `modes.md`,
  `job-card.md`), `feature-build`; spec `light-path.md` gets a first-line note "superseded by work-router.md".
