// Node test reporter: the duration of each test file's top-level tests, summed, written as { "<file>": ms } to the
// reporter's destination (the runner's TRICKSTER_FILE_TIMES file). Tests: test/journeys/slowest.test.js.

// Loaded before the runner starts its test files: a `node --test` a test starts with process.env then gets neither
// this reporter nor the times file (it would overwrite the lane's times, or miscount its own --test-reporter).
const added = process.env.TRICKSTER_FILE_TIMES_OPTIONS;
if (added !== undefined) {
  const rest = (process.env.NODE_OPTIONS || "").replace(added, "").trim();
  if (rest) process.env.NODE_OPTIONS = rest; else delete process.env.NODE_OPTIONS;
  delete process.env.TRICKSTER_FILE_TIMES;
  delete process.env.TRICKSTER_FILE_TIMES_OPTIONS;
}

module.exports = async function* fileTimes(source) {
  const times = {};
  for await (const event of source) {
    if ((event.type !== "test:pass" && event.type !== "test:fail") || event.data.nesting !== 0 || !event.data.file) continue;
    times[event.data.file] = (times[event.data.file] || 0) + (event.data.details?.duration_ms || 0);
  }
  yield JSON.stringify(times);
};
