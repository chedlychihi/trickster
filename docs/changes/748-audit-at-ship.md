Audit at ship (#748): on the GitHub CI route `trickster ship` now runs the new-doc-problems audit on the changed files
and stops before the push (`Audit red:`), as on the local route; before, it first showed at merge.
Ship also judges it as the merge does: the base's config, and a branch's own lane credits a test timeout only when
approved in this clone; before, ship read the branch's config and passed what the merge refused.
