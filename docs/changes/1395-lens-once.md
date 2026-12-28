# The two lens reviews of risky work run once per night or batch (#1395)

- `trickster next` no longer names `Lens: windows-process` and `Lens: performance` for each risky story; card-reviewer and security-reviewer stay required.
- The pair runs once, over all risky changes merged since the last pair, at the end of a batch or night run; a finding becomes its own story.
- The pair is two runs of `trickster:module-reviewer`: the start hook refuses a card-reviewer that names no story.
