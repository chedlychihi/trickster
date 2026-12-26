# Real story descriptions in the story window (#1356)

A story says in plain words what it is, why, how it works for you and what changes, and where each part stands.

| Change | Result |
|---|---|
| Four rows | The story window shows What it is, Why, How it works for you and What changes (What changed once built); a row without text is left out, and the builders' notes open below. |
| Where it stands | One line a step: a label and a sentence. A story without lines says in one sentence where it is. |
| Waiting block | Shows only the question; the step and the part stand in the list. |
| Numbered parts | Parts may be numbers as well as letters, also in a job card's title. |
| Changed values | The spec-ready message for changed Spec values also says to check the four head lines. |
| Spec rule | The spec template has the four head lines (What it is, Why, How it works for you, What changes), and the spec review flags a missing or stale one. |
| Description | Title repetitions disappear; the whole known description stays in `own`, empty when nothing is known. |
| Spec agreement | Why and What changes supply `about`, else Feature and Goal; a description set by hand stays. |
| Window data | `explain` carries the four texts with older-description fallbacks and `stands`; lines gain `part`, `asks` and `top`. |
