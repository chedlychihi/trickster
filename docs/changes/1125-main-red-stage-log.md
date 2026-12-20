# 1125: main red on the stage-log tests

Root cause: the test's stage-log entries used a fixed date (2026-11-20), which passed the migration's 30-day keep window, so the migration correctly wrote no log; the tests now date the entries one day before the run.
