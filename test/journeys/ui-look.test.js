// Journey UI look (spec Test plan): a UI story's check starts the approved screenshot-lane server on the base and on
// the branch, takes before/after pictures of its pages, stores them on the story and stops the server's whole tree;
// without Playwright the lane is skipped and named; the merge gate waits for the user's Look OK. No Playwright needed:
// TRICKSTER_SCREENSHOTTER names a fake (test/helpers/fake-shooter.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { seed, command } = require("../helpers/lanes");
const { shipping, put, read } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

/** A UI project: server.js answers "<page.txt> <path>" after a short start, logging its pid; main says "before" */
async function uiProject(t, { server, story = true } = {}) {
  const port = await freePort();
  const serve = command("server.js");
  const p = shipping(t, { ui: { screenshotLane: { command: serve, url: `http://127.0.0.1:${port}`, pages: ["/", "/cart"] }, lookStep: true } });
  p.pids = path.join(p.dir, "server-pids.txt");
  t.after(() => {
    for (const pid of p.started()) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
  });
  p.started = () => (fs.existsSync(p.pids) ? fs.readFileSync(p.pids, "utf8").trim().split("\n").map(Number) : []);
  put(p.wt, "server.js", server || `const fs = require("node:fs");
fs.appendFileSync(${JSON.stringify(p.pids)}, process.pid + "\\n");
setTimeout(() => require("node:http").createServer((q, s) => s.end(fs.readFileSync("page.txt", "utf8").trim() + " " + q.url))
  .listen(${port}, "127.0.0.1"), 300);`);
  put(p.wt, "page.txt", "before");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "ui");
  p.git("reset", "--hard", "feature/x"); p.git("push", "-q", "origin", "main");
  p.commit("page.txt", "after");
  p.serve = serve;
  seed(p, [...p.config.lanes.map((lane) => lane.command), serve]);
  p.env.TRICKSTER_SCREENSHOTTER = path.join(ROOT, "test/helpers/fake-shooter.js");
  if (story) openStore(p.wt).change((list) => addStory(list, { title: "Cart page", kind: "chore", branch: "feature/x" }));
  return p;
}
const pictures = (p) => openStore(p.wt).read().items[0].pictures || [];

test("ui look: before/after pictures of every page on the story, the server tree stopped, no base worktree left", async (t) => {
  const p = await uiProject(t);
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /screenshots: green/, run.stderr);
  const shots = pictures(p);
  assert.deepEqual(shots.map((one) => one.label), ["before /", "before /cart", "after /", "after /cart"]);
  for (const shot of shots) {
    assert.ok(fs.existsSync(shot.path), shot.path);
    assert.equal(path.dirname(fs.realpathSync.native(shot.path)), fs.realpathSync.native(path.join(p.state, "pictures")));
    const [side, page] = shot.label.split(" ");
    assert.equal(fs.readFileSync(shot.path).subarray(8).toString(), `${side} ${page}`);
  }
  const pids = p.started();
  assert.equal(pids.length, 2, "one server per side");
  for (const pid of pids) assert.equal(alive(pid), false, `server ${pid} stopped`);
  assert.equal(p.git("worktree", "list", "--porcelain").match(/^worktree /gm).length, 2, "the base worktree is removed");
});

test("ui look: without Playwright the lane is skipped and named, the server never starts, the check stays green", async (t) => {
  const p = await uiProject(t);
  delete p.env.TRICKSTER_SCREENSHOTTER;
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /screenshots: skipped .*playwright/i);
  assert.deepEqual(p.started(), []); assert.deepEqual(pictures(p), []);
});

test("ui look: an unapproved server command is red and never runs; a server that exits is red at once", async (t) => {
  const p = await uiProject(t);
  seed(p);
  let run = p.run("check");
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /screenshots: red unapproved/); assert.deepEqual(p.started(), []);
  const q = await uiProject(t, { server: "process.exitCode = 3;" });
  const started = Date.now();
  run = q.run("check");
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /screenshots: red .*exited/);
  assert.ok(Date.now() - started < 20000); assert.deepEqual(pictures(q), []);
});

test("ui look: no story, or a project without ui, takes no pictures", async (t) => {
  const p = await uiProject(t, { story: false });
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr); assert.doesNotMatch(run.stdout, /screenshots/); assert.deepEqual(p.started(), []);
});

test("ui look: the merge gate waits for the user's look-ok after the pictures", async (t) => {
  const p = await uiProject(t);
  assert.equal(p.run("ship", p.args).status, 0);
  assert.equal(pictures(p).length, 4);
  let run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
  openStore(p.wt).record({ story: "1", kind: "look-ok", by: "you", data: { pr: 1 } });
  run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr);
  assert.equal(read(p.file)[0].state, "MERGED");
});
