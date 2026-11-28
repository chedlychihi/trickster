// Journey UI look (spec Test plan): a UI story's check starts the approved screenshot-lane server on the base and on
// the branch, takes before/after pictures of its pages, stores them on the story and stops the server's whole tree;
// the pictures go through trickster shot's browser path (#287); without Chrome or Edge the lane is skipped and named; the
// merge gate waits for the user's Look OK. No browser needed: TRICKSTER_SCREENSHOTTER names a fake
// (test/helpers/fake-shooter.js), TRICKSTER_BROWSER a fake Chrome (test/helpers/fake-browser.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn, killIfOurs } = require("../helpers/project");
const { seed, command } = require("../helpers/lanes");
const { shipping, put, read } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { fakeBrowser } = require("../helpers/fake-browser");
const { until } = require("../helpers/dashboard-live");

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

/**
 * A UI project: server.js answers "<page.txt> <path>" after a short start, logging its pid; main says "before". It
 * needs the gitignored node_modules/marker, so the Before worktree works only with node_modules linked into it.
 */
async function uiProject(t, { server, story = true, ui = {} } = {}) {
  const port = await freePort();
  const serve = command("server.js");
  const lane = { command: serve, url: `http://127.0.0.1:${port}`, pages: ["/", "/cart"], ...ui };
  let p;
  // before shipping(): t.after runs in order, so the project folder is still there for the sweep
  t.after(() => { if (p?.started) killIfOurs(p.started(), p.dir); });
  p = shipping(t, { ui: { screenshotLane: lane, lookStep: true } });
  p.port = port;
  p.pids = path.join(p.dir, "server-pids.txt");
  // the base worktree goes in the temp folder: inside p.dir, both sides' servers run under it for the cleanup
  p.env.TEMP = p.env.TMP = p.env.TMPDIR = path.join(p.dir, "tmp");
  fs.mkdirSync(p.env.TEMP);
  p.started = () => (fs.existsSync(p.pids) ? fs.readFileSync(p.pids, "utf8").trim().split("\n").map(Number) : []);
  p.worktrees = () => p.git("worktree", "list", "--porcelain").match(/^worktree /gm).length;
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nnode_modules/\n");
  put(p.wt, "node_modules/marker/index.js", "module.exports = 'marker';\n");
  put(p.wt, "server.js", server || `const fs = require("node:fs");
require("marker");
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
  // a stopped process may still be ending under load: poll with a deadline, never check at once (#64)
  for (const pid of pids) await until(() => !alive(pid), 30000).catch(() => {});
  for (const pid of pids) assert.equal(alive(pid), false, `server ${pid} stopped`);
  assert.equal(p.worktrees(), 2, "the base worktree is removed");
  assert.ok(fs.existsSync(path.join(p.wt, "node_modules/marker/index.js")), "the linked node_modules survives the removal");
});

test("ui look: the pictures go through trickster shot's headless browser with the scrubbed environment only", async (t) => {
  const p = await uiProject(t);
  delete p.env.TRICKSTER_SCREENSHOTTER;
  const fake = fakeBrowser(p.dir, { height: 0 }); // no height: each picture carries the fallback note
  t.after(fake.kill);
  p.env.TRICKSTER_BROWSER = fake.file;
  p.env.SECRET_TOKEN = "s3cret";
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr + run.stdout); assert.match(run.stdout, /screenshots: green/);
  assert.match(run.stdout, /screenshots: http:\/\/127\.0\.0\.1:\d+\/cart: the page height was not measured/, "takeShot's note reaches the lane's output");
  assert.deepEqual(pictures(p).map((one) => fs.readFileSync(one.path).subarray(8).toString()), ["before /", "before /cart", "after /", "after /cart"]);
  const calls = fake.calls();
  assert.equal(calls.filter((call) => fake.flag(call, "screenshot")).length, 4, "one picture run per page and side");
  for (const call of calls) {
    assert.ok(call.args.includes("--headless=new"), call.args.join(" "));
    const profile = fake.flag(call, "user-data-dir");
    assert.ok(profile && path.isAbsolute(profile), `an absolute profile (${profile})`);
    assert.equal(fs.existsSync(profile), false, "the profile is removed");
    for (const name of ["SECRET_TOKEN", "FAKE_GH_FILE", "TRICKSTER_GH"]) assert.ok(!call.env.includes(name), `${name} reached the browser`);
    assert.notEqual(call.pid, process.pid);
  }
});

test("ui look: a url that already answers before the server starts is red; the server never starts", async (t) => {
  const p = await uiProject(t);
  const other = require("node:http").createServer((q, s) => s.end("someone else"));
  await new Promise((resolve) => other.listen(p.port, "127.0.0.1", resolve));
  t.after(() => other.close());
  const run = await p.start("check").done; // async: this process's server must keep answering
  assert.equal(run.code, 1); assert.match(run.output, /screenshots: red .*already answers/);
  assert.deepEqual(p.started(), []); assert.equal(p.worktrees(), 2);
});

test("ui look: a url off this machine or a page on another origin is red before anything starts", async (t) => {
  for (const ui of [{ url: "http://example.com:8080" }, { pages: ["/", "http://evil.test/x"] }, { pages: ["//evil.test/x"] }]) {
    const p = await uiProject(t, { ui });
    const run = p.run("check");
    assert.equal(run.status, 1, JSON.stringify(ui)); assert.match(run.stdout, /screenshots: red .*(loopback|origin)/, JSON.stringify(ui));
    assert.deepEqual(p.started(), []);
  }
});

test("ui look: a stale Before worktree of a dead check is removed first, never through its node_modules link", async (t) => {
  const p = await uiProject(t);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-before-4194000-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const stale = path.join(tmp, "base");
  p.git("worktree", "add", "--detach", "--quiet", stale, "main");
  fs.symlinkSync(path.join(p.wt, "node_modules"), path.join(stale, "node_modules"), "junction");
  assert.equal(p.worktrees(), 3);
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(p.worktrees(), 2); assert.equal(fs.existsSync(tmp), false);
  assert.ok(fs.existsSync(path.join(p.wt, "node_modules/marker/index.js")));
});

test("ui look: without Chrome or Edge the lane is skipped and named, the server never starts, the check stays green", async (t) => {
  const p = await uiProject(t);
  delete p.env.TRICKSTER_SCREENSHOTTER;
  p.env.TRICKSTER_BROWSER = path.join(p.dir, "no browser here.js"); // the named browser is missing: none found
  const run = p.run("check");
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /screenshots: skipped .*No Chrome or Edge found: screenshots are skipped; install one or set ui\.browser/);
  assert.deepEqual(p.started(), []); assert.deepEqual(pictures(p), []);
});

test("ui look: an unapproved server command is red and never runs; a server that exits is red at once", async (t) => {
  const p = await uiProject(t);
  seed(p);
  let run = p.run("check");
  assert.equal(run.status, 1); assert.match(run.stderr, /approve screenshot\b/); assert.deepEqual(p.started(), []);
  const q = await uiProject(t, { server: "process.exitCode = 3;" });
  run = q.run("check");
  // "exited", never the start wait's "did not answer within": red at the exit, proven by the reason, not a clock (#64)
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /screenshots: red .*exited/);
  assert.deepEqual(pictures(q), []);
  assert.equal(q.worktrees(), 2, "the base worktree is removed after a failed side");
  assert.ok(fs.existsSync(path.join(q.wt, "node_modules/marker/index.js")));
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
