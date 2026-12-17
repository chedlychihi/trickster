// #706 (docs/specs/parallel-lanes.md): a temp project whose lanes mark their start and end, so what ran side by side is
// read from what happened, never from elapsed time.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { fixture, seed, put, read, command } = require("./lanes");

// lane.js <name> <starts to wait for> <lane whose result to wait for, or -> <exit code>
// A wait that never comes true marks "late" and ends the lane red after 30 s.
const LANE = `const fs = require("node:fs"); const path = require("node:path");
const [name, need, after, exit] = process.argv.slice(2);
const marks = ".trickster-count-marks";
const mark = (text) => fs.appendFileSync(marks, text + "\\n");
const lines = () => fs.readFileSync(marks, "utf8").split("\\n").filter(Boolean);
const record = () => { try { const dir = path.join("..", "my project", ".trickster", "checks");
  return JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir).filter((file) => file.endsWith(".json")).sort().at(-1)), "utf8")); } catch { return { lanes: [] }; } };
const until = async (ok) => { const end = Date.now() + 30000; while (!ok()) { if (Date.now() > end) { mark("late " + name); process.exit(1); }
  await new Promise((resolve) => setTimeout(resolve, 25)); } };
(async () => {
  mark("start " + name); console.log(name + " says hello");
  await until(() => lines().filter((line) => line.startsWith("start ")).length >= Number(need));
  if (after === "-" && Number(need) > 1) mark(name + " saw " + record().lanes.filter((lane) => lane.status === "running").length + " running");
  if (after !== "-") await until(() => ["green", "red"].includes(record().lanes.find((lane) => lane.name === after)?.status));
  console.log(name + " says bye"); mark("end " + name); process.exitCode = Number(exit);
})();`;
// hold.js <name> <pid file>: runs for a minute unless stopped
const HOLD = `const fs = require("node:fs"); const [name, pid] = process.argv.slice(2);
fs.writeFileSync(pid, String(process.pid)); fs.appendFileSync(".trickster-count-marks", "start " + name + "\\n");
setTimeout(() => fs.appendFileSync(".trickster-count-marks", "end " + name + "\\n"), 60000);`;

const lane = (name, need = 0, after = "-", exit = 0, extra = {}) =>
  ({ name, command: `${command("lane.js")} ${name} ${need} ${after} ${exit}`, files: [`${name}/**`], ...extra });

/** A committed, approved project with these lanes; `files` are added to it, `config` to its config */
function project(t, parallelLanes, lanes, { files = {}, config = {} } = {}) {
  const p = fixture(t, { lanes, fallbackLane: lanes[0].name, runtime: { parallelLanes }, ...config });
  for (const [file, text] of Object.entries({ "lane.js": LANE, "hold.js": HOLD, ...files })) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "parallel lanes");
  p.git("reset", "--hard", "feature/x");
  seed(p, [...lanes.map((one) => one.command), ...(config.prGate ? [config.prGate.localCheck] : [])]);
  return p;
}

const marks = (p) => { try { return fs.readFileSync(path.join(p.wt, ".trickster-count-marks"), "utf8").split("\n").filter(Boolean); } catch { return []; } };
/** The newest check record's lanes by name */
function records(p) {
  const dir = path.join(p.state, "checks");
  const file = fs.readdirSync(dir).filter((name) => name.endsWith(".json")).sort().at(-1);
  return Object.fromEntries(read(path.join(dir, file)).lanes.map((one) => [one.name, one]));
}

const FAKE = path.join(ROOT, "test", "helpers", "fake-cpu.js");
/** The environment of a check on a faked machine ("<usable>/<total>"); the real affinity is never set */
const machine = (p, cpus, extra = {}) => ({ ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${FAKE.replace(/\\/g, "/")}"`.trim(),
  FAKE_CPUS: cpus, TRICKSTER_AFFINITY: FAKE, FAKE_AFFINITY_LOG: path.join(p.dir, "affinity.jsonl"), ...extra });

/** runCheck as ship calls it (stop at the first red) */
function failFast(p) {
  const file = path.join(p.dir, "fail-fast.js");
  const need = (name) => JSON.stringify(path.join(ROOT, "scripts", ...name));
  fs.writeFileSync(file, `const { runCheck } = require(${need(["lanes", "check"])}); const { context } = require(${need(["ship", "context"])});
runCheck(context(process.cwd()), { all: true, failFast: true }, { post: false }).then((result) => { process.exitCode = result.code; });`);
  return spawnSync(process.execPath, [file], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
}

module.exports = { lane, project, marks, records, machine, failFast };
