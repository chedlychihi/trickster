Story write log (#696, part 0a of #689): every tool write of `stories.json` now leaves a baseline line (`at`, `wrote` = sha256 of
the bytes written, `facts`, `cmd`) in the copies manifest `<state>/backups/list/manifest.jsonl`; the migrations and the update's
rollback leave one too. `trickster story check` and `story orchestrate` print one Needs-you line when the list or `facts.jsonl`
differs from the last tool write (`story check --json` has the key `outside`), with the two commands to look at it
(`trickster story restore`) or keep it (`trickster story restore --seen`, "Kept: the list as it is now"). A write that finds an
outside edit keeps it as a copy first. Text read from the manifest is cleaned before it is printed (control characters
stripped, 60 characters at most). It detects only: no gate, no repair, exit codes unchanged.
