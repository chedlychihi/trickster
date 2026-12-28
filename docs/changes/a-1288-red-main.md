# Only its repair merges onto a red main (#1288)

A red main held every pull request, and work built on it went red too. No switch and no setting is new.

| Change | Result |
|---|---|
| Hold | While main's own required check is red, other approved work waits with one line and merges by itself once main is green. |
| Repair | `trickster story add "Main is green again: <test>" --kind fix --repair`: main's failing test stands in for a new one. A review is always needed. |
| Call | `trickster next` names the failed job and test. An outage gets the rerun command instead. After 60 minutes with no repair it says it needs you. |

Only projects with `prGate.ci: github` and the `trickster-ci` workflow on their main. To merge anyway, use GitHub's merge button.
