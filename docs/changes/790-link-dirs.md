Linked tool folders (#790): `setup --detect` proposes the ignored tool folders (`node_modules`, `.venv`, `venv` and folders
holding `pyvenv.cfg`) as `devEnv.linkDirs`, and `doctor --setup` warns about any the merge gate's fresh worktree would not
link. Other folders are added to `devEnv.linkDirs` by hand. Spec: [setup-sweep](../specs/setup-sweep.md).
