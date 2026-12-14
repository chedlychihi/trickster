// The "Slowest:" line of `trickster check` (spec switch-part-e, value 3): the 5 slowest test files of the lanes that ran
// when any took over 20 s. Tests: test/journeys/slowest.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const OVER_MS = 20000;
const TOP = 5;
const reporter = path.join(__dirname, "file-times.js");
const slash = (file) => file.replace(/\\/g, "/");

/** Private destinations for one lane's times and failures, with both reporters added to NODE_OPTIONS. */
function timesSetup(env) {
  const { NODE_TEST_CONTEXT, ...laneEnv } = env; // a lane is a new test runner, including when started by a test
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-times-"));
  const file = path.join(folder, "times.json");
  const failsFile = path.join(folder, "fails.jsonl");
  // quoted (NODE_OPTIONS splits on spaces); the reporter as a file URL (the ESM loader refuses a bare C:/ path)
  const options = `"--test-reporter=spec" "--test-reporter-destination=stdout" "--test-reporter=${pathToFileURL(reporter).href}" "--test-reporter-destination=${slash(file)}"`
    + ` "--test-reporter=${pathToFileURL(path.join(__dirname, "file-fails.js")).href}" "--test-reporter-destination=${slash(failsFile)}"`;
  return { folder, file, failsFile, env: { ...laneEnv, TRICKSTER_FILE_TIMES: file, TRICKSTER_FILE_TIMES_OPTIONS: options,
    NODE_OPTIONS: [env.NODE_OPTIONS, options].filter(Boolean).join(" ") } };
}

// a file gone since: its nearest folder is still resolved, else an 8.3 root never matches it (#776)
const real = (name) => { try { return fs.realpathSync.native(name); } catch { const up = path.dirname(name); return up === name ? name : path.join(real(up), path.basename(name)); } };

function relativeFile(root, name) {
  const relative = path.relative(real(root), real(path.resolve(root, name)));
  return slash(relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : name);
}

/** { "<file>": ms } relative to root, then the temp folder removed; {} when the lane wrote nothing */
function readTimes({ folder, file }, root) {
  let times = {};
  try { times = JSON.parse(fs.readFileSync(file, "utf8")); } catch { times = {}; } // best-effort timings: losing them only omits the slow-file hint
  try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (error) { console.error(`file times folder left: ${error.message}`); }
  const out = {};
  for (const [name, ms] of Object.entries(times)) {
    out[relativeFile(root, name)] = ms; // 8.3 short names and case (CLAUDE.md Windows rule)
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

module.exports = { timesSetup, readTimes, slowestLine, relativeFile };
