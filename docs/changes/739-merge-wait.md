Merge waits for the required checks (#739): on the GitHub fallback route (a PR that touches `.github/` or
`trickster.config.json`, or whose diff cannot be read) `trickster merge <pr>` now waits for pending required checks up to
`prGate.ciWaitMinutes`, as the normal route does, then merges on green. `merge <pr> --no-wait` stops at once on either route.
