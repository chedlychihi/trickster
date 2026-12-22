// #445 part 2a: a true version-only head carries green required checks, with one final read before each merge.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ci, green, pending, say, checksCalls, versionParent, route, fixture, waits, commit, publish } = require("../helpers/version-only");

const TIMEOUT = { timeout: 180000 };

test("a dev version-only head merges with its parent's required check still pending, including the final read", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, pending, pending] });
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(versionParent(p.wt, p.merges()[0].head), p.heads[0]);
  assert.equal(checksCalls(p).length, 3, "ready, publish, final: no second CI loop");
  assert.equal(waits(p), 0);
});

test("publish refuses any red or cancelled head check even with a carried pending required check", TIMEOUT, async (t) => {
  for (const bucket of ["fail", "cancel"]) await t.test(bucket, TIMEOUT, (t) => {
    const p = fixture(t);
    route(p, { 1: [green, [...pending, ci("optional/lint", bucket)]] });
    const run = p.merge();
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), new RegExp(`optional/lint ${bucket}`));
    assert.deepEqual(p.states(), { 1: "OPEN" });
    assert.equal(waits(p), 0, "red is refused immediately");
  });
});

test("the final single-PR read refuses a head that turned red after publish", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, pending, [...pending, ci("optional/lint", "fail")]] });
  const run = p.merge();
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /optional\/lint fail/);
  assert.deepEqual(p.states(), { 1: "OPEN" });
  assert.equal(waits(p), 0);
});

test("publish waits until a carried required check is listed on the fresh version head, then merges while it is pending", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, [], pending, pending] });
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(checksCalls(p).length, 4);
  assert.equal(waits(p), 1);
});

test("a commit changing a non-version file still waits for its own required check", TIMEOUT, async (t) => {
  const p = fixture(t);
  const head = commit(p, { "A/extra.txt": "new code\n" });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: green }), 1);
  assert.equal(checksCalls(p).length, 2);
  assert.equal(versionParent(p.wt, head), null);
});

test("a version-only commit whose parent was not green still waits", TIMEOUT, async (t) => {
  const p = fixture(t);
  const head = commit(p, { "package.json": { name: "shop", version: "0.1.3-dev.1" } });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: pending }), 1);
  assert.equal(checksCalls(p).length, 2);
  assert.equal(versionParent(p.wt, head), p.heads[0]);
});
