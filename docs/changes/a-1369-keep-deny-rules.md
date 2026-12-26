# An update never takes a deny rule away (#1369)

`trickster update` removed some deny rules from `.claude/settings.json`, even ones a project had written and committed.

| Change | Result |
|---|---|
| Update | It only adds trickster's own rules. Every deny rule already there stays, in its order. |
| Old setup rules | A project set up long ago may still hold the old text rules. They stay; delete them by hand if they block a command you want. |
| Notice | The "removed from ... permissions.deny" line is gone. |
| An old rule you removed, uncommitted | An update puts it back from the last commit; commit the removal to keep it. |
