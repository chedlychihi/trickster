// The "Slowest:" line of `trickster check` (spec switch-part-e, value 3): the 5 slowest test files of the lanes that ran
// when any took over 20 s. Tests: test/journeys/lanes.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const OVER_MS = 20000;
const TOP = 5;
const reporter = path.join(__dirname, "file-times.js");
const slash = (file) => file.replace(/\\/g, "/");

/** A temp file for one lane's times and the env that points the lane at it, the file-times reporter added to NODE_OPTIONS */
function timesSetup(env) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-times-"));
  const file = path.join(folder, "times.json");
  const options = `--test-reporter=spec --test-reporter-destination=stdout --test-reporter=${slash(reporter)} --test-reporter-destination=${slash(file)}`;
  return { folder, file, env: { ...env, TRICKSTER_FILE_TIMES: file, NODE_OPTIONS: [env.NODE_OPTIONS, options].filter(Boolean).join(" ") } };
}

/** { "<file>": ms } relative to root, then the temp folder removed; {} when the lane wrote nothing */
function readTimes({ folder, file }, root) {
  let times = {};
  try { times = JSON.parse(fs.readFileSync(file, "utf8")); } catch { times = {}; } // the lane wrote none
  try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (error) { console.error(`file times folder left: ${error.message}`); }
  const out = {};
  for (const [name, ms] of Object.entries(times)) {
    const relative = path.relative(root, name);
    out[slash(relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : name)] = ms;
  }
  return out;
}

/** The line for the lanes' file times ([{ file: ms }]), or "" when none took over 20 s */
function slowestLine(all) {
  const merged = {};
  for (const times of all) for (const [file, ms] of Object.entries(times || {})) merged[file] = Math.max(merged[file] || 0, ms);
  const sorted = Object.entries(merged).sort((a, b) => b[1] - a[1]);
  if (!sorted.length || sorted[0][1] <= OVER_MS) return "";
  return `Slowest: ${sorted.slice(0, TOP).map(([file, ms]) => `${file} ${Math.round(ms / 1000)} s`).join(", ")}`;
}

module.exports = { timesSetup, readTimes, slowestLine };
