// Run records of the checks under the state folder, with retention.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, setAside, writeText } = require("./artifacts");
const { retainRuns } = require("./retention");

function read(file) {
  try { return fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse); } catch (error) {
    if (error.code === "ENOENT") return [];
    if (!(error instanceof SyntaxError)) throw error;
    console.error(`trickster: ${file} did not parse; moved aside as ${setAside(file)}`);
    return [];
  }
}
function appendRun(ctx, kind, { sha, lanes = [], status = "red", reason, started }) {
  const file = path.join(ctx.state, "runs.jsonl");
  withLock(file, () => {
    const rows = retainRuns(read(file), ctx.config.state);
    const row = { kind, branch: ctx.branch, sha, lanes, status, ...(reason ? { reason } : {}), seconds: (Date.now() - started) / 1000, at: new Date().toISOString() };
    // one atomic rewrite with the new row: a crash leaves the old log, never a half row
    writeText(file, [...rows, row].map((item) => `${JSON.stringify(item)}\n`).join(""));
  });
}
function main(args, cwd = process.cwd()) {
  let last = 20;
  if (args.length) {
    if (args.length !== 2 || args[0] !== "--last" || !/^[1-9]\d*$/.test(args[1])) throw new Error("runs [--last N]: N must be a positive integer");
    last = Number(args[1]);
  }
  const ctx = require("../ship/context").context(cwd);
  const file = path.join(ctx.state, "runs.jsonl");
  const rows = withLock(file, () => retainRuns(read(file), ctx.config.state));
  rows.slice(-last).forEach((row) => console.log(JSON.stringify(row)));
  return 0;
}

module.exports = { read, appendRun, main };
