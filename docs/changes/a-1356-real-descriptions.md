# Story descriptions, part 1 (#1356)

The story window's data now carries plain explanations and the parts that wait for an answer.

| Change | Result |
|---|---|
| Description | Title repetitions disappear; the whole known description remains in `own`, or an empty text when nothing is known. |
| Explanations | `explain` carries the spec's four head texts with older-description fallbacks; only a filed text's `what` is shortened, with the whole in notes. |
| Standing | Stories without lines carry the computed `stands` sentence, using the existing stage and needs list. |
| Questions | Lines gain `part`, the whole `asks`, and `top` for the head's question; a question for an open part uses that part's line. |
| Spec agreement | Why and What changes supply `about`, else Feature and Goal; a description set by hand stays. |
| Current window | Existing description, notes and task text fields remain available for the current rendering. |

The window rendering, spec-ready message and writing rules follow in separate work.
