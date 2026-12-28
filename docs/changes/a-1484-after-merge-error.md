# An error from GitHub right after a merge stops nothing (#1484)

`trickster merge` reads the pull request again when GitHub answers the merge with an error, and goes on when it is merged.
The version tag is tried up to three times. Before, the tag and the update were skipped.
