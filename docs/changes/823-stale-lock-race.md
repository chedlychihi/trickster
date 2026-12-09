Stale lock takeover (#823): a waiter that reads a stale lock now takes it over by an atomic rename, so two waiters can no longer both hold `withLock` or the coordinator lock.
