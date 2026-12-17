The `git-flags` hook also refuses removing or renaming git's `core` section and opening the git config in an editor,
which change `core.hooksPath` without naming it. A refused read of `core.hooksPath` now points to `trickster doctor --setup`, which shows whether the git hooks run (#792).
