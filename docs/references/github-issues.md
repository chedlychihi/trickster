<!-- template: reference -->
# GitHub Issues
https://docs.github.com/en/issues

Researched 2026-11-25

## How it was read
- WebFetch of the hub https://docs.github.com/en/issues and three pages under it: adding sub-issues, linking a pull request to an issue, customizing the board layout [DOC]. No refusals.
- Not read: close reasons, issue dependencies, labels, stale handling (the hub has no stale page; stale bots are a separate Action, unread).

## What it does
- Sub-issues: up to 100 per parent, nested up to 8 levels [DOC] https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues
- Sub-issue progress shows in Projects; views can filter and group by parent issue [DOC].
- Closing keywords (close/fix/resolve and forms) in a PR description or commit close the issue when merged into the default branch only [DOC] https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue
- Unlink by deleting the keyword from the PR description [DOC].
- Board: group by a field gives horizontal sections like swimlanes; dragging an item sets the field; per-column card limit, highlighted when exceeded, advisory only and per view [DOC] https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/customizing-the-board-layout
- Field sums per column (count or number field) [DOC].
- Close reasons completed, not planned, duplicate; labels and milestones for themes [MEM].

## How it is built
- Issues are repo-scoped; Projects are a separate layer of views over issues, with custom fields (status etc.) [DOC, from hub summary].
- The PR-to-issue link is a keyword parsed at merge, so closing is a fact from the merge, not a manual click [DOC].

## Worth taking
- Close only on merge to the default branch, via a keyword in the PR · a story's merge/done fact, so "built or lost?" is answered by the PR.
- Column limit shown and highlighted but advisory · Board WIP hint without blocking.
- Group by parent, with progress count · Board grouped by main story.
- Close reason on the item (completed, not planned, duplicate) · step end states in the story list.
- Hard caps (100 children, 8 levels) · trickster's 5 main / 3 open sub caps, visible as a count.
