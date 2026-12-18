# Only rtk: how it is built (#908)

Part of docs/specs/only-rtk.md, which cites these rules as "Build rules a to k".

From the two safety reads of 13-12; they say how the values are built and change none of them.

a. Every program is started by its full path, with the new temp folder as working folder: `%SystemRoot%\System32\tar.exe` (`/usr/bin/tar` elsewhere; Git Bash's own `tar` reads no zip), the unpacked
   rtk, and `reg` in the PATH step shared with the shim. A `tar.exe` or `rtk.exe` in the project folder is never run.
b. "Runs by its bare name in a new shell" (value 4): on Windows the PATH is read again from the registry (user and machine), `rtk.exe` is looked up in it, and that file is run; so one `--rtk` is enough there.
c. No hook entry is written for any rtk, the user's own included, before that exact file answered `rtk hook check` on a fixed sample as expected; else one line with its version. The entry has a time limit.
d. `~/.trickster/rtk.json` says what is trickster's: a program at `~/.trickster/bin/rtk` that it names is ours whatever its version, so a second project or a clone with another table replaces nothing,
   re-records nothing and says "installed by trickster, version <x>". The record is written before the first change and completed step by step.
e. The record lists each Claude settings file that got the entry. A second `--rtk` under another `CLAUDE_CONFIG_DIR` adds the missing entry; `--remove-rtk` takes it out of every one and names one it cannot read.
   It deletes a program only at the path it computes itself, never at one read from the record, and takes the hook off before the program.
f. `--remove-shim` keeps the PATH entry while rtk is installed; `--remove-rtk` takes it away only when the record says rtk added it and no shim is left.
g. One lock in the home folder, not the clone's, is held for all writes of `--rtk` and `--remove-rtk`. The program is written under a temp name and renamed. A failure before that rename leaves nothing; after it, the
   record names what stands and a second `--rtk` finishes it.
h. Version and checksums are a constant in the code: no variable, setting or project file changes them. A test may move only the address, and only to `http://127.0.0.1:<port>`. The download stops above 20 MB.
i. `--rtk` and `--remove-rtk` refuse an agent in the command itself too, as `trickster profile` does, not only through Claude Code's question.
j. The merge waits for the recorded real run. Done 14-12 on Windows with the real 1.2.1 in a throwaway home: for a command an ask or deny rule names the step prints nothing, so Claude Code
   handles it as without a hook; the guard judges the typed command beside it (value 7). Per shortened command 257 ms with the step, 86 ms with rtk's own hook (median of 21).
k. Replacing rtk's own hook (value 5): only the command inside the entry changes, in the settings file in use, and only when the entry's matcher is exactly `Bash`; another matcher is
   named and nothing is written. The entry takes our timeout, and other hooks in it stay. The old command and timeout go into the record first, then the settings are written once, so a crash leaves
   a working hook. An `rtk hook claude` entry that `rtk init` adds again later is removed by the next `--rtk`; the record keeps the first one. `--remove-rtk` puts the old command back only
   when `rtk` still runs by its bare name, else it says in one line that it did not. A settings file of another Claude folder with an rtk hook is named and does not stop the run.
