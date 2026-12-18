// Shared by the parts of test/journeys/lane-reuse*.test.js (#651, split by #708): three lanes A, B, C on a feature branch.
const path = require("node:path");
const assert = require("node:assert/strict");
const { fixture, seed, check, count, put, read, command } = require("./lanes");
const { gitIn } = require("./project");

const said = (done) => `${done.stdout}${done.stderr}`;
const NAMES = ["A", "B", "C"];
// counts its run; red while <name>/input.txt says BROKEN or the ignored flag .trickster-count-fail<name> exists;
// edits its own tracked input while the flag .trickster-count-edit<name> exists
const LANE = `const fs = require("node:fs"); const name = process.argv[2];
fs.appendFileSync(".trickster-count-" + name, "run\\n");
if (fs.existsSync(".trickster-count-edit" + name)) fs.appendFileSync(name + "/input.txt", " edited by the run");
if (fs.existsSync(".trickster-count-fail" + name) || fs.readFileSync(name + "/input.txt", "utf8").includes("BROKEN")) process.exitCode = 1;
`;
const laneOf = (name) => ({ name, command: `${command("lane.js")} ${name}`, files: [`${name}/**`], cache: false });

const commit = (p, files) => {
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A", "-f", "--", ...Object.keys(files));
  gitIn(p.wt, "commit", "-qm", `change ${Object.keys(files).join(" ")}`);
};
/** main holds three lanes; feature/x is one commit past it that touches all three, B holding `b` */
function three(t, { b = "changed", extra = {}, base = {} } = {}) {
  const p = fixture(t, { lanes: NAMES.map(laneOf), ...extra });
  seed(p);
  commit(p, { "lane.js": LANE, "C/input.txt": "one", ...base });
  p.git("reset", "-q", "--hard", "feature/x");
  commit(p, { "A/input.txt": "changed é", "B/input.txt": b, "C/input.txt": "changed" });
  return p;
}
const counts = (p) => NAMES.map((name) => count(p, name));
const green = (p, args) => { const done = check(p, args); assert.equal(done.status, 0, said(done)); return said(done); };
const red = (p, args) => { const done = check(p, args); assert.equal(done.status, 1, said(done)); return said(done); };
/** the first check is red on lane B alone: A and C ran green */
function redOnB(t, options = {}) {
  const p = three(t, { ...options, b: "BROKEN" });
  red(p);
  assert.deepEqual(counts(p), [1, 1, 1]);
  return p;
}
const fixB = (p, files = {}) => commit(p, { "B/input.txt": "fixed", ...files });
const setConfig = (p, change) => {
  const config = read(path.join(p.wt, "trickster.config.json"));
  change(config);
  commit(p, { "trickster.config.json": `${JSON.stringify(config, null, 2)}\n` });
};


module.exports = { said, NAMES, laneOf, commit, three, counts, green, red, redOnB, fixB, setConfig };
