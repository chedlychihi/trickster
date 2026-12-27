A story with nothing built now warns about a shared file without stopping another story's card save, brief or ship (#1367).

| Rule | Result |
|---|---|
| Nothing built | No live card, a local branch with only spec/test changes, only spec/test files uncommitted, and no open PR; unread git or gh still counts as built. |
| Warning | One per story and file; no trial merge or duplicate note about undeclared files. |
| Catch-up and map | Drafts still get the merged base and appear in the map; freed drafts stay out of catch-up while their old cards remain void. |
