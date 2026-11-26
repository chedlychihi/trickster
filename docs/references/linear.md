<!-- template: reference -->
# Linear
https://linear.app/docs

Researched 2026-11-25

## How it was read
- WebFetch of https://linear.app/docs (index), then /docs/triage.md, /docs/parent-and-sub-issues.md, /docs/delete-archive-issues.md, /docs/board-layout.md [DOC]. No refusals.
- The sub-issues page carried a line addressed to AI agents (connect an MCP server); ignored as data.
- Issue relations and scope-split pages were not read; unknown.

## What it does
- Triage inbox per team (opt in under Team Settings): holds issues from integrations and from people outside the team [DOC] https://linear.app/docs/triage.md
- Triage owner rotates among chosen members, skipping inactive or out-of-office ones [DOC].
- Four exits per item: Accept (to default status), Decline (Canceled, optional reason), Mark duplicate (merges attachments and requests into the original, new one Canceled), Snooze (until a time or new activity) [DOC].
- Triage Rules (paid plans) set team, status, assignee, label, project or priority top-down; AI suggests labels and duplicates [DOC]. SLA: not mentioned there.
- Sub-issues: setting a sub-issue makes the other its parent; team setting closes the parent when all children are done, and children when the parent is done [DOC] https://linear.app/docs/parent-and-sub-issues.md. Depth limit and parent progress: not stated.
- Converting an issue to a project turns parent and children into plain project issues and drops the relations [DOC].
- Auto-close: issues not updated for a set period become Closed, subscribers notified, reopen by changing status [DOC] https://linear.app/docs/delete-archive-issues.md
- Auto-close pauses for items in an active cycle or unfinished project, with a future due date, active SLA, or open sub-issues [DOC].
- Auto-archive: closed, completed or canceled items archive after a set quiet period; no manual archive [DOC]. Deleted items kept 30 days [DOC].
- Board: default group by status; also project, priority, cycle, label; swimlanes add a second dimension (assignee, project, initiative); hide empty groups [DOC] https://linear.app/docs/board-layout.md. WIP limits: not covered.

## How it is built
- Statuses sit in fixed categories (triage, backlog, started, completed, canceled); Canceled covers decline and duplicate [DOC, inferred from triage text].
- Teams own workflow and automations; projects and initiatives sit above issues [MEM].

## Worth taking
- Inbox with four exits (accept, decline with reason, duplicate-merge, snooze) · trickster Inbox triage; an item always leaves with a reason.
- Duplicate merge moves the attached notes to the survivor · merging an idea into an existing story keeps its text.
- Auto-close stale items with notice, paused while active or with open children · Inbox and parked ideas older than N days.
- Parent closes when all children done · main/sub-story stage fact.
- Snooze until time or activity · "park" an idea without losing it.
