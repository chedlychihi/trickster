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
  decides instead. A visual-only CSS fix over `tinyMaxLines` lines is now normal.
- Kept: `LIGHT_EXCLUDED` (renamed nowhere; it is the risky core), the reviewer's numstat count outside test files,
  compared with the brief's `Route: tiny (at most <n> lines)`: over `<n>`, the finding `route up: normal: <m> lines`.
- Codex: a tiny card saved `--for codex` is refused: `#<id> is on the tiny route: its builder writes the test; save
  it --for builder, or --route normal for Codex` (owner 28-11). `--for either` on a tiny card is saved `--for
  builder` with a note (spec writer).
- Code: the route rule, its globs and reason texts go in a new `scripts/story/route.js` (`cards.js` is at 258 of 260
  lines; `saveCard` calls it, `lightPathRefusal` moves there). The `prGate.router` schema and defaults go in a new
  `scripts/lib/config-router.js` that `config.js` (259 lines) requires in place of the `lightPath` lines.

## Migration: config format 5 (owner 28-11)

- After #313 part 2 merges (it takes FORMAT 4): `scripts/lib/config.js` `FORMAT = 5`; `scripts/lib/migrations.js`
  gains one MIGRATIONS step `to: 5` (not a REPAIRS step: the schema refuses the old key once it is gone). Its
  test: `test/journeys/update.test.js`.
  - `config(raw)`: drops `prGate.lightPath`. A `false` there becomes `prGate.router: { tinyMaxLines: 0, tinyPaths:
    [] }`: nothing is tiny, risky still applies. An object (any `maxLines` or `sizes`) is dropped: the tiny limit is
    the default 20, not carried over.
  - `state(dir)`: each saved card JSON with `path: "light"` loses `path`; its story gets `route { path: "tiny", by:
    "auto", why: "light path" }`, unless it already has a route. A second run changes nothing.
  - `notice(raw)`, only when the key was there: `prGate.lightPath <old value as JSON> replaced by the tiny route: at
    most 20 changed lines (prGate.router.tinyMaxLines)`; for `false`: `prGate.lightPath false: nothing is tiny
    (prGate.router.tinyMaxLines 0, tinyPaths [])`.
  - The header comment's example at `migrations.js:8` drops `prGate.lightPath, #76` (it now has a step).
- `card save --path light` is read as `--route tiny` with a note naming `--route`; with `TRICKSTER_AGENT` it is
  refused as `--route` is.
- This repo's own `prGate.lightPath { maxLines: 150, sizes: ["S","M"] }` goes with the update; the notice names it.

## Texts (the light path's and #286's)

- No agent, skill or rule text names a line count: each reads the brief line `Route: tiny (at most <n> lines)` or
  `prGate.router.tinyMaxLines`. One comparison everywhere: tiny is at most `tinyMaxLines` lines (`<=`).
- `agents/card-reviewer.md:28` (#286): `git diff --numstat origin/<base>...<branch>` outside test files: over the
  brief's `Route: tiny (at most <n> lines)` is the finding `route up: normal: <m> lines`.
- `skills/orchestrate/notice.md:7` (#286): small changes take the tiny route at card save: docs only, or a Build
  expecting at most `prGate.router.tinyMaxLines` changed lines outside tests.
- Also moved to the tiny route: `agents/builder.md`, `agents/test-writer.md`, rule `feature-spec` (Workflow 2:
  "skipped on the tiny route"; Workflow 3), skills `orchestrate` (`modes.md`, `job-card.md`), `feature-build`;
  `scripts/story/facts.js:53` (`#<id> is not on the tiny route: the test-writer records tests-written`);
  `scripts/story/cli-cards.js` lines 2, 7 and 38-39 (usage `[--route tiny|normal|risky]`, the refusals name
  `--route`). Spec `light-path.md` gets a first-line note "superseded by work-router.md".
