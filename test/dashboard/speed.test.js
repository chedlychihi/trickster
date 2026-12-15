// #404 part 1, the speed base (docs/specs/dashboard-plan.md "Speed base (part 1)"), on top of the #659 state cache: an
// idle server does nothing, times are counted by the page, the remote and the assets are read once, each route logs its
// ms. Counts and fake clocks; no wall-clock assertion.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { calls, drawn, reset, serveCounting, until, stream } = require("../helpers/dashboard-speed");
const { ask, json, fixture, lib, TOKEN } = require("../helpers/dashboard-live");
const { makeEnv } = require("../helpers/live-env");

const START = Date.now();
/** A dashboard on a clock the test moves, with the real gap (1 s, the default) */
async function clocked(t) {
  const where = fixture(t);
  const clock = { at: START };
  const dashboard = await serveCounting(t, where.main, { now: () => clock.at, rebuildGapMs: undefined });
  return { where, clock, dashboard };
}
const changedParts = (events) => events.events.filter((one) => one.event === "changed").flatMap((one) => one.data.parts);
const pings = async (events, n = 2) => { const from = events.pings; await until(() => events.pings >= from + n); };

/** Counts calls of `object[name]` for which `match` holds, restored after the test */
function counting(t, object, name, match = () => true) {
  const real = object[name];
  const seen = { n: 0 };
  object[name] = function patched(...args) { if (match(...args)) seen.n += 1; return real.apply(this, args); };
  t.after(() => { object[name] = real; });
  return seen;
}

test("an idle fake-clock minute reads, draws and hashes nothing", { timeout: 60000 }, async (t) => {
  const { where, clock, dashboard } = await clocked(t);
  const events = await stream(t, dashboard);
  await ask(dashboard, "/old");
  reset();
  const reads = counting(t, fs, "readFileSync", (file) => String(file).startsWith(where.dir));
  const hashes = counting(t, crypto, "createHash");
  for (let second = 0; second < 6; second++) { clock.at += 10000; await pings(events); }
  assert.deepEqual({ state: calls.readState, drawn: drawn(), files: reads.n, hashes: hashes.n }, { state: 0, drawn: 0, files: 0, hashes: 0 });
});

test("a PR poll with the same answer keeps the same list, a different answer replaces it", { timeout: 60000 }, async (t) => {
  const where = fixture(t, { bare: true });
  where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
  const file = path.join(where.dir, "fake gh prs.json");
  const answer = (conclusion) => fs.writeFileSync(file, JSON.stringify([{ number: 12, state: "OPEN", statusCheckRollup: [{ name: "unit", status: "COMPLETED", conclusion }] }]));
  const before = { TRICKSTER_GH: process.env.TRICKSTER_GH, FAKE_GH_FILE: process.env.FAKE_GH_FILE };
  Object.assign(process.env, { TRICKSTER_GH: path.join(__dirname, "..", "helpers", "fake-gh.js"), FAKE_GH_FILE: file });
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const prs = lib("dashboard", "prs.js").createPrs({ root: where.main });
  answer("SUCCESS");
  await prs.refresh();
  const first = prs.list();
  await prs.refresh();
  assert.equal(prs.list(), first, "an unchanged answer is no change signal");
  answer("FAILURE");
  await prs.refresh();
  assert.deepEqual(prs.list(), [{ number: 12, ci: "failure" }]);
});

test("the repository's remote is read once", { timeout: 60000 }, (t) => {
  const where = fixture(t, { bare: true });
  where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
  const { githubRepo } = lib("dashboard", "prs.js");
  const first = githubRepo(where.main);
  where.git("remote", "set-url", "origin", "https://github.com/bob/other.git");
  assert.equal(githubRepo(where.main), first);
});

test("/api/part/panel-<id> draws the panel alone, never the board", { timeout: 60000 }, async (t) => {
  const { dashboard } = await clocked(t);
  reset();
  const answer = await ask(dashboard, "/api/part/panel-1");
  assert.equal(answer.status, 200);
  assert.match(answer.body, /data-story-panel="1"/);
  assert.equal(drawn(), 0);
});

test("versionOf follows a Codex job", { timeout: 60000 }, (t) => {
  const where = fixture(t);
  const { versionOf } = lib("dashboard", "data.js");
  const before = versionOf(where.dir);
  fs.writeFileSync(path.join(where.dir, "codex", "1.json"), JSON.stringify({ id: 1, state: "done" }));
  assert.notEqual(versionOf(where.dir), before);
});

test("a second request of an unchanged state reads no Codex job", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await clocked(t);
  const routes = ["/old", "/api/part/panel-1", "/codex"];
  for (const route of routes) await ask(dashboard, route);
  const reads = counting(t, fs, "readFileSync", (file) => String(file).startsWith(path.join(where.dir, "codex")));
  for (const route of routes) await ask(dashboard, route);
  assert.equal(reads.n, 0);
});

test("an asset is read at start only, and a request naming its version gets a 304", { timeout: 60000 }, async (t) => {
  const { dashboard } = await clocked(t);
  const url = `${dashboard.url}assets/live.js`;
  const reads = counting(t, fs, "readFileSync", (file) => String(file).includes(`${path.sep}assets${path.sep}`));
  const first = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const tag = first.headers.get("etag");
  assert.equal(first.status, 200);
  assert.ok(tag.includes(require("../../package.json").version), `etag ${tag} names the version`);
  assert.equal(first.headers.get("cache-control"), "no-cache");
  assert.match(await first.text(), /EventSource/);
  const second = await fetch(url, { headers: { "if-none-match": tag }, signal: AbortSignal.timeout(30000) });
  assert.equal(second.status, 304);
  assert.equal(second.headers.get("x-content-type-options"), "nosniff");
  assert.equal(reads.n, 0);
});

test("every route logs its status and time in ms to the dashboard log, without the query", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await clocked(t);
  await ask(dashboard, "/api/version");
  await ask(dashboard, "/no-such-page?q=private-search");
  const file = path.join(where.dir, "logs", "dashboard.log");
  const log = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
  await until(() => /GET \/no-such-page 404/.test(log()));
  assert.match(log(), /GET \/api\/version 200 \d+ ms\n/);
  assert.match(log(), /GET \/no-such-page 404 \d+ ms\n/);
  assert.doesNotMatch(log(), /private-search/);
});

test("running times and ages are sent with their start time", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await clocked(t);
  const at = JSON.parse(fs.readFileSync(path.join(where.dir, "checks", "2000-new.json"), "utf8")).at;
  const updated = where.store.read().items.find((one) => one.id === 3).updatedAt;
  assert.match((await ask(dashboard, "/api/part/card-3")).body, new RegExp(`data-card-time data-since="${updated}" data-as="ago">`));
  for (const route of ["/checks", "/runs"]) assert.match((await ask(dashboard, route)).body, new RegExp(`data-since="${at}" data-as="ago">[45] min ago<`), route);
  const added = await ask(dashboard, "/api/stories/1/steps", { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body: { type: "task", text: "Count me", expect: where.store.read().items[0].updatedAt } });
  assert.equal(added.status, 200, json(added).error);
  assert.match((await ask(dashboard, "/api/part/panel-1")).body, /data-since="[\d:.TZ-]+" data-as="floor">0 min</);
});

test("a minute passing alone announces no changed card", { timeout: 60000 }, async (t) => {
  const { clock, dashboard } = await clocked(t);
  const events = await stream(t, dashboard);
  await ask(dashboard, "/old");
  reset();
  clock.at += 61000; // past the cache's 60 s: the timer rebuilds, and only the elapsed label differs
  await until(() => calls.readState === 1);
  await pings(events);
  assert.ok(!changedParts(events).includes("card-3"), `changed: ${changedParts(events)}`);
});

test("the page counts elapsed and age labels itself, with no request", { timeout: 60000 }, async () => {
  const env = makeEnv();
  const clock = { at: START };
  env.context.Date = class extends Date { static now() { return clock.at; } };
  const since = new Date(START - 600000).toISOString();
  const nodes = [undefined, "ago", "floor"].map((as) => ({ dataset: { since, as }, textContent: "" }));
  const all = env.document.querySelectorAll;
  env.document.querySelectorAll = (selector) => (selector === "[data-since]" ? nodes : all(selector));
  env.load();
  assert.deepEqual(nodes.map((one) => one.textContent), ["10 min", "10 min ago", "10 min"]);
  const before = env.fetches.length;
  clock.at += 3 * 3600000;
  await env.advance(15000);
  assert.deepEqual(nodes.map((one) => one.textContent), ["190 min", "3 h ago", "190 min"]);
  assert.equal(env.fetches.length, before);
});
