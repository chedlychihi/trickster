- Only ideas, stories and tracks are left: main stories, parts, triage and the sweep commands are gone (#1192). A story has a checklist, a merge waits for its open lines, and Done means built. A story leaves without a merge by `trickster story put <x> into <y>` or `story end <id> answered|dropped --why "<text>"`; a hold names its end (`--after`, `--until` or `--ask`). The dashboard looks as before.

`/trickster:update` converts the list once, prints each count before and after and keeps the older copy; a count that differs puts it back. A main story that was done stays done; an open part with no branch, PR or agent becomes a line of its main story; a main story that only grouped ends as dropped; the track "General" goes. It raises the config format: commit `trickster.config.json` in a PR. Old commands print the new one for one release.

**The clean start**, once per project, after the update, with normal commands:

1. An agent reads the open entries and the old small finds against the code and writes one table: entry, proposal (keep, idea, put into, drop), reason, and for "already built" a file and line on the main branch. Of the old finds only risks and what someone meets in natural use become ideas; the rest is closed as "old list, not carried over" and stays searchable.
2. The table starts with both counts (open entries, old finds). The user says yes to all, to all but some, or no; before that nothing changes.
3. The main conversation runs the ends. A wrong one is taken back with `story reopen`.
