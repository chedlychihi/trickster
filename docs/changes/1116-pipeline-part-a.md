# Main stories look after themselves, and the plan size is a setting (#1116, part A)

- A story given its first part is a main story, with no command and no limit (`stories.caps.mains` is gone). A part named as a parent stands for its own parent.
- A story with its own branch, PR or agreed spec keeps its card and merge, and is Done only when that and every part is.
- A main story whose parts are all done or dropped closes by itself; an open Done-when line or an Inbox part holds it. A part meets a line it moves or carries word for word.
- After the update, `trickster story upkeep` lists what would close; `trickster story upkeep --yes` closes it, once.
- A plan over `work.profiles.<name>.planSize` (3 to 5, default 3) warns and is taken.
- The format 20 migration step no longer loads the upkeep module on every config read: hooks stay under their module ceiling.
