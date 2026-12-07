A red `node --test` lane reruns its failed files first (#700): `check` and `ship` keep them in the clone's trust folder; the next run
takes them first, and alone when nothing in the repository changed and the recorded run was complete (`<lane>: 1 failed file first,
then 33`). A green lane still means every file passed on that content. The merge gate, `--all` and `--no-post` ignore the record.
