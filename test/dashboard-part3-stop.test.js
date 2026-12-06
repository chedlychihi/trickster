// Dashboard part 3 (docs/specs/dashboard-part3-routes.md, "Stop" and "The running record"; Test plan, journey Stop): the
// real `trickster check --all` in a temp project whose lane A starts a grandchild; the test writes the stop request the
// route writes and looks at what the check does. A second run waits on a lane lock a first run holds. HOME points to a
// temp folder (no real lock folder is touched); every process started is killed in a cleanup that runs on failure too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, gitIn } = require("./helpers/project");
const { fixture, seed, put, command } = require("./helpers/lanes");

const CLI = path.join(ROOT, "bin", "trickster.js");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Every wait is on its condition with a load-scaled deadline (the lanes set TRICKSTER_LOAD_FACTOR on a busy machine); a lane script
// holds far longer than any wait, so a slow start never meets a lane that already ended (#342 fix: the tail test timed out under load)
const LOAD = Math.max(1, Number(process.env.TRICKSTER_LOAD_FACTOR) || 1);
async function until(check, what, ms = 60000) {
  for (const end = Date.now() + ms * LOAD; Date.now() < end; await sleep(50)) { const found = await check(); if (found) return found; }
  throw new Error(`timed out waiting for ${what}`);
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

// lane A: a grandchild that lives on, its pid next to the worktree, then holds until killed
const TREE = `const { spawn } = require("node:child_process"); const fs = require("node:fs");
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
fs.writeFileSync("child.pid", String(child.pid)); fs.writeFileSync("lane.pid", String(process.pid));
setInterval(() => {}, 1000);
`;
// lane A: marks that it started, then holds until the test writes "release" next to the worktrees
const GATE = `const fs = require("node:fs"); const path = require("node:path");
const dir = path.resolve("..");
fs.writeFileSync(path.join(dir, "started-" + path.basename(process.cwd())), "x");
const deadline = Date.now() + 300000;
(function poll() { if (fs.existsSync(path.join(dir, "release")) || Date.now() > deadline) return; setTimeout(poll, 50); })();
`;

function setup(t, script) {
  const p = fixture(t, { lanes: ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`], cache: true })) });
  put(p.wt, "A.js", script);
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nchild.pid\nlane.pid\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "stop lanes");
  p.home = path.join(p.dir, "home é");
  fs.mkdirSync(p.home);
  p.release = () => { if (fs.existsSync(p.dir)) fs.writeFileSync(path.join(p.dir, "release"), "x"); };
  t.after(p.release);
  seed(p);
  p.checks = path.join(p.state, "checks");
  return p;
}
/** `trickster check --all` in a folder, not waited for: { out(), done (the exit code) } */
function start(t, p, cwd) {
  const child = spawn(process.execPath, [CLI, "check", "--all"], { cwd, env: require("./helpers/slot-machine").freeEnv({ ...process.env, HOME: p.home, USERPROFILE: p.home }), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  return { out: () => out, done: new Promise((resolve) => child.on("close", (code) => resolve(code))), child };
}
/** The running record of a branch: { id, record } once it names a pid, or null */
const recordOf = (p, branch) => {
  let names = [];
  try { names = fs.readdirSync(p.checks).filter((name) => name.endsWith(".json")); } catch { return null; }
  for (const name of names) {
    try {
      const record = JSON.parse(fs.readFileSync(path.join(p.checks, name), "utf8"));
      if (record.branch === branch && record.pid) return { id: name.slice(0, -5), record };
    } catch { /* being written */ }
  }
  return null;
};
const finalRecord = (p, id) => JSON.parse(fs.readFileSync(path.join(p.checks, `${id}.json`), "utf8"));

test("Stop: the request ends the lane's whole tree; lanes are stopped, never red; the request goes; the check exits 1", async (t) => {
  const p = setup(t, TREE);
  const run = start(t, p, p.wt);
  await until(() => fs.existsSync(path.join(p.wt, "child.pid")), "the lane to start its grandchild");
  const { id, record } = await until(() => recordOf(p, "feature/x"), "the running record (pid, branch) of the started check");
  assert.equal(typeof record.pid, "number");
  assert.deepEqual(record.lanes.map((lane) => lane.name), ["A", "B"], "every planned lane from the start");
  const grandchild = Number(fs.readFileSync(path.join(p.wt, "child.pid"), "utf8"));
  assert.ok(alive(grandchild));
  fs.writeFileSync(path.join(p.checks, `${id}.stop`), JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  assert.equal(await run.done, 1, run.out());
  await until(() => !alive(grandchild), "the grandchild to be gone");
  const after = finalRecord(p, id);
  assert.deepEqual(after.lanes.map((lane) => lane.status), ["stopped", "stopped"], "the running lane and the waiting one");
  assert.ok(after.stopped && after.stopped.by === "you" && Date.parse(after.stopped.at));
  assert.equal(fs.existsSync(path.join(p.checks, `${id}.stop`)), false, "the request is removed");
  assert.match(run.out(), /Stopped from the dashboard/);
});

test("Stop: a run that waits on a held lane lock ends its wait: lanes stopped, exit 1", async (t) => {
  const p = setup(t, GATE);
  p.wt2 = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "-b", "feature/y", p.wt2, "feature/x");
  const holder = start(t, p, p.wt);
  await until(() => fs.existsSync(path.join(p.dir, "started-wt one")), "the first run to hold lane A");
  const waiter = start(t, p, p.wt2);
  await until(() => /waiting for A/.test(waiter.out()), "the wait notice");
  const { id } = await until(() => recordOf(p, "feature/y"), "the waiting run's record (pid, branch)");
  fs.writeFileSync(path.join(p.checks, `${id}.stop`), JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  assert.equal(await waiter.done, 1, waiter.out());
  assert.deepEqual(finalRecord(p, id).lanes.map((lane) => lane.status), ["stopped", "stopped"]);
  assert.equal(fs.existsSync(path.join(p.checks, `${id}.stop`)), false);
  assert.equal(alive(holder.child.pid), true, "the lock holder is untouched");
  p.release();
  await holder.done;
});

test("Stop: a stop request older than 12 h is removed by the next check's clean-up", async (t) => {
  const p = setup(t, "process.exit(0);\n");
  fs.mkdirSync(p.checks, { recursive: true });
  const old = path.join(p.checks, "1000-old.stop");
  const fresh = path.join(p.checks, "1001-fresh.stop");
  for (const file of [old, fresh]) fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  const past = new Date(Date.now() - 13 * 3600000);
  fs.utimesSync(old, past, past);
  assert.equal(await start(t, p, p.wt).done, 0);
  assert.equal(fs.existsSync(old), false, "older than 12 h: removed");
  assert.equal(fs.existsSync(fresh), true, "a fresh request stays");
});

// #342 part 1 (docs/specs/board-redesign.md, "In flight band", Data source): while a lane runs, the lane worker writes
// its last 6 lines into the check record next to the lane (`tail`), at most once a second.
const TAIL = `const fs = require("node:fs"); const path = require("node:path");
for (let i = 1; i <= 10; i += 1) console.log("line " + i);
const dir = path.resolve("..");
const deadline = Date.now() + 300000;
(function poll() { if (fs.existsSync(path.join(dir, "release")) || Date.now() > deadline) return; setTimeout(poll, 50); })();
`;

test("tail: while lane A runs, its record carries the lane's last 6 lines, newest last", async (t) => {
  const p = setup(t, TAIL);
  const run = start(t, p, p.wt);
  const lines = (lane) => [].concat(lane?.tail ?? []).join("\n").split(/\r?\n/).filter(Boolean);
  const { record } = await until(() => {
    const found = recordOf(p, "feature/x");
    return found && lines(found.record.lanes[0]).includes("line 10") ? found : null;
  }, "lane A's tail in the running record");
  assert.equal(record.lanes[0].status, "running", "written while the lane runs");
  assert.deepEqual(lines(record.lanes[0]), ["line 5", "line 6", "line 7", "line 8", "line 9", "line 10"]);
  p.release();
  await run.done;
});
