# A finished fix ships past files that merge cleanly (#1408)

A fix, including a kind like `fix`, now warns and continues when another story claims the same file and both branches merge cleanly.

| Case | Result |
|---|---|
| `docs/features/*.md` | The same pass for every story kind, including a page listed in its own later part |
| Other branch | Each existing local or origin copy must be readable and merge cleanly; at least one must have commits, including spec or test changes |
| Git failure or shared work missing from the base | Refused; an absent copy counts only when `rev-parse` exits 1 |
| Work copied from the other branch (cherry-pick, checkout of a file) | Refused: the same file on both branches that differs from the base |
| Later part's other files | Still refused; warnings say `declared by` or `changed by`, as refusals do |
