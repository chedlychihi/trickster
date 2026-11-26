<!-- template: reference -->
# Jira
https://support.atlassian.com/jira-software-cloud/docs/what-are-issue-types/

Researched 2026-11-25

## How it was read
- Given link: HTTP 404 [DOC].
- Read via WebFetch: https://support.atlassian.com/jira-cloud-administration/docs/what-are-issue-types/ (the renamed "work types" page) and https://support.atlassian.com/jira-cloud-administration/docs/configure-the-issue-type-hierarchy [DOC]. One WebSearch found them.
- Refused: confluence.atlassian.com issue-linking and resolutions pages redirected to a login (302 to auth.atlassian.com); not followed [DOC]. Links, resolutions, boards and backlog rows below are `[MEM]`, not re-checked.

## What it does
- Three default levels: Epic, standard (Story, Task, Bug), Sub-task [DOC]. A sub-task is child only and cannot have children [DOC].
- Parent and child are roles, not fixed types; one item shows up to 500 children [DOC].
- Work types separate categories of work for search, sort and tracking; software spaces ship Epic, Bug, Story, Task, Subtask [DOC].
- Premium and Enterprise add levels above Epic; a structure change breaks existing parent links and cannot be undone; removed-level types fall back to Story [DOC].
- Closing sets a resolution (Done, Won't Do, Duplicate, Cannot Reproduce); open items have none [MEM].
- Link types Blocks, Duplicates, Relates, Clones, with inward/outward names [MEM].
- Boards group by epic or assignee swimlanes; a backlog is a separate list; column constraints give WIP limits; epic progress is a bar of done children [MEM].
- Themes are usually components, labels or epics [MEM].

## How it is built
- Hierarchy is a numeric level per work type (1, 0, -1) with one parent link per item [DOC].
- Resolution is a field apart from status: status says where, resolution says why it ended [MEM].

## Worth taking
- Resolution separate from stage (done, duplicate, won't do, cannot reproduce) so a closed idea says why · story and step end states on the dashboard.
- Sub-task is leaf only, no deeper nesting · keeps "sub-stories one level" enforced by the model.
- Hierarchy change breaks links and asks for a confirm with computed impact · a story move or merge command.
- Epic progress as done/total of children on the parent card · main story card on the Board.
- Swimlane per epic on the board · Board grouped by main story.
