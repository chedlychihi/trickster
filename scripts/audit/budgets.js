// Budgets that only go down (#661 step 1, docs/specs/structure.md value 2): one table of numbers, each counted and never
// timed, each with a ceiling in .trickster-baselines/budgets.json that a change may lower and never raise (raising one
// needs the owner and a reason in the PR). Two kinds, in one file: `text` (the characters of every agent's and skill's
// name and description and of the session-start text; the bytes of the installed folders, Windows line ends counted as
// Unix ones), the same on every system, and `runs.<system>` (programs started, files read, modules loaded by story show,
// story list, check and the hooks of one Bash command, scripts/audit/budget-runs.js) per system, since the same command
// starts other programs there; a system without a number yet is printed, never red. The kind of a number decides its
// slack: programs and files are exact, sizes and modules may go 5% over (rounded up). `node scripts/audit/budgets.js`
// prints every budget with its ceiling, the allowed number and the seconds (never judged); `--update` lowers this
// system's ceilings and adds the missing ones. Tests: test/unit/budgets.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Baseline = require("./baseline");
// The folders `update` saves (scripts/install/source.js PARTS), copied since requiring it makes an import cycle; the test compares them
const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"];
// Loaded when the table runs, by a computed path: `doctor --audit` (ship, the merge gate) never loads the sample project code
const measureRuns = () => require(path.join(__dirname, "budget-runs")).measureRuns();

const ROOT = path.join(__dirname, "..", "..");
const SYSTEM = process.platform;
const RULE = "a ceiling only goes down; raising it needs the owner and a reason in the PR";
const EXACT = /\.(programs|files)$/; // every other number is a size or a module count: 5% over is allowed
const SLACK = 0.05;

const walk = (folder, out = []) => {
  if (!fs.existsSync(folder)) return out;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
};
const unix = (text) => text.replace(/\r\n/g, "\n");
const field = (head, key) => (new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(head)?.[1] ?? "").trim(); // a one-line value, as every agent and skill writes it

/** { "sessionChars.descriptions", installedBytes } counted from the files under root */
function measureText(root) {
  let chars = 0;
  const heads = [...walk(path.join(root, "agents")).filter((file) => file.endsWith(".md")), ...walk(path.join(root, "skills")).filter((file) => path.basename(file) === "SKILL.md")];
  for (const file of heads) {
    const head = /^---\n([\s\S]*?)\n---/.exec(unix(fs.readFileSync(file, "utf8")))?.[1] ?? "";
    chars += field(head, "name").length + field(head, "description").length;
  }
  const installed = PARTS.flatMap((part) => (fs.existsSync(path.join(root, part)) && fs.statSync(path.join(root, part)).isFile() ? [path.join(root, part)] : walk(path.join(root, part))));
  return { "sessionChars.descriptions": chars, installedBytes: installed.reduce((sum, file) => sum + Buffer.byteLength(unix(fs.readFileSync(file, "utf8"))), 0) };
}

/** The ceilings that count on a system: the text ones and that system's counts by running */
const ceilingsOf = (data, system) => ({ ...(data.text || {}), ...(data.runs?.[system] || {}) });

/** The most a budget may be: its ceiling, plus 5% (rounded up) unless it counts programs or files */
const allowed = (key, ceiling) => (EXACT.test(key) ? ceiling : Math.ceil(ceiling * (1 + SLACK)));

/** The counts above what is allowed, as texts with the count, the ceiling and the allowed number; a budget without a ceiling is not judged */
const judge = (counts, ceilings) => Object.entries(counts).filter(([key, n]) => ceilings[key] !== undefined && n > allowed(key, ceilings[key]))
  .map(([key, n]) => `${key}: ${n}, ceiling ${ceilings[key]}, allowed ${allowed(key, ceilings[key])} (${RULE})`);

/** The ceilings after a run: each lowered to the count, never raised; a budget without one gets the count */
const next = (counts, ceilings = {}) => ({ ...ceilings, ...Object.fromEntries(Object.entries(counts).map(([key, n]) => [key, Math.min(n, ceilings[key] ?? n)])) });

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

module.exports = { PARTS, measureText, measureRuns, ceilingsOf, allowed, judge, next, rowsOf, SYSTEM };

if (require.main === module) main(process.argv.slice(2));
