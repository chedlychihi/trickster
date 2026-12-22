// #634: the dashboard and its watcher start at normal priority even when the starting process runs below normal
// (Windows children inherit the priority class; on the CI runner the test process is below normal, #452).
// Fixture as switch-part-c-start.test.js's ensure test; every child is stopped by its pid in t.after.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, saveCopy, killIfOurs, ROOT } = require("../helpers/project");
const { freePort, getJson } = require("../helpers/local-http");
const { scaled } = require("../../scripts/lib/load-factor");

const { PRIORITY_NORMAL, PRIORITY_BELOW_NORMAL } = os.constants.priority;

async function until(check, ms, why) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50))) if (await check()) return;
  throw new Error(`timed out waiting for ${why}`);
}

test("ensure started below normal: the dashboard and its watcher still run at normal priority (#634)", { timeout: scaled(360000), skip: process.platform !== "win32" && "the inherited priority class exists on Windows only; on POSIX an unprivileged child cannot lower its nice value" }, async (t) => {
  const own = os.getPriority(0);
  os.setPriority(0, PRIORITY_BELOW_NORMAL);
  t.after(() => { try { os.setPriority(0, own); } catch { /* restored best effort */ } });
  const port = await freePort();
  let p;
  const pids = [];
  t.after(() => { if (!p) return; try { pids.push(JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "dashboard.json"), "utf8")).pid); } catch { /* none started */ } killIfOurs(pids, p.dir); });
  p = project(t, { config: minimalConfig({ dashboard: { port } }) });
  saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") };
  const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "dashboard", "--ensure"], { cwd: p.wt, env, encoding: "utf8", windowsHide: true, timeout: scaled(150000) });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  const record = JSON.parse(fs.readFileSync(path.join(state, "dashboard.json"), "utf8"));
  pids.push(record.pid);
  const slow = scaled(require(path.join(ROOT, "scripts", "dashboard", "ensure.js")).waits.start);
  await until(async () => (await getJson(record.port, "/api/ping")) !== null, slow, "the dashboard's ping");
  let watcher = null;
  await until(() => { try { watcher = JSON.parse(fs.readFileSync(path.join(state, "watcher.pid"), "utf8")); return Number.isInteger(watcher.pid) && Boolean(watcher.start); } catch { return false; } }, slow, "the watcher's pid file");
  pids.push(watcher.pid);
  assert.equal(os.getPriority(record.pid), PRIORITY_NORMAL, "the dashboard runs at normal priority");
  assert.equal(os.getPriority(watcher.pid), PRIORITY_NORMAL, "the watcher runs at normal priority");
});
