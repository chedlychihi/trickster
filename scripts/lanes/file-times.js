// Node test reporter: the duration of each test file's top-level tests, summed, written as { "<file>": ms } to the
// reporter's destination (the runner's TRICKSTER_FILE_TIMES file). Tests: test/journeys/lanes.test.js.
module.exports = async function* fileTimes(source) {
  const times = {};
  for await (const event of source) {
    if ((event.type !== "test:pass" && event.type !== "test:fail") || event.data.nesting !== 0 || !event.data.file) continue;
    times[event.data.file] = (times[event.data.file] || 0) + (event.data.details?.duration_ms || 0);
  }
  yield JSON.stringify(times);
};
