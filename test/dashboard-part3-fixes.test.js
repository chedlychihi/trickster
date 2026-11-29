// Dashboard part 3 (story #74), regression tests of the builder's fix round: a stopped check is logged `stopped`; lanes
// of an unapproved plan are `unrun` and drawn grey; Answer and Inbox triage need `expect`; the Needs-you strip escapes data-kind.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, gitIn } = require("./helpers/project");
const { fixture, seed, put, command, check } = require("./helpers/lanes");
const { board3, serve, post, json } = require("./helpers/board3");
const { laneDot, isRunning, resultOf } = require("../scripts/dashboard/run-rows");
const { needsBlock } = require("../scripts/dashboard/board");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(probe, what, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { const found = await probe(); if (found) return found; }
  throw new Error(`timed out waiting for ${what}`);
}
const runs = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));

test("Stop: the runs log gets status stopped, not red", async (t) => {
  const p = fixture(t);
  put(p.wt, "A.js", 'require("node:fs").writeFileSync("started", "x"); setInterval(() => {}, 1000);\n');
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nstarted\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "hold lane");
  p.home = path.join(p.dir, "home é"); fs.mkdirSync(p.home);
  seed(p);
  const checks = path.join(p.state, "checks");
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--all"], { cwd: p.wt, env: { ...process.env, HOME: p.home, USERPROFILE: p.home }, shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  const done = new Promise((resolve) => child.on("close", resolve));
  await until(() => fs.existsSync(path.join(p.wt, "started")), "lane A to start");
  const id = (await until(() => fs.readdirSync(checks).find((name) => name.endsWith(".json")), "the record")).slice(0, -5);
  fs.writeFileSync(path.join(checks, `${id}.stop`), JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  assert.equal(await done, 1);
  assert.deepEqual(runs(p).map((row) => row.status), ["stopped"]);
});

test("Unapproved plan: approved lanes are recorded unrun, drawn with the grey default dot, never a green check", (t) => {
  const p = fixture(t);
  seed(p, [p.config.lanes[1].command]); // B approved, A not
  assert.equal(check(p, ["--all"]).status, 1);
  const dir = path.join(p.state, "checks");
  const record = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((name) => name.endsWith(".json"))), "utf8"));
  assert.deepEqual(record.lanes.map((lane) => [lane.name, lane.status]), [["A", "red"], ["B", "unrun"]]);
  const dot = laneDot({ name: "B", status: "unrun" });
  assert.match(dot, /var\(--faint\)/);
  assert.doesNotMatch(dot, /✓|green/);
});

test("Answer and Inbox triage without expect are refused 400 'expect is required', after the text and field checks", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const answer = await post(dashboard, "/api/stories/11/answer", { text: "ok" });
  assert.equal(answer.status, 400, answer.body);
  assert.equal(json(answer).error, "expect is required");
  const triage = await post(dashboard, "/api/inbox/22/triage", { exit: "decline", reason: "no" });
  assert.equal(triage.status, 400, triage.body);
  assert.equal(json(triage).error, "expect is required");
  const badText = await post(dashboard, "/api/stories/11/answer", { text: " " });
  assert.match(json(badText).error, /^An answer is 1 to 2000 characters$/, "text is checked before expect");
  const badExit = await post(dashboard, "/api/inbox/22/triage", { exit: "nope" });
  assert.match(json(badExit).error, /^An Inbox exit is/, "fields are checked before expect");
});

test("Needs-you strip escapes data-kind", () => {
  const html = needsBlock([{ id: 1, text: "t", kind: 'a"b<', unblocks: 0, updatedAt: "x" }]);
  assert.match(html, /data-kind="a&quot;b&lt;"/);
  assert.doesNotMatch(html, /data-kind="a"b/);
  assert.match(needsBlock([]), /Nothing waits on you/, "no row and no Sweep row: the empty line");
});

// #341: a killed check leaves a lane "running"; its pid decides, the 12 h age only when the record has no pid.
const fresh = (pid) => ({ at: new Date(Date.now() - 60000).toISOString(), ...(pid === undefined ? {} : { pid }), lanes: [{ name: "unit", status: "running" }] });
async function exitedPid(t) {
  const child = spawn(process.execPath, ["-e", ""], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  await new Promise((resolve) => child.on("exit", resolve));
  return child.pid;
}

test("A 1-minute-old record with a running lane and a dead pid is not running and reads stopped", { timeout: 30000 }, async (t) => {
  const run = fresh(await exitedPid(t));
  assert.equal(isRunning(run), false);
  assert.equal(resultOf(run, Date.now()), "stopped");
});

test("A record with a live pid and a pending lane is running", () => {
  assert.equal(isRunning(fresh(process.pid)), true);
});

test("A record without pid under 12 h old with a pending lane is running", () => {
  assert.equal(isRunning(fresh()), true);
});
