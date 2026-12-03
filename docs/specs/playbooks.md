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
   junction, is refused and nothing is written.
4. A configured playbook that is missing gets one line at session start and one `trickster doctor` note, each naming the
   file: `Playbook missing: <file>: run trickster update`. The owner playbook's line shows on the owner's clone only.
5. This repo's own playbooks are written in this change; the owner's workflow rules move there from private memory.

## Test plan

- Setup in a fresh repo creates both files; a second run changes neither.
- Update creates a missing file and leaves an edited one byte for byte.
- A playbook path outside the project or through a junction writes nothing.
- Session start and doctor name a missing playbook; with both present neither says anything; a non-owner clone never
  hears of the owner playbook.

## Status

03-12: specced; building.
