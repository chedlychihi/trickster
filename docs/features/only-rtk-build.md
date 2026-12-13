# Only rtk: how it is built (#908)

Part of docs/specs/only-rtk.md, which cites these rules as "Build rules a to j".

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
j. The merge waits for the recorded real run: a command an ask rule names still asks, the guard still refuses with both hooks present, and how long the safety step takes per command.
