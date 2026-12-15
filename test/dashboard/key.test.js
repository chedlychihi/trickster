// The dashboard's key (docs/specs/dashboard-key.md, story #900), journeys key-link, key-missing and key-new: the page no longer
// carries the key; `trickster dashboard --link` opens a link whose code works once and gives a browser the key; `--new-key`
// replaces it. key-update: key-update.test.js. The page's own script: key-client.test.js. Rules: key-rules.test.js.
// Contracts these tests fix where the spec leaves the shape open: the opener is named by TRICKSTER_OPEN (a node script run
// with the link, like TRICKSTER_BROWSER); POST /api/key takes { code } and answers { key }; a refused key is a 403 with
// code "key". Dashboards on port 0, every child stopped by its test, a fake opener instead of a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { project, minimalConfig } = require("../helpers/project");
const live = require("../helpers/dashboard-live");
const K = require("../helpers/dashboard-key");

const where = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
const LINK = /(http:\/\/127\.0\.0\.1:(\d+)\/#code=([0-9a-f]+))/;
/** A new link from the running dashboard of \`main\`, printed instead of opened → { link, code } */
const mint = (main) => { const run = K.cli(main, ["--link", "--print"]); const found = LINK.exec(run.out); assert.ok(found, `a link with a code: ${run.out}`); return { link: found[1], code: found[3] }; };
const idea = (port, key, text = "From a browser") => K.post(port, "/api/stories", { text }, { key });
/** A dashboard of the project on port 0, in this process, closed after the test */
async function start(t, root) {
  const dashboard = live.lib("dashboard", "server.js").createDashboard({ root, port: 0, user: "alice" });
  await dashboard.listen();
  t.after(() => dashboard.close());
  return dashboard;
}

test("key-link: --link opens the default browser with a link that carries a code, never the key", { timeout: 120000 }, async (t) => {
  const p = where(t), run = K.spawnDashboard(t, p.main), rec = await run.record(), opener = K.fakeOpener(p.dir);
  const key = K.readKey(p.main);
  const done = K.cli(p.main, ["--link"], opener.env);
  assert.equal(done.status, 0, done.out);
  assert.match(done.out, /Opened the dashboard in your browser/);
  assert.equal(opener.urls().length, 1, "the browser is opened once");
  assert.match(opener.urls()[0], new RegExp(`^http://127\\.0\\.0\\.1:${rec.port}/#code=[0-9a-f]+$`));
  assert.ok(!opener.urls()[0].includes(key) && !done.out.includes(key), "the key is neither in the link nor printed");
});

test("key-link: --link --print prints the link and opens nothing; none running: it says so and names the start command", { timeout: 120000 }, async (t) => {
  const p = where(t), opener = K.fakeOpener(p.dir);
  const none = K.cli(p.main, ["--link", "--print"], opener.env);
  assert.match(none.out, /no dashboard|not running/i);
  assert.match(none.out, /trickster dashboard/);
  assert.ok(!/#code=/.test(none.out), "no link without a dashboard");
  const run = K.spawnDashboard(t, p.main), rec = await run.record();
  const printed = K.cli(p.main, ["--link", "--print"], opener.env);
  assert.equal(printed.status, 0, printed.out);
  assert.match(printed.out, new RegExp(`http://127\\.0\\.0\\.1:${rec.port}/#code=[0-9a-f]+`));
  assert.ok(!printed.out.includes(K.readKey(p.main)), "the key is not printed");
  assert.deepEqual(opener.urls(), [], "nothing was opened");
});

test("key-link: a code gives the key once; a second use, an unknown code and a foreign Origin get 403 and no key; the key then works, after a restart too", { timeout: 180000 }, async (t) => {
  const p = where(t), first = K.spawnDashboard(t, p.main), rec = await first.record();
  const key = K.readKey(p.main);
  const got = await K.post(rec.port, "/api/key", { code: mint(p.main).code });
  assert.equal(got.status, 200, got.body);
  assert.equal(got.json.key, key);
  const code = mint(p.main).code;
  assert.equal((await K.post(rec.port, "/api/key", { code }, { origin: "http://evil.example" })).status, 403, "a foreign Origin");
  const used = mint(p.main).code;
  assert.equal((await K.post(rec.port, "/api/key", { code: used })).status, 200);
  const again = await K.post(rec.port, "/api/key", { code: used });
  assert.equal(again.status, 403, "the same code twice");
  const unknown = await K.post(rec.port, "/api/key", { code: "0".repeat(32) });
  assert.equal(unknown.status, 403, "an unknown code");
  for (const refused of [again, unknown]) assert.ok(!refused.body.includes(key), "a refusal never holds the key");
  assert.equal((await idea(rec.port, key)).status, 200, "a story is added with the key");
  const second = K.spawnDashboard(t, p.main, ["--restart"]), next = await second.record();
  assert.equal(K.readKey(p.main), key, "a restart keeps the key");
  assert.equal((await idea(next.port, key, "After the restart")).status, 200, "the same key works after the restart");
});

test("key-link: localhost is sent on to 127.0.0.1 with path and query kept", { timeout: 60000 }, async (t) => {
  const where1 = live.fixture(t), dashboard = await live.serve(t, where1.main), port = dashboard.address().port;
  const answer = await K.get(port, "/story/1?q=a%20b&x=1", { host: `localhost:${port}` });
  assert.ok([301, 302, 303, 307, 308].includes(answer.status), `a redirect: ${answer.status}`);
  assert.equal(answer.headers.location, `http://127.0.0.1:${port}/story/1?q=a%20b&x=1`);
});

test("key-missing: a wrong key is 403 with the key's own code and writes nothing", { timeout: 60000 }, async (t) => {
  const where1 = live.fixture(t, { bare: true }), dashboard = await live.serve(t, where1.main), port = dashboard.address().port;
  const before = where1.store.read().items.length;
  for (const key of [K.OTHER_KEY, "", "wrong"]) {
    const refused = await idea(port, key);
    assert.equal(refused.status, 403, `key ${JSON.stringify(key)}`);
    assert.equal(refused.json.code, "key");
  }
  assert.equal(where1.store.read().items.length, before, "nothing was written");
});

test("key-missing: the key file gone while it runs is written again with the same key; broken or empty at a start it is replaced", { timeout: 120000 }, async (t) => {
  const where1 = live.fixture(t, { bare: true }), dashboard = await live.serve(t, where1.main), port = dashboard.address().port;
  fs.rmSync(K.keyFile(where1.main), { force: true });
  await K.until(async () => { await K.get(port, "/old"); return K.readKey(where1.main); }, "the key file written again", 20000);
  assert.equal(K.readKey(where1.main), K.KEY, "the same key: the browsers go on");
  assert.equal((await idea(port, K.KEY)).status, 200);
  for (const broken of ["garbage that is no key\n", ""]) {
    fs.writeFileSync(K.keyFile(where1.main), broken);
    const fresh = await start(t, where1.main), now = K.readKey(where1.main);
    assert.match(now, /^[0-9a-f]{48}$/, `replaced: ${JSON.stringify(broken)}`);
    assert.equal((await idea(fresh.address().port, now)).status, 200, "the new key is the one it uses");
  }
});

test("key-missing: the first start without a key file makes one, readable by the owner only where the system can say so", { timeout: 60000 }, async (t) => {
  const p = where(t);
  assert.equal(K.readKey(p.main), null);
  await start(t, p.main);
  assert.match(K.readKey(p.main), /^[0-9a-f]{48}$/);
  if (process.platform !== "win32") assert.equal(fs.statSync(K.keyFile(p.main)).mode & 0o077, 0, "no access for the group or others");
});

test("key-new: --new-key replaces the key of a running dashboard at once: the old key is refused, the new one works, no restart", { timeout: 120000 }, async (t) => {
  const p = where(t), run = K.spawnDashboard(t, p.main), rec = await run.record();
  const old = K.readKey(p.main);
  assert.equal((await idea(rec.port, old)).status, 200);
  const done = K.cli(p.main, ["--new-key"]);
  assert.equal(done.status, 0, done.out);
  const fresh = K.readKey(p.main);
  assert.match(fresh, /^[0-9a-f]{48}$/);
  assert.notEqual(fresh, old);
  assert.ok(!done.out.includes(old) && !done.out.includes(fresh), "no key is printed");
  assert.equal((await idea(rec.port, old)).status, 403, "the old key is refused");
  assert.equal((await idea(rec.port, fresh)).status, 200, "the new key works");
  assert.equal(JSON.parse(fs.readFileSync(`${K.stateOf(p.main)}/dashboard.json`, "utf8")).pid, run.child.pid, "the same dashboard: no restart");
});

test("key-new: two starts without a key file end with one key that both accept", { timeout: 60000 }, async (t) => {
  const p = where(t);
  const [one, two] = await Promise.all([start(t, p.main), start(t, p.main)]);
  const key = K.readKey(p.main);
  assert.match(key, /^[0-9a-f]{48}$/);
  for (const dashboard of [one, two]) assert.equal((await idea(dashboard.address().port, key)).status, 200);
});
