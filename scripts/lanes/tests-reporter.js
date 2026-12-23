// #1260: one line per test that ran, for `tests run` (never the exit code: node --test can end with 0 when no name matches).
const slashed = (file) => String(file).replace(/\\/g, "/");

module.exports = async function* testsReporter(source) {
  for await (const { type, data } of source) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    if (data.details?.type === "suite" || data.skip !== undefined) continue;
    if (data.file && slashed(data.file).endsWith(slashed(data.name))) continue; // the file's own row
    yield "ran\n";
  }
};
