// #1208 part H (docs/specs/refuse-early.md value 9, Test plan "Journey old-dashboard"): after an update the old dashboard
// holds the port; the newer version's start must be answering there within 5 s, not after the old one's next look at the
// pin (a minute). Real dashboards from a pinned copy in a temp clone, on a free port, never 7777.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { project, minimalConfig, saveCopy, killIfOurs, PIN } = require("../helpers/project");
const { freePort } = require("../helpers/local-http");
const { pingOf } = require("../helpers/dashboard-key");
const { scaled } = require("../../scripts/lib/load-factor");

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
async function until(check, ms, why) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 100))) { const value = await check(); if (value) return value; }
  throw new Error(`timed out after ${ms} ms waiting for ${why}`);
}

test("an old dashboard holds the port, the newer version starts: the new one answers within 5 s", { timeout: 300000 }, async (t) => {
  let p;
  const children = [];
  // before project(): t.after runs in order, so the children are stopped and the folder swept while it is still there
  t.after(async () => {
    for (const { child, exited } of children) { try { child.kill(); } catch { /* gone */ } await exited; }
    if (p) killIfOurs(["dashboard.json", "watcher.pid"].map((name) => readJson(path.join(p.main, ".trickster", name))?.pid), p.dir);
  });
  const port = await freePort();
  p = project(t, { config: minimalConfig({ dashboard: { port } }) });
  const state = path.join(p.main, ".trickster");
  const copy = saveCopy(p.main);
  fs.writeFileSync(path.join(state, "pkg", "current.json"), JSON.stringify({ version: PIN }));
  const sha = () => readJson(path.join(state, "pkg", `v${PIN}.json`)).sha256;
  /** the pinned copy's dashboard as `dashboard --ensure` starts it */
  const start = () => {
    const child = spawn(process.execPath, [path.join(copy, "bin", "trickster.js"), "dashboard", "--watcher"], { cwd: p.main, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const run = { child, out: "", exited: new Promise((resolve) => child.on("exit", resolve)) };
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { run.out += chunk; });
    children.push(run);
    return run;
  };
  const oldSha = sha();
  const old = start();
  await until(async () => (await pingOf(port, p.main))?.pid === old.child.pid, scaled(60000), "the old dashboard to answer");
  assert.equal((await pingOf(port, p.main)).sha, oldSha);
  // the update: the clone's pinned copy is the newer one now
  saveCopy(p.main, { change: (dir) => fs.writeFileSync(path.join(dir, "newer é.txt"), "the newer version\n") });
  const newSha = sha();
  assert.notEqual(newSha, oldSha);
  const fresh = start();
  let answer = null;
  await until(async () => (answer = await pingOf(port, p.main))?.sha === newSha, scaled(5000), "the new dashboard to answer on the port")
    .catch((error) => { throw new Error(`${error.message}; pid ${answer?.pid} (the old one: ${old.child.pid}) answers; the new start said: ${fresh.out}`); });
  assert.notEqual(answer.pid, old.child.pid);
});
