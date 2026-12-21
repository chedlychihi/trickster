// Story #323 (docs/specs/load-safe-tests.md): product timeouts scale by TRICKSTER_LOAD_FACTOR, which the lanes set on a
// capped machine; the mergeability wait has an env seam. Temp folders hold spaces and non-ASCII letters (fixtures).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");

const FAKE = path.join(ROOT, "test", "helpers", "fake-cpu.js");

test("welcome: the orchestrate probe's timeout is 4 s, scaled by the load factor up to 11 s", { timeout: 20000 }, () => {
  const { orchestrateTimeout } = require(path.join(ROOT, "scripts", "hooks", "welcome.js"));
  assert.equal(typeof orchestrateTimeout, "function", "the welcome hook exports its probe timeout");
  assert.equal(orchestrateTimeout({}), 4000);
  assert.equal(orchestrateTimeout({ TRICKSTER_LOAD_FACTOR: "2" }), 8000);
  assert.equal(orchestrateTimeout({ TRICKSTER_LOAD_FACTOR: "3" }), 11000);
  assert.equal(orchestrateTimeout({ TRICKSTER_LOAD_FACTOR: "0.1" }), 4000, "below 1 is 1");
});

test("mergeability: TRICKSTER_MERGEABLE_WAIT_MS sets the wait, and the refusal names it", { timeout: 120000 }, (t) => {
  const { train } = require("../helpers/merge-train");
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGEABLE: "2:UNKNOWN", TRICKSTER_MERGEABLE_WAIT_MS: "1000" });
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  assert.match(`${run.stdout}\n${run.stderr}`, /mergeability is still UNKNOWN on GitHub after 1 s\b/);
});

/** the lane A script writes the factor it sees to factor.txt; the check runs with the faked cap ("usable/total") */
function factorSeen(t, cpus) {
  const { fixture, seed, put } = require("../helpers/lanes");
  const p = fixture(t);
  put(p.wt, "A.js", "require('node:fs').writeFileSync('factor.txt', String(process.env.TRICKSTER_LOAD_FACTOR));");
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nfactor.txt\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "lane A reports the factor");
  seed(p);
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${FAKE.replace(/\\/g, "/")}"`.trim(),
    FAKE_CPUS: cpus, TRICKSTER_AFFINITY: FAKE, FAKE_AFFINITY_LOG: path.join(p.main, "affinity.jsonl") };
  delete env.TRICKSTER_LOAD_FACTOR;
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--lane", "A"],
    { cwd: p.wt, env, encoding: "utf8", shell: false, windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const file = path.join(p.wt, "factor.txt");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "(no file)";
}

test("a capped check runs its lane with TRICKSTER_LOAD_FACTOR=3", { timeout: 180000 }, (t) => {
  assert.equal(factorSeen(t, "2/20"), "3");
});

test("an uncapped check sets no load factor on its lane", { timeout: 180000 }, (t) => {
  assert.equal(factorSeen(t, "20/20"), "undefined");
});
