Changelog fragments (#668): a story writes its history entry as its own file `docs/changes/<story id>-<slug>.md`
(`pr-<slug>.md` without a story), and `trickster changelog join [--version <heading>]` moves the fragments into
`CHANGELOG.md` at a release, newest commit first, then deletes them; two open branches never edit the same changelog
lines. The join refuses a link, non-UTF-8 text, a `#` heading, more than 40 lines, a stray folder entry and uncommitted
changes. A push that changes only fragments is a Status update (`statusOnly(file, folder)`). Config `changelog.fragments`:
the folder (default `docs/changes`) or `false` for direct edits. Spec: [changelog-fragments](../specs/changelog-fragments.md).
