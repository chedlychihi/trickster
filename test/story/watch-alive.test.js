// #1375 review round: when a watch counts as alive, what a dead or orphaned one leaves behind, and what a live one may
// count as told (docs/specs/next-step-starts.md, value 4).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { world, until, script, put, shipped, stoppedSecond } = require("../helpers/next-step");
const { ROOT } = require("../helpers/project");
const { routeOf } = require("../helpers/review-hook");
const { pidAlive } = require("../../scripts/lib/parent-watch");
const results = require("../../scripts/story/watch-results");

const T = { timeout: 120000 };
const DEAD = 2147483646; // no process can hold it
const BIN = path.join(ROOT, "bin", "trickster.js");
const asked = /agents --watch --session s1/;
const stop = (p) => spawnSync(process.execPath, [script("watch-ask")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "Stop", session_id: "s1" }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } }).stdout.trim();
const dayOld = (file) => { const at = new Date(Date.now() - 86400000); fs.utimesSync(file, at, at); };
const mark = (p, session, pid) => { const file = results.markerOf(p.state, session); put(p.state, path.basename(file), JSON.stringify({ pid })); return file; };

test("a day-old marker is no watch, whatever process has its pid now: one session and all sessions", T, (t) => {
  const p = world(t);
  for (const session of ["s1", null]) {
    const file = mark(p, session, process.ppid);
    assert.equal(results.watched(p.state, "s1"), true);
    dayOld(file);
    assert.equal(results.watched(p.state, "s1"), false, String(session));
    fs.rmSync(file);
  }
});

test("a killed watch does not silence Stop: it asks again for the same pending run", T, (t) => {
  const p = world(t);
  shipped(p, "pending");
  assert.match(stop(p), asked);
  const file = mark(p, "s1", DEAD);
  assert.match(stop(p), asked);
  assert.equal(fs.existsSync(file), false);
  assert.equal(stop(p), "", "no marker left: asked once");
});

test("an open question is asked again after a watch ended", T, (t) => {
  const p = world(t);
  p.idle();
  p.story("step", "add", "1", "question", "Which one?");
  assert.match(stop(p), /A question of .*A change.* is open/);
  assert.equal(stop(p), "");
  results.forget(p.state, "asked", "s1"); // what a watch does when it ends
  assert.match(stop(p), /A question of/);
});

for (const [name, text, held] of [["a story on hold for the user's answer", "Which one?", true], ["a round-cap question", "Round cap: #1 had three rounds", false]]) {
  test(`${name} asks for a watch once: no watch can answer it`, T, (t) => {
    const p = world(t);
    p.idle();
    p.story("step", "add", "1", "question", text);
    if (held) p.story("hold", "1", "your answer", "--ask");
    assert.match(stop(p), /A question of/);
    results.forget(p.state, "asked", "s1");
    assert.equal(stop(p), "");
  });
}

test("a watch that dies while it works out the calls has told nothing: the next one prints the line", T, async (t) => {
  const p = world(t);
  stoppedSecond(p);
  const preload = path.join(p.dir, "no-calls-é.js");
  fs.writeFileSync(preload, `require(${JSON.stringify(path.join(ROOT, "scripts", "story", "steps-plan.js"))}).callLines = () => { throw new Error("killed here"); };`);
  const broken = spawnSync(process.execPath, ["--require", preload, BIN, "agents", "--watch", "--session", "s1"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, TRICKSTER_WATCH_MS: "100" } });
  assert.match(broken.stderr, /trickster: killed here/);
  assert.doesNotMatch(broken.stdout, /Light check red/);
  assert.match((await p.watching().done).output, /Light check red/);
});

test("one red run is one line, also while the required job still waits after a failed lane", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  p.pull([p.check("fail", "unit")]);
  assert.match((await p.watching().done).output, /run red/);
  stoppedSecond(p);
  let said = "";
  for (const required of ["pending", "fail"]) {
    p.pull([p.check("fail", "unit"), p.check(required)]);
    p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: `Light check ${required}` });
    said += (await p.watching().done).output;
  }
  assert.doesNotMatch(said, /\(#1\): run red, PR #1\r?\n/); // the result line; a call line may name the failed job
});

test("a watch whose parent is gone ends and frees its marker", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  const code = `const c = require("node:child_process").spawn(process.execPath, ${JSON.stringify([BIN, "agents", "--watch", "--session", "s1"])}, { detached: true, stdio: "ignore", windowsHide: true }); console.log(c.pid); setInterval(() => {}, 1000);`;
  const parent = spawn(process.execPath, ["-e", code], { cwd: p.main, windowsHide: true, env: { ...p.env, TRICKSTER_WATCH_MS: "100" }, stdio: ["ignore", "pipe", "ignore"] });
  let pid = 0;
  parent.stdout.on("data", (chunk) => { pid = Number(String(chunk).trim()); });
  t.after(() => { parent.kill(); if (pid && pidAlive(pid)) process.kill(pid); });
  const file = results.markerOf(p.state, "s1");
  await until(() => pid && fs.existsSync(file));
  parent.kill();
  await until(() => !pidAlive(pid));
  assert.equal(fs.existsSync(file), false);
});

test("a running lens review does not hide the call for the card-reviewer", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  routeOf(p, 1, "risky");
  stoppedSecond(p);
  p.fact(1, "agent-started", { role: "card-reviewer", lens: "performance", session: "s1" });
  put(p.state, "agents-active.json", JSON.stringify([{ role: "card-reviewer", lens: "performance", job: "#1 A change", since: new Date().toISOString(), session_id: "s1" }]));
  assert.match((await p.watching().done).output, /"A change" \(#1\).*Start trickster:card-reviewer/);
});

test("a reviewer call at a new head is news", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  stoppedSecond(p);
  const call = /"A change" \(#1\).*Start trickster:card-reviewer/;
  assert.match((await p.watching().done).output, call);
  p.work("three"); p.push();
  p.pull([p.check("pending")]);
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: "Light check red again" });
  assert.match((await p.watching().done).output, call);
});
