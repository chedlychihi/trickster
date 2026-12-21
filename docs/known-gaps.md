# Known gaps

- Runner and lane worker both killed hard: the lane's processes live on (a watcher or a Windows job object would end them; none is built).
- Windows: a lane whose shell is gone while a backgrounded server runs on is not found after a hard-killed worker (the tree is found through its parent); POSIX ends it by a process-group kill.
- Windows: the lane pid the worker reports is checked only by its start time, not its parent (Linux also checks the parent).
