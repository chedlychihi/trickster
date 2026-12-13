// Only the measuring runner gets this reporter. Test output is consumed, never mistaken for timing events.
module.exports = async function* whyReporter(source) {
  const tests = [];
  let testMs = 0;
  for await (const { type, data } of source) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    const ms = data.details?.duration_ms || 0;
    if (data.nesting === 0) testMs += ms;
    if (data.details?.type !== "suite") tests.push({ name: data.name, ms });
  }
  yield JSON.stringify({ tests, testMs });
};
