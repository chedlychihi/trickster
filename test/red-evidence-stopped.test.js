// Story #703 card review: a check that ends red with no red lane (a stopped lane) still saves each lane's output in its cause log.
// Real `trickster check --all`; the test writes the stop request the dashboard writes (as test/dashboard-part3-stop.test.js does).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, gitIn } = require("./helpers/project");
const { fixture, seed, put, command } = require("./helpers/lanes");

const CLI = path.join(ROOT, "bin", "trickster.js");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, ms = 60000) {
  for (const end = Date.now() + ms * Math.max(1, Number(process.env.TRICKSTER_LOAD_FACTOR) || 1); Date.now() < end; await sleep(50)) { const found = await check(); if (found) return found; }
  throw new Error(`timed out waiting for ${what}`);
}

test("a stopped check keeps the lane's output in the cause log", async (t) => {
  const p = fixture(t, { lanes: ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`], cache: true })) });
  put(p.wt, "A.js", `for (let i = 0; i < 3000; i++) console.log("line-" + i); console.log("STOPPED-LANE-MARKER " + "é".repeat(10)); require("node:fs").writeFileSync("started", "x"); setInterval(() => {}, 1000);\n`);
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nstarted\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "stop lane");
  const home = path.join(p.dir, "home é");
  fs.mkdirSync(home);
  seed(p);
  const child = spawn(process.execPath, [CLI, "check", "--all"], { cwd: p.wt, env: require("./helpers/slot-machine").freeEnv({ ...process.env, HOME: home, USERPROFILE: home }), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  let out = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (c) => { out += c; });
  const done = new Promise((resolve) => child.on("close", resolve));
  const checks = path.join(p.state, "checks");
  await until(() => fs.existsSync(path.join(p.wt, "started")), "the lane to start").catch((e) => { throw new Error(e.message + out); });
  const id = await until(() => fs.readdirSync(checks).find((name) => name.endsWith(".json"))?.slice(0, -5), "the running record");
  fs.writeFileSync(path.join(checks, `${id}.stop`), JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  assert.equal(await done, 1);
  const causes = path.join(p.trust, "causes");
  const logs = fs.readdirSync(causes).filter((name) => name.endsWith(".log"));
  assert.equal(logs.length, 1);
  const log = fs.readFileSync(path.join(causes, logs[0]), "utf8");
  assert.match(log, /STOPPED-LANE-MARKER/);
  // the marker line is 41 bytes (31 characters): the last 16,000 bytes start inside line-1404 (a character slice would keep it whole)
  assert.match(log, /line-1405\r?\n/);
  assert.doesNotMatch(log, /line-1404/, "the window is 16,000 bytes, not characters");
});
