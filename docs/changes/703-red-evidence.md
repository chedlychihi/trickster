Red lane evidence (#703): check, ship, merge and the merge train share one cause writer. Records list the red lanes
and failed test files; their logs start with each failed file's own error and bounded output, with a lane tail when
file evidence is unavailable or the lane timed out. Passing files' output stays out of the evidence.

CI `check --no-post` prints the red log (each line behind `| `, the last `prGate.redLogBytes` bytes, default 65536) before its cause path. A handled red PR in the train still exits 0 and its
Needs-you line names the record, including records saved before a red group splits. One setting added (`prGate.redLogBytes`), no dependency.
