# Doc templates: one shape per kind of doc

- A doc moved to its template says so in its first line, `<!-- template: <name> -->`.
- `trickster doctor --audit` checks a marked doc's `## ` headings: all there, in the template's order. An unmarked
  doc is not checked.
- A section with nothing to say keeps its heading with one line ("None.").
- The core templates: `spec` (Spec values · Test plan · Status; `spec v3`: rule design-probe; `spec v4`: Use cases and User journeys first, rule feature-spec) and `module-note` (What it does · Agreed values ·
  Settings · Data · Why it is so · Tests · Folded specs; a living page in `docs/features/`: its second line is `Covers: <folders, patterns>`). A project adds its own as `docs/templates/<name>.md`: its `## ` headings are the order.

## Writing

For everything trickster writes or asks an agent to write; never a user's own words.

- Answer first.
- Two or more attributes: a table. Else bullets, or numbered steps.
- No paragraph over two sentences, anywhere.
- Each fact once: link, never copy.

## Spec (`docs/specs/`)

- The template of rule `feature-spec`, with `## Spec values`, `## Test plan` and `## Status`.
- `docs/parity.md` is the one parity checklist (one file); each feature's parity row goes there, never in a new checklist.

## Rule file

- One rule per line, under topic headings; each rule has one home, the others link it.

## Sizes

- The docs agents read every turn stay short: `trickster doctor --audit` keeps each under its ratchet
  (`.trickster-baselines/doc-sizes.json`); CLAUDE.md 8 KB at most; a new doc 15 KB at most.
- `--update-baseline` lowers a number, never raises it; a doc that truly needs more room gets its number raised by
  hand, with the reason in the PR.
- The cheap check (#910) refuses a changed doc over its limit and more than 400 bytes longer than on the merge base
  (spec 15 KB, rule, skill, agent 6 KB, other 15 KB; a spec's Critique, Status and Owner line not counted), and a new
  `.md` outside the known places (`docs.homes`). Old long docs stay. Knob `work.profiles.<name>.docs`: `growth`
  block, warn or off; `sizes` in KB.
