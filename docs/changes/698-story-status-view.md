Story status view (#698, part 1a): `trickster story status [--json] [--no-file] [--since <ISO>]` prints the plan as one view built from
the story list, the facts, `view.json` and the running-check files alone (it never calls GitHub and never writes the list or the
facts): the phase line, the batch's steps, the stories in flight, Needs you and one `Not verified:` line. Each story has one of 19
state words (`merged`, `parked`, `check running`, `waiting merge, PR #n`, `no spec`, …) with at most one suffix (`, needs you`,
`, waits for #n`, `, silent <n> h`). The text is also written to `status.md` in the main checkout's state folder (an unwritable
file is a stderr warning, exit 0). Every printed field goes through `oneLine` (`scripts/story/text.js`): control, bidi and line
separator characters dropped, `| \` < > [ ]` made `/`. `shortTitle` moved to `text.js` (a colon head of 41-48 characters is now clipped to 40),
the running-check reader to `scripts/lib/check-runs.js` (the dashboard re-exports all of them), and `specSources` takes `budgetMs`.
