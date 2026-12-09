// The dashboard can run in a terminal nobody watches: when it stops, nothing says why. installCrashLog writes uncaught
// errors, unhandled rejections, signals and the exit code to one small log (<state>/logs/dashboard.log, the one before
// kept as .1; logs expire after state.retentionDays).
// The server writes its per-route time lines there too (logTo). Tests: test/phase6-dashboard.test.js.
const fs = require("node:fs");
const path = require("node:path");

const SIGNALS = ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"];
const describe = (reason) => (reason instanceof Error ? reason.stack || String(reason) : String(reason));

/** write(text): one line appended to the dashboard log, the file before kept as .1 past maxBytes; never throws */
function logTo({ file, proc = process, now = () => new Date(), maxBytes = 100 * 1024 }) {
  return (text) => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (fs.existsSync(file) && fs.statSync(file).size > maxBytes) fs.renameSync(file, `${file}.1`);
      fs.appendFileSync(file, `${now().toISOString()} pid ${proc.pid}: ${text}\n`);
    } catch (error) {
      process.stderr.write(`trickster dashboard: crash log not written (${file}): ${error.message}\n`);
    }
  };
}

function installCrashLog({ file, proc = process, now, maxBytes } = {}) {
  const write = logTo({ file, proc, now, maxBytes });
  proc.on("uncaughtException", (error) => { write(`uncaught exception: ${describe(error)}`); proc.exit(1); });
  proc.on("unhandledRejection", (reason) => { write(`unhandled rejection: ${describe(reason)}`); proc.exit(1); });
  for (const signal of SIGNALS) proc.on(signal, () => write(`signal ${signal}`));
  proc.on("exit", (code) => write(`exit code ${code}`));
  return write;
}

module.exports = { installCrashLog, logTo };
