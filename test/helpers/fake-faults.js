// Preloaded with --require into a CLI child (#1184): the faults the guard fixes refuse on. Each acts only when its variable is set.
// FAKE_GIT_FAIL = { match: [substrings, each found in some git argument], status, stderr, code, message }: that git call throws.
// FAKE_LANE_MARK = a file: one line per lane run. FAKE_LANE_BREAK = a file: overwritten with garbage when a lane runs.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");

if (process.env.FAKE_GIT_FAIL) {
  const fault = JSON.parse(process.env.FAKE_GIT_FAIL);
  const real = cp.execFileSync;
  cp.execFileSync = function (file, args, ...rest) {
    if (file !== "git" || !fault.match.every((want) => args.some((arg) => String(arg).includes(want)))) return real.call(this, file, args, ...rest);
    throw Object.assign(new Error(fault.message || "Command failed: git"), { status: fault.status ?? null, code: fault.code, stderr: fault.stderr || "", stdout: "" });
  };
}

if (process.env.FAKE_LANE_MARK || process.env.FAKE_LANE_BREAK) {
  const runner = require(path.join(__dirname, "..", "..", "scripts", "lanes", "runner.js"));
  const run = runner.runLane;
  runner.runLane = (...args) => {
    if (process.env.FAKE_LANE_MARK) fs.appendFileSync(process.env.FAKE_LANE_MARK, "lane\n");
    if (process.env.FAKE_LANE_BREAK) fs.writeFileSync(process.env.FAKE_LANE_BREAK, "{not a list");
    return run(...args);
  };
}
