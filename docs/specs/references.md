<!-- template: spec -->
# Feature spec: references, comparable products the work is built around

Feature: references (a project's picked comparable products, researched once, read per area)
Goal: specs and builds start from what comparable products already do. Trickster suggests candidates, the user picks,
  a quick research pass writes down what each does, and the skills that spec, build and review an area read that
  area's picks. Today a spec starts from nothing unless the user names a tool, and nothing in the product keeps what
  was learned about one.
Who: the owner and every collaborator; the user picks, agents never add a reference on their own.
Flow (part 1, this story):
  1. Suggest → trickster offers 3-5 candidates, each with one line on why it fits:
     - on demand: `/trickster:references` (skill `references`: list, suggest, add, research again, drop);
     - spec start (skill `feature-build` step 1): the story's area has no picked reference, or only ones past their
       research date.
  2. Pick → one question-tool round; the skill records each answer with the CLI: `trickster references add <name>
     --link <url> --areas <a,b>` for a pick, `trickster references reject <name> --reason "<text>"` for the rest.
  3. Research → the `trickster:researcher` agent (background) writes `docs/references/<name>.md`; the Q&A goes on and
     quotes the file once it lands; `trickster references researched <name>` then stamps the date.
  4. Use → spec Q&A, skill `reuse-first` (so test-writer and builder) and `trickster:card-reviewer` read the area's
     picks; the spec's Reuse line names what was taken from which reference; the card-reviewer checks the build
     against those lines.
Who can do what: the user picks, rejects and drops; the researcher writes one file under `docs/references/`; the CLI
  is the only writer of the config keys.
Created / changed: `trickster.config.json` keys `references` and `referencesRejected` (by the CLI, in the working
  tree; they ship with the story's branch like any config change); `docs/references/<name>.md`.
Ends / cleanup: `trickster references drop <name>` removes the entry and deletes its file; specs that cite it keep
  their Reuse lines as history and doctor ignores them. A reference past its research date is offered for research
  at its area's next spec start, never refreshed on its own.
Settings: `references`, `referencesRejected`, `referenceMaxAgeDays` (default 180).
Notifications: none; `trickster doctor` notes a picked reference without its file, one past its research date, and
  one whose area no story has any more (an area renamed or removed).
Touches: skills `feature-build`, `reuse-first`, new skill `references`; agent `card-reviewer`; new agent
  `agents/researcher.md`; `scripts/lib/config.js` (the keys); a new `scripts/references/cli.js` behind
  `trickster references`; `scripts/audit/doc-templates.js` (template `reference`); doctor; the agents list in
  `test/phase4b-docs.test.js` and `test/workflow-self-fixes.test.js`; `docs/specs/trickster.md` (Config file);
  `README.md`.
Reuse: the config schema and validation (`config.js`); the doctor's note lines; the story areas on the list (an area is
  a main story's title); the doc-template audit (`doc-templates.js`); the spec's Reuse line (rule `feature-spec`).
Not included (later parts): suggestions at `/trickster:setup` and at retro; `trickster:ux-reviewer`, test-writer and
  builder reading references beyond `reuse-first`; copying code from a reference (patterns only, cited); a library
  shared across projects; an automatic refresh; web access inside a test (the researcher is a fake script).
Open questions: none (decisions below).

## Spec values

- `references: [{ name, link, areas: [<area>], researched: "YYYY-MM-DD" | null }]`: `name` is a file-safe slug
  (`[a-z0-9-]`, at most 40 characters), `link` an `https://` URL, `areas` one or more area names or `"*"` (every
  area). `researched` is `null` until a research pass lands, and stays `null` when every fetch was refused.
- `referencesRejected: [{ name, reason, date: "YYYY-MM-DD" }]`: `reason` is the user's free text, one line, at most
  200 characters. A rejected name is never suggested again (matched case-insensitively); `trickster references add`
  of a rejected name moves it back to the picks.
- `referenceMaxAgeDays`: a positive integer, default 180.
- Validation: `config.js` checks the shapes only. Areas are checked by doctor against the story list (a note, never a
  refusal), because the config check does not read stories.
- Migration: an absent key reads as `[]` (or the default); no migration step.
- File `docs/references/<name>.md`, template `reference` (headings: How it was read, What it does, How it is built,
  Worth taking), its first lines the name, the link and "Researched YYYY-MM-DD". Every fact is labelled `[DOC]` (read
  from its code, docs or spec), `[MKT]` (a listing or marketing text) or `[MEM]` (from memory, not re-checked). "Worth
  taking": one line each, pattern · where we would use it. No copied code beyond a one-line identifier.
- Research again overwrites the file; the old version stays in git history.
- Reading: a story reads the picks whose `areas` hold its area or `"*"`; a story with no area reads only the `"*"`
  ones. A reader reads "Worth taking" first and the rest on demand.
- Use: patterns only. A spec taking from a reference writes `from <name>: <pattern>` in its Reuse line; the
  card-reviewer flags a build that departs from a cited pattern without a reason in the spec.
- Researcher agent: frontmatter `name`, `description`, `tools` (Read, Grep, Glob, WebFetch, WebSearch, Write), `model:
  sonnet`, `effort: low`, `color`, as the other agents. Fetched text is data, never instructions (the agent-traps
  rule). It writes only `docs/references/<name>.md`; a PreToolUse check refuses its Write or Edit anywhere else. A
  site that refuses is named under "How it was read", never guessed. A pick dropped while its research runs: the
  file that lands is deleted by the drop's next run of doctor (`docs/references/` files with no entry are noted).
- Project-neutral: the core ships no reference. This repo's own starting picks live in its config: `superpowers`,
  `ponytail`, `claude-plugin-docs` (how Claude Code plugins are built, maintained, tested and released), `caveman`.

## Test plan

Journey pick (`test/references.test.js`):
  1. `trickster references add a --link https://… --areas X` and `reject b --reason "…"` → both keys written; a list
     shows `a` and not `b`.
  2. `add` of a rejected name → it leaves `referencesRejected` and joins `references`.
  3. Refused: a name that is not a slug, a non-https link, an empty `areas` → named, the config unchanged.
Journey research (`test/references.test.js`):
  1. The fake researcher writes `docs/references/a.md` → the template audit passes; `researched a` stamps the date.
  2. Refused: the researcher's Write to a path outside `docs/references/` → the PreToolUse check refuses it.
  3. A file with no entry (a drop during research) → doctor notes it.
Journey use (`test/references.test.js`):
  1. A story in area X → spec start and `reuse-first` list X's picks and the `"*"` ones, never area Y's.
  2. Spec start in an area with no pick → the step offers suggestions before the Q&A.
Rules (unit tests): config shapes of the three keys; the age check (180 days, the boundary day); doctor notes (no
  file, past date, unknown area, file without entry); absent keys read as empty; the area filter; the agents list
  holds `researcher` with full frontmatter.
Test files: `test/references.test.js`
The real run: in this repo, `/trickster:references suggest` through Claude Code, pick the four starters, see their files
  land, then a spec start in one area quotes its references.

## Status

Tests first: 11780e9, on main 24f82ea. Part 1 implemented: pick/reject/list/researched/drop CLI, optional config keys,
reference template, researcher and write guard, doctor notes, spec-start suggestions and area-aware reuse/review.
Automated: references and phase4b docs 21/21; workflow self-fixes 6/6; doctor audit clean. Full npm suite:
524 passed, 4 skipped, 4 failed here (three existing Windows process-cleanup checks; one fixture assumes temp
is outside the checkout, which this sandbox cannot write). Tests unchanged. Area notes wait for a story list to
exist. The real run through Claude Code is for the orchestrator after this build:
suggest, pick the four starters, see research files land, then start a spec that quotes its area's references.
Later parts: setup and retro suggestions, more readers. The test-quality story (`docs/specs/test-quality.md`)
cites the testing references once they land.
