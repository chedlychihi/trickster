The python guard (#761) no longer refuses every python command: `-m <module>`, script files and `--version` run, so a
Python project's tests work. Still refused: a REPL, `-i`, `-m code|pdb|asyncio`, a program from stdin, a heredoc and `-c`.
A quoted interpreter path is now judged like a bare one.
