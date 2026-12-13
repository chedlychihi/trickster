The setup check that runs in the background at session start always removes its lock: on a busy PC the lock could stay, and the test of it timed out on Windows (#926).
