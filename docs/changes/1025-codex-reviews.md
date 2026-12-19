Codex-built stories can receive card, security and isolation verdicts through `trickster codex review <story>`.
Enable roles per work profile with `codexReviews` (empty by default). Reviews run read-only at a pinned head with
the saved card and verified pinned reviewer text, and use the same verdict judge, rounds, lows and green-check gate
as Claude reviews. The command refuses subagents, supplied answers, malformed results, changed heads, revoked roles,
and branches changing reviewer or gate code. Merge output identifies verdicts from Codex. Sub-review lenses remain Claude.
