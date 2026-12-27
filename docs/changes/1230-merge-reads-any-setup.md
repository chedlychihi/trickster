# Merging works with unusual project setups (#1230)

- A team or owner playbook kept outside the repository no longer stops every merge with "diff not read".
- A very large change or search result (over 32 MB) is now read whole instead of stopping the merge.
- A changed playbook now asks for the security review however the config spells its path: absolute, through the main checkout or a worktree, other letter case, an 8.3 name or a junction.
- A change that git really cannot read still stops the merge.
