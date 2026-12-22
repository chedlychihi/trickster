// Journey dashboard-check-log, job B of docs/specs/new-dashboard-data.md (#947, Test plan): the worker writes each part's output to
// <state>/checks/<id>.<n>.log while it runs and GET /api/checks/<id>/log/<n>?from=<byte> gives it piece by piece. A real check of a
// lane that prints in steps and waits on gate files the test opens; the dashboard is the real server. Names pinned: the answer is
// { text, next, running }; "stopped at 2 MB" and "key removed" are the two marker lines of Spec values 4 and 5.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SECRET, slowLane, startCheck, checksDir, logsOf, running, finished, follow, serve, pieceOf, ask, json } = require("../helpers/check-log");
const { cleanState } = require("../../scripts/lib/retention");

const logText = (p, id, n) => fs.readFileSync(path.join(checksDir(p), `${id}.${n}.log`), "utf8");

test("a slow part is followed piece by piece with nothing lost and nothing twice, whole lines only; its green log goes when it ends", { timeout: 120000 }, async (t) => {
  const p = slowLane(t, [{ out: "alpha-1\nalpha-2\nhal" }, { gate: "one" }, { out: "f-line\nbeta-1\n" }, { gate: "two" }, { out: "gamma-1\n" }, { gate: "three" }]);
  const dashboard = await serve(t, p.main);
  const started = startCheck(t, p);
  const where = await running(p);
  let seen = await follow(dashboard, where, { until: (all) => all.includes("alpha-2\n") });
  assert.equal(seen.text, "alpha-1\nalpha-2\n", "the half line is not written yet");
  assert.equal(seen.running, true);
  p.open("one");
  seen = await follow(dashboard, where, { from: seen.next, text: seen.text, until: (all) => all.includes("beta-1\n") });
  assert.equal(seen.text, "alpha-1\nalpha-2\nhalf-line\nbeta-1\n", "the line comes whole, once");
  p.open("two");
  seen = await follow(dashboard, where, { from: seen.next, text: seen.text, until: (all) => all.includes("gamma-1\n") });
  p.open("three"); // the part ends only now: a green part's log goes at once, so a last line printed at its end may never be read
  seen = await follow(dashboard, where, { from: seen.next, text: seen.text });
  assert.equal(seen.text, "alpha-1\nalpha-2\nhalf-line\nbeta-1\ngamma-1\n");
  assert.equal(seen.running, false);
  assert.equal(await started.done, 0, started.output());
  assert.deepEqual(logsOf(p), [], "a green part leaves no log");
});

test("a failed part has its line and its log after the run; the log answers with the part not running", { timeout: 120000 }, async (t) => {
  const p = slowLane(t, [{ out: "ok 1 - fine\nnot ok 2 - breaks the tax\nlast words\n" }], { code: 1 });
  const dashboard = await serve(t, p.main);
  const started = startCheck(t, p);
  const { id, n, run } = await finished(p, started);
  assert.equal(run.lanes[n].status, "red");
  assert.equal(logText(p, id, n), "ok 1 - fine\nnot ok 2 - breaks the tax\nlast words\n");
  const piece = await pieceOf(dashboard, { id, n });
  assert.deepEqual([piece.status, piece.text, piece.running], [200, logText(p, id, n), false]);
  assert.equal(piece.next, Buffer.byteLength(piece.text));
  const state = json(await ask(dashboard, "/api/state"));
  assert.match(state.checks[0].lanes[n].line, /breaks the tax/);
  assert.equal((await pieceOf(dashboard, { id, n }, piece.next)).text, "", "nothing new after the end");
});

test("over 2 MB: one line 'stopped at 2 MB' and nothing more; the end of the output stands in the record as today", { timeout: 120000 }, async (t) => {
  const p = slowLane(t, [{ rep: `${"x".repeat(98)}\n`, times: 30000 }, { out: "THE-END-MARK\n" }], { code: 1 });
  const started = startCheck(t, p);
  const { id, n, run } = await finished(p, started);
  const text = logText(p, id, n);
  assert.ok(Buffer.byteLength(text) <= 2 * 1024 * 1024 + 64, `size ${Buffer.byteLength(text)}`);
  assert.ok(text.endsWith("stopped at 2 MB\n"), "the one last line");
  assert.equal(text.split("stopped at 2 MB").length, 2, "once");
  assert.ok(!text.includes("THE-END-MARK"), "nothing after the stop");
  assert.match(run.lanes[n].output, /THE-END-MARK\s*$/, "the record keeps the end as it did");
});

test("a secret printed in two pieces never reaches the log, not even its first half while the line is open", { timeout: 120000 }, async (t) => {
  const first = SECRET.key.slice(0, 20), second = SECRET.key.slice(20);
  const p = slowLane(t, [{ out: `before\nvalue ${first}` }, { gate: "one" }, { out: `${second} after\ntail\n` }], { code: 1 });
  const dashboard = await serve(t, p.main);
  const started = startCheck(t, p);
  const where = await running(p);
  let seen = await follow(dashboard, where, { until: (all) => all.includes("before\n") });
  assert.ok(!seen.text.includes(first), "the open line is not written");
  p.open("one");
  seen = await follow(dashboard, where, { from: seen.next, text: seen.text, until: (all) => all.includes("tail\n") });
  const { id, n } = await finished(p, started);
  for (const text of [seen.text, logText(p, id, n)]) {
    assert.ok(!text.includes(first) && !text.includes(second) && !text.includes(SECRET.key), "no part of the secret");
    assert.match(text, /before\n/);
    assert.match(text, /tail\n$/);
  }
});

test("a private key over several pieces is one line 'key removed'; a key with no end stands for at most 100 lines", { timeout: 120000 }, async (t) => {
  const body = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `KEYBODY-${from + i}-${"Zz9".repeat(10)}`).join("\n");
  const p = slowLane(t, [{ out: "line-before\n" }, { out: `${SECRET.begin}\n${body(1, 3)}\n` }, { out: `${body(4, 6)}\n${SECRET.end}\nline-after\n` },
    { out: `${SECRET.begin}\n${body(1, 150)}\nclosing\n` }], { code: 1 });
  const started = startCheck(t, p);
  const { id, n } = await finished(p, started);
  const text = logText(p, id, n);
  assert.match(text, /^line-before\nkey removed\nline-after\nkey removed\n/);
  assert.ok(!text.includes("KEYBODY-1-") && !text.includes("KEYBODY-50-") && !text.includes("PRIVATE KEY"), "no line of either key");
  assert.ok(text.includes("KEYBODY-140-") && text.includes("closing"), "after 100 lines the output is written again");
});

test("a line without an end is written after 16 KB, and a secret across that cut is scrubbed with the last 200 characters before it", { timeout: 120000 }, async (t) => {
  const at = 16 * 1024 - 20;
  const line = `${"x".repeat(at)}${SECRET.key}${"y".repeat(8000)}`;
  const p = slowLane(t, [{ out: line }, { gate: "one" }, { out: "\ndone\n" }], { code: 1 });
  const dashboard = await serve(t, p.main);
  const started = startCheck(t, p);
  const where = await running(p);
  const seen = await follow(dashboard, where, { until: (all) => all.length >= 16 * 1024 });
  assert.ok(seen.text.length >= 16 * 1024, "the open line is written after 16 KB");
  p.open("one");
  const { id, n } = await finished(p, started);
  for (const text of [seen.text, logText(p, id, n)]) {
    assert.ok(!text.includes(SECRET.key.slice(0, 20)) && !text.includes(SECRET.key.slice(20)), "no half of the secret");
  }
  assert.match(logText(p, id, n), /done\n$/);
});

test("a record that goes takes its logs along", { timeout: 120000 }, async (t) => {
  const p = slowLane(t, [{ out: "boom\n" }], { code: 1 });
  const started = startCheck(t, p);
  const { id } = await finished(p, started);
  assert.equal(logsOf(p).length, 1, "the red part's log stays with its record");
  const old = new Date(Date.now() - 40 * 86400000);
  fs.utimesSync(path.join(checksDir(p), `${id}.json`), old, old); // only the record is old: the log was written now
  cleanState(p.state, { retentionDays: 30 });
  assert.deepEqual([fs.existsSync(path.join(checksDir(p), `${id}.json`)), logsOf(p)], [false, []]);
});

test("a folder that cannot be written never fails the check: the same exit, the same record, no log", { timeout: 120000 }, async (t) => {
  const preload = path.join(__dirname, "..", "helpers", "deny-log-writes.js").replace(/\\/g, "/");
  const env = { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${preload}"`.trim() };
  const plain = slowLane(t, [{ out: "bad\n" }], { code: 1 });
  const base = startCheck(t, plain);
  assert.equal(await base.done, 1, base.output());
  assert.equal(logsOf(plain).length, 1, "the same run with a writable folder does leave its log");
  const green = slowLane(t, [{ out: "fine\n" }], { env });
  const one = startCheck(t, green);
  assert.equal(await one.done, 0, one.output());
  const ran = await finished(green, one);
  assert.equal(ran.run.lanes[ran.n].status, "green");
  const redLane = slowLane(t, [{ out: "bad\n" }], { code: 1, env });
  const two = startCheck(t, redLane);
  assert.equal(await two.done, 1, two.output());
  const failed = await finished(redLane, two);
  assert.equal(failed.run.lanes[failed.n].status, "red");
  assert.match(failed.run.lanes[failed.n].output, /bad/, "the record still has the output");
  assert.deepEqual(logsOf(redLane), []);
  const dashboard = await serve(t, redLane.main);
  assert.ok((await pieceOf(dashboard, failed)).status < 500, "the address answers, with no log");
});
