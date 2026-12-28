// docs/specs/one-audit.md, journey ledger, part A1 (#1303): `trickster audit --topics` and `--record <file>`, and the
// ledger `.trickster-baselines/audit.json` that `map unused` obeys. The record file is { topic, items, minutes, declined: [keys] }.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { projectTemplate, ROOT } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const LEDGER = ".trickster-baselines/audit.json";
const template = projectTemplate();
test.after(() => template.dispose());

const body = (name) => `// ${name}\nmodule.exports = ${JSON.stringify(name)};\n`;

function sample(t) {
  const p = template.copy(t);
  p.put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
  p.commit = () => { p.git("add", "-A"); p.git("commit", "-q", "-m", "step"); };
  for (const name of ["alpha-part", "beta-part"]) p.put(`src/${name}.js`, body(name));
  for (let n = 1; n <= 4; n += 1) p.put(`test/t${n}.test.js`, "// a test\n");
  p.commit();
  p.run = (args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...env } });
  p.record = (data) => {
    const file = path.join(p.dir, "run.json");
    fs.writeFileSync(file, JSON.stringify({ topic: "dead weight", items: 2, minutes: 4, declined: [], ...data }));
    return p.run(["audit", "--record", file]);
  };
  p.recorded = (data) => { const run = p.record(data); assert.equal(run.status, 0, run.stderr); };
  p.unused = () => { const run = p.run(["map", "unused"]); assert.equal(run.status, 0, run.stderr); return run.stdout; };
  p.runsFile = () => path.join(require("../../scripts/lib/main-checkout").trustDir(p.main), "audit-runs.json");
  return p;
}
const decline = (p, file) => { p.recorded({ declined: [`dead weight: ${file}`] }); p.commit(); };

test("ledger: a declined row stays out, a row left open is shown again", { timeout: 120000 }, (t) => {
  const p = sample(t);
  decline(p, "src/alpha-part.js");
  const [left] = JSON.parse(fs.readFileSync(path.join(p.main, LEDGER), "utf8")).left;
  assert.equal(left.key, "dead weight: src/alpha-part.js");
  assert.ok(typeof left.hash === "string" && left.hash.length > 0, "the hash of the declined content");
  const out = p.unused();
  assert.doesNotMatch(out, /alpha-part/);
  assert.match(out, /src\/beta-part\.js/);
});

test("ledger: a renamed file stays declined", { timeout: 120000 }, (t) => {
  const p = sample(t);
  decline(p, "src/alpha-part.js");
  p.git("mv", "src/alpha-part.js", "src/gamma-part.js");
  p.commit();
  const out = p.unused();
  assert.doesNotMatch(out, /gamma-part/);
  assert.match(out, /src\/beta-part\.js/);
});

test("ledger: a file renamed and edited is offered again", { timeout: 120000 }, (t) => {
  const p = sample(t);
  decline(p, "src/alpha-part.js");
  p.git("mv", "src/alpha-part.js", "src/gamma-part.js");
  p.put("src/gamma-part.js", body("changed"));
  p.commit();
  assert.match(p.unused(), /src\/gamma-part\.js/);
});

test("ledger: changed content brings a declined row back, and a new no keeps it out", { timeout: 120000 }, (t) => {
  const p = sample(t);
  decline(p, "src/alpha-part.js");
  p.put("src/alpha-part.js", body("changed"));
  p.commit();
  assert.match(p.unused(), /src\/alpha-part\.js/);
  decline(p, "src/alpha-part.js");
  assert.doesNotMatch(p.unused(), /alpha-part/);
});

test("topics: each built topic with its start figures marked guess, and no GitHub call", { timeout: 120000 }, (t) => {
  const p = sample(t);
  const called = path.join(p.dir, "gh called");
  const gh = path.join(p.dir, "gh.js");
  fs.writeFileSync(gh, `require("node:fs").writeFileSync(${JSON.stringify(called)}, "");\n`);
  const run = p.run(["audit", "--topics"], { TRICKSTER_GH: gh });
  assert.equal(run.status, 0, run.stderr);
  for (const [topic, time] of [["dead weight", "5 min"], ["tests", "20 min"], ["documentation", "20 min"]]) {
    assert.match(run.stdout, new RegExp(`^${topic}: .*agent calls?, about .*\\b${time}\\b.*guess`, "m"), run.stdout);
  }
  assert.doesNotMatch(run.stdout, /^(screens|old specs):/m, "only built topics");
  assert.ok(!fs.existsSync(called), "gh was not called");
});

test("topics: after a run the time scales by today's count and tokens stay a guess", { timeout: 120000 }, (t) => {
  const p = sample(t);
  p.recorded({ topic: "tests", items: 2, minutes: 7 });
  const run = p.run(["audit", "--topics"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^tests: .*\b14 min\b.*guess/m, run.stdout);
});

test("record: a run goes to audit-runs.json in the trust folder and no tracked file changes", { timeout: 120000 }, (t) => {
  const p = sample(t);
  p.recorded({ items: 3, minutes: 6 });
  const data = JSON.parse(fs.readFileSync(p.runsFile(), "utf8"));
  const [run] = Array.isArray(data) ? data : data.runs;
  assert.equal(run.topic, "dead weight");
  assert.equal(run.items, 3);
  assert.equal(run.minutes, 6);
  assert.ok(run.date, "the date");
  assert.equal(p.git("status", "--porcelain").trim(), "");
});

test("record: a broken audit.json is named and nothing is written", { timeout: 120000 }, (t) => {
  const p = sample(t);
  p.put(LEDGER, "{ broken");
  const run = p.record({ declined: ["dead weight: src/alpha-part.js"] });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /\.trickster-baselines[\\/]audit\.json/);
  assert.equal(fs.readFileSync(path.join(p.main, LEDGER), "utf8"), "{ broken");
  assert.ok(!fs.existsSync(p.runsFile()), "no run is stored");
});

test("ledger: a declined part stays out, another part of its file shows, and changed content brings it back once", { timeout: 120000 }, (t) => {
  const p = sample(t);
  const parts = "function deadTotal() {}\nfunction deadRate() {}\nmodule.exports = { deadTotal, deadRate };\n";
  p.put("src/cart.js", parts);
  p.put("src/app.js", "require(\"./cart\");\n");
  p.commit();
  const key = "dead weight: src/cart.js: deadTotal";
  p.recorded({ declined: [key] });
  p.commit();
  let out = p.unused();
  assert.match(out, /\bdeadRate\b/, out);
  assert.doesNotMatch(out, /\bdeadTotal\b/, out);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.main, LEDGER), "utf8")).left[0].key, key);
  p.git("mv", "src/cart.js", "src/basket.js"); // moved unchanged: still declined, for that name only
  p.put("src/app.js", "require(\"./basket\");\n");
  p.commit();
  out = p.unused();
  assert.match(out, /\bdeadRate\b/, out);
  assert.doesNotMatch(out, /\bdeadTotal\b/, out);
  p.put("src/basket.js", `// changed\n${parts}`);
  p.commit();
  assert.match(p.unused(), /\bdeadTotal\b/);
  p.recorded({ declined: ["dead weight: src/basket.js: deadTotal"] });
  p.commit();
  assert.doesNotMatch(p.unused(), /\bdeadTotal\b/);
});
