# Job cards and docs trickster writes, structured and short (#895, #1091)

Spec: `docs/specs/job-cards-good-enough-for-agents.md`.

| What | Now |
|---|---|
| Card | three brief lines (`Goal`, `Why now`, `Done when`), a steps table, `Know this`, a risk table on risky jobs; one shape on every work profile |
| `story card check`, `save` | name each gap; `check` takes `--for` |
| `story card review` | `Unmet step <n>`; allowed files come from File, Test and `Also run` |
| Night size | distinct code files of the File column, over 4 is too big |
| Old saved cards | `card show` prints them; `brief`, `review` and `codex run` ask to save them again |
| Writing rule | `rules/doc-templates.md`, `## Writing` |
| Playbook | builders, test writers and Codex read `playbook.team` |

No config or state change. An older pinned copy reads a new card's files as none: save the card again after going back.
