On the dev channel, merging and both merge trains no longer require `.claude-plugin/plugin.json` (#764): they
release (Version commit, tag, dev-pin update) only when the base has that file and origin has a `v<x.y.z>-dev.<N>`
tag. A new plugin makes its first dev tag by hand.
