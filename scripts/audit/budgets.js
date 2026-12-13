// `node scripts/audit/budgets.js [--update]`: the table of every budget (#661; the rules: budget-rules.js, the counting by
// running: budget-runs.js). Tests: test/unit/budgets.test.js.
const path = require("node:path");
const Baseline = require("./baseline");
const Rules = require("./budget-rules");
const { measureRuns } = require("./budget-runs");
const { measureText, ceilingsOf, allowed, judge, next } = Rules;

const ROOT = path.join(__dirname, "..", "..");
const SYSTEM = process.platform;

/** The printed table as rows of cells; the seconds of a command stand on its programs row */
function rowsOf(counts, ceilings, seconds) {
  const rows = [["budget", "now", "ceiling", "allowed", "seconds (not judged)"]];
  for (const [key, n] of Object.entries(counts)) {
    const c = ceilings[key];
    rows.push([key, String(n), c === undefined ? "none yet" : String(c), c === undefined ? "" : String(allowed(key, c)), key.endsWith(".programs") ? String(seconds[key.slice(0, -9)] ?? "") : ""]);
  }
  return rows;
}

function main(argv) {
  const data = Baseline.read("budgets", ROOT);
  const { counts, seconds, text: started } = measureRuns();
  const text = { ...measureText(ROOT), ...started };
  const ceilings = ceilingsOf(data, SYSTEM);
  const rows = rowsOf({ ...text, ...counts }, ceilings, seconds);
  const width = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  for (const row of rows) process.stdout.write(`${row.map((cell, i) => cell.padEnd(width[i])).join("  ").trimEnd()}\n`);
  process.stdout.write(`system: ${SYSTEM}\n`);
  if (argv.includes("--update")) {
    const written = Baseline.write("budgets", { ...data, text: next(text, data.text), runs: { ...data.runs, [SYSTEM]: next(counts, data.runs?.[SYSTEM]) } }, ROOT);
    process.stdout.write(written ? "ceilings written to .trickster-baselines/budgets.json\n" : "ceilings unchanged\n");
  }
  const problems = judge({ ...text, ...counts }, ceilings);
  for (const problem of problems) process.stdout.write(`over: ${problem}\n`);
  process.exitCode = problems.length && !argv.includes("--update") ? 1 : 0;
}

module.exports = { ...Rules, measureRuns, rowsOf, SYSTEM };

if (require.main === module) main(process.argv.slice(2));
