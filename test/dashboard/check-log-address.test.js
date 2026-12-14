// The address of the check log (docs/specs/new-dashboard-data.md, Spec value 4 and Test plan "Rules", #947 job B): GET /api/checks/<id>/log/<n>?from=
// takes no path and no name from the address; a run id of the known form and a place inside that run's record only; at most 64 KB a read.
// Hand-written records and logs under the checks folder; a decoy file outside it that no address may reach.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, serve, ask, json, lib } = require("../helpers/dashboard-live");

const T = { timeout: 120000 };
const ID = "7000-sample";

function sample(t) {
  const where = fixture(t);
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
  fs.mkdirSync(path.join(where.dir, "checks"));
  fs.writeFileSync(path.join(where.dir, "checks", `${ID}.json`), JSON.stringify({ at: new Date().toISOString(), pid: 1, branch: "main", sha: "a".repeat(40), lanes: [{ name: "unit", status: "red", seconds: 2 }, { name: "docs", status: "green", seconds: 1 }] }));
  fs.writeFileSync(path.join(where.dir, "checks", `${ID}.0.log`), `${"0123456789".repeat(20000)}\nend\n`); // 200 KB
  fs.writeFileSync(path.join(where.dir, "decoy.0.log"), "DECOY-OUTSIDE\n");
  fs.writeFileSync(path.join(where.dir, "checks", `${ID}.json.0.log`), "DECOY-NAME\n");
  return where;
}
const read = (dashboard, id, n, from = "") => ask(dashboard, `/api/checks/${id}/log/${n}${from === "" ? "" : `?from=${from}`}`);

test("a run id with .., a slash, a backslash, a drive or an escaped one is refused and never gives a file outside the record", T, async (t) => {
  const dashboard = await serve(t, sample(t).main);
  assert.equal((await read(dashboard, ID, 0)).status, 200, "control: the right address answers");
  for (const id of ["..", "..%2Fdecoy", "%2e%2e%2fdecoy", "..%5Cdecoy", "a%2Fb", "C%3A", "C:", ".trickster", "x".repeat(200), "7000-sample%00", "decoy", `${ID}.json`]) {
    const answer = await read(dashboard, id, 0);
    assert.ok(answer.status >= 400 && answer.status < 500, `${id}: ${answer.status}`);
    assert.ok(!/DECOY/.test(answer.body), `${id}: no decoy text`);
  }
});

test("a place that is not a place of the record is refused: negative, fractional, a name, a leading zero, too big, a path", T, async (t) => {
  const dashboard = await serve(t, sample(t).main);
  assert.equal((await read(dashboard, ID, 1)).status, 404, "control: the second part has no log");
  assert.equal((await read(dashboard, ID, 0)).status, 200, "control: the right address answers");
  for (const n of ["-1", "1.5", "abc", "01", "2", "99", "0%2F..%2F0", "0.log", "1e1", ""]) {
    const answer = await read(dashboard, ID, n);
    assert.ok(answer.status >= 400 && answer.status < 500, `${n}: ${answer.status}`);
    assert.ok(!/DECOY/.test(answer.body), `${n}: no decoy`);
  }
});

test("a read gives at most 64 KB from the byte asked, with the new place; the next read goes on and the last has nothing more", T, async (t) => {
  const dashboard = await serve(t, sample(t).main);
  const total = Buffer.byteLength(`${"0123456789".repeat(20000)}\nend\n`);
  let from = 0, got = "", reads = 0;
  for (; reads < 10; reads += 1) {
    const answer = await read(dashboard, ID, 0, from);
    assert.equal(answer.status, 200);
    const body = json(answer);
    assert.ok(Buffer.byteLength(body.text) <= 64 * 1024, "a read of at most 64 KB");
    assert.equal(body.next, from + Buffer.byteLength(body.text), "the new place");
    got += body.text; from = body.next;
    if (!body.text) break;
  }
  assert.equal(Buffer.byteLength(got), total, "all of it, in a few reads");
  assert.ok(reads >= 4, "200 KB needs at least four reads");
});

test("a bad or too large from is refused or gives nothing, never a crash or another file", T, async (t) => {
  const dashboard = await serve(t, sample(t).main);
  assert.equal((await read(dashboard, ID, 0, 0)).status, 200, "control: from 0 answers");
  for (const from of ["-5", "abc", "1.5", "9999999999999"]) {
    const answer = await read(dashboard, ID, 0, from);
    assert.ok(answer.status < 500, `${from}: ${answer.status}`);
    assert.ok(answer.status >= 400 || json(answer).text === "", `${from}: refused or empty`);
  }
  assert.equal((await read(dashboard, ID, 1)).status, 404, "a place with no log: not found");
});

test("the log address is a read for every program on this PC and takes no write", T, () => {
  const { rightOf } = lib("dashboard", "routes.js");
  assert.equal(rightOf("GET", `/api/checks/${ID}/log/0`), "read");
  for (const method of ["POST", "PUT", "DELETE"]) assert.equal(rightOf(method, `/api/checks/${ID}/log/0`), null, method);
});
