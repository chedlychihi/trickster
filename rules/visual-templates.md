# Visual templates: the approved screens to start from

One look per kind of screen, shared by every part of a project. A new screen or a big change starts from the closest
approved screen of its kind and follows `web-design`; a small change follows the template and is looked at. A kind
without an approved screen starts from `web-design` and says so; the approved drawing becomes the template.

## Draft: three rough looks

For a new screen, or a big change (sections, columns, buttons or their order, what it shows):

1. **Start from the approved screen of its kind** (`## Approved screens`). Read `docs/rules/taste.md` first.
2. **A new screen or redesign: 3 rough looks**, different in idea, not in colour, the recommended one first; the user picks one or mixes, and only its sections are drafted (`ux-draw.md`), each with sample data that fills it
   (long names, many items, the empty state). No full page is drawn.
3. **Look first**: shoot each drawing (`trickster shot`, desktop first) and fix anything crowded before the owner sees it.
4. **Show them** with one line on what each is; the owner picks, or says what is off. In a spec Q&A the drawings
   go with that round's questions; never an undrawn layout question.
5. What is off is fixed and drawn again. Then build it tests-first from the accepted sections and the layout note; shoot the built screen and check it against them; once approved it becomes the approved screen of its kind.
   approved drawing; once approved it becomes the approved screen of its kind.
6. A small change (a text, a count, a fix that keeps the layout) follows the template, is drawn and self-checked.

## Showing screens

Drawn screens and previews go in the chat as pictures when the app shows images; in a terminal without images, the
files' paths and a one-line description. A picture is a PNG of `trickster shot`, never a description of a layout.

## What approved screens share

The checklist for a new screen or a redesign.

- What it is first, then the one thing to know in bold, and what it means in one small line under it.
- Parts split by separators; at most 5 buttons in a row; the main action first and filled.
- Columns, not sentences: 2-4 fields with short headers; counts in the header (`Roster (5/5)`, `Waiting (1)`).
- Icons in values, never in sentences; links behind their icon or word.
- A small last line with the count and the rule that applies.
- Dates as `04-11-2026`, weeks as `04-11 → 11-11-2026`, a relative time ("2 h ago") for "when".

By kind:

- **Pages and boards**: the hero first, cards below in order of what they ask; each section opens with a visual.
- **Lists and tables**: one row per thing, its name and one small line left, its action right; a count in the header.
- **Settings panels**: the heading and its status line; one part per setting (name, small line, its control beside);
  on / off in green or grey beside its line; going back last, alone.
- **Forms**: the result in bold under its type, details in small lines, items in groups with their count.
- **Answers and notices**: one line, what happened in bold; several items, one line each with its icon.

## Approved screens

The list is the project's own `docs/rules/approved-screens.md`, never in the core: one line each,
`kind · screen · start from · picture`. A new entry only when the owner approves a screen; none is proposed
beforehand. A project without the file starts from `web-design` alone.
