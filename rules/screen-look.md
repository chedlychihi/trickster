# Screen look: one file for the look and the parts

The **design system** of a project with screens (`ui.files`), in one file. The project's own file overrides this rule
(an `override` extension with `replaces: rule:screen-look`), so `trickster rule rule:screen-look` prints the right one.
No file yet: the first screen story makes it; nothing is refused.

| Section | Holds |
|---|---|
| Look | where colours, type sizes, spacing steps and corners stand (the style or token file), each by its name; light, dark or both |
| Parts | one row a part: name, use for, code |
| Patterns | what belongs together, in a few lines |

- A component library: one line with its address; a row only for what differs.
- No column for places, variants or pictures: they grow old; `trickster map uses <code>` gives the places.
- The PR that builds a new part adds its row, a renamed or deleted one changes it; the card-reviewer checks.

Its Look section also holds the picked palette as a table with the style file's names, and `## Type` the picked fonts (rule `colour-system`).

A screen starts from this list: every entry of a spec's `Components:` line begins with `same`, `variant` or `new`
(rule `component-sheet`).

## Type

- Load drawn pairs only, into `.trickster/handoffs/<id>-drafts/fonts/`; gone at the yes to the spec, the picked files
  once the builder has them.
- Until the build the pick is a line under `## Type` in the story's spec; the build writes `## Type` here, each job by its
  style file name.
- The picked font files and their licence stand in the project, never loaded from another server (a visitor's address
  goes to nobody). The pick is the yes to add them; the message says so.
- Picture check: `trickster shot --breaks` names a declared font that did not load (`break: font not loaded "<name>"`).
  A font written out, or a name without an `@font-face` with its file in the project, is a `fix`; the computer's own
  needs none.

## Example

### Look

Colours, type, spacing steps and corners: by name in `src/styles/tokens.css`. Light and dark.

### Parts

| Name | Use for | Code |
|---|---|---|
| List row | one thing in a list | `src/ui/Row` |
| Panel | a section with its header | `src/ui/Panel` |
| Chip | a short state or tag | `src/ui/Chip` |

### Patterns

A page is panels, each with a header. A list's sum row stands under its header.
