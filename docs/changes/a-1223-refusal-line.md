# A refusal says the way out (#1223)

The git guard changes texts only: it refuses what it refused before. `spec-ready` reads `## Parts` differently: only the first table is counted, and a part row outside it is named and stops.

| Change | Result |
|---|---|
| git-flags | A guarded command runs plainly on its own; text that only names it goes through the Write tool; a protected file changes only through its own command or by the user. |
| Parts table | `spec-ready` reads only the first table of `## Parts`, names the row that does not fit, and stops at a part row outside that table. |
| Story number | A new spec that does not name its story is named by its file, not "no spec found". |
| Critique lines | The refusal for unanswered findings shows how a finding line reads. |
| Behind its base | A merge refused with `merge.behindOk` on says why. |
