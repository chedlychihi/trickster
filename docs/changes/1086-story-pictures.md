# A screen story keeps its own pictures (#1086)

- `story spec-ready <id> --agreed` adds each confirmed `Targets:` picture to the story as `Target: <name>`.
- `Draft:` and `Critic:` pictures are working pictures: at most 20 a story, left out of `look-shown` and the what-changed digest, removed seven days after the story is done or dropped. Pictures added with `--by you` stay.
- `trickster ship` refuses a screen change without an After picture newer than the branch's last screen commit, in every work profile. A `no picture: <reason>` line passes and is written into the PR body. The builder's stop uses the same rule.
