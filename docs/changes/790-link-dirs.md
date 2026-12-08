Linked tool folders (#790): `setup --detect` proposes the ignored tool folders (`node_modules`, `.venv`, `venv`, folders a
lane runs a program from, and Python environments a lane names) as `devEnv.linkDirs`, and `doctor --setup` warns about any the merge gate's fresh worktree
would not link. Spec: [setup-sweep](../specs/setup-sweep.md).
