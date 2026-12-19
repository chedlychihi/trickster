Clone workflow settings can now be changed with `trickster set <key> <value>` without editing the team config. Every worktree shares the trust-folder layer; `settings [--json]` shows effective values, sources and dates. Doctor and story orchestration show overrides alongside team values and name ignored entries or corrupt files.

The registry permits work-profile knobs and `heavySlots`, with existing schema validation. Gate, safety, format and unknown keys are refused. Settings writes reuse the switch command's owner check, lock and atomic replacement; agents cannot change settings or write the layer through file tools. `trickster work --checks` uses the layer for the active profile; `set --unset`, `unset` and `set --reset` restore team values.

Session scope and migration of the old `trickster.builderCheckOn` Git value remain for a later part.
