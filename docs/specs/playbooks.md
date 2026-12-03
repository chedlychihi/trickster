<!-- template: spec -->
# Playbooks exist and are seen (#647)

Owner 03-12: no session of this repo ever read a playbook. Both files were missing, session start names only files that
exist, nothing created them and nothing said so. Q&A 03-12, all recommended.

## Spec values

1. `trickster setup` creates the files `playbook.team` and `playbook.owner` name (defaults
   `docs/rules/team-playbook.md`, `docs/rules/owner-playbook.md`) from the templates `rules/team-playbook.md` and
   `rules/owner-playbook.md`: the title and the `##` headings, with a one-line note of what goes there.
2. `trickster update` creates a missing one the same way, so projects already installed get them.
3. An existing file is never overwritten or edited. A configured path outside the project, or reached through a link or
   junction, inside `.git`, or holding a control character or line separator, is refused and nothing is written.
   `trickster update` resets such a configured path to the default and says so. `trickster doctor` prints a problem line
   per refused path. At session start a refused path gets one line naming it; the rest of the
   welcome stays.
4. A configured playbook that is missing gets one line at session start and one `trickster doctor` note, each naming the
   file: `Playbook missing: <file>: run trickster update`. The owner playbook's line shows on the owner's clone only.
5. This repo's own playbooks are written in this change; the owner's workflow rules move there from private memory.
6. (Owner 03-12) Every project gets the same split: CLAUDE.md keeps project facts and hard rules; working rules go to
   the team playbook, the owner's own workflow to the owner playbook. When a project's CLAUDE.md holds working rules,
   `/trickster:setup` and `/trickster:update` show a table (stays / team / owner) and move lines only on the owner's
   yes; the code never edits CLAUDE.md by itself. New corrections go to the right home (`rules/playbook-loop.md`).

## Test plan

- Setup in a fresh repo creates both files; a second run changes neither.
- Update creates a missing file and leaves an edited one byte for byte.
- A refused playbook path (outside, junction, `.git`, control characters) writes nothing there; update resets it.
- Session start and doctor name a missing playbook; with both present neither says anything; a non-owner clone never
  hears of the owner playbook.
- The setup and update skills describe the split table and the owner's yes; `rules/playbook-loop.md` names what stays
  in CLAUDE.md; setup (CLAUDE.md with a Workflow section) and update leave CLAUDE.md byte for byte.

## Status

03-12: built. Setup and update create missing template outlines; welcome and doctor name missing files with the
owner-only line filtered by identity. The skills require the split table and the owner's yes. Regression tests cover
preserved bytes, unsafe paths, interrupted creation and a competing writer; a fresh-repo run through this checkout's
CLI created both playbooks.
