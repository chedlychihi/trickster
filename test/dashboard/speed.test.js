// Dashboard speed base rules (#404, kept by #943) for server.js and prs.js: an asset is read once and answers 304 to its
// version, every route logs status and time to dashboard.log without the query, the repository remote is read once, a PR
// poll with the same answer keeps the same list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, serve, ask, lib, until } = require("../helpers/dashboard-live");

/** Counts calls of `object[name]` for which `match` holds, restored after the test */
function counting(t, object, name, match) {
  const real = object[name];
  const seen = { n: 0 };
  object[name] = function patched(...args) { if (match(...args)) seen.n += 1; return real.apply(this, args); };
  t.after(() => { object[name] = real; });
  return seen;
}

test("an asset is read at start only, and a request naming its version gets a 304", { timeout: 60000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  const reads = counting(t, fs, "readFileSync", (file) => String(file).includes(`${path.sep}assets${path.sep}`));
  const url = `${dashboard.url}assets/app.js`;
  const first = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const tag = first.headers.get("etag");
  assert.equal(first.status, 200);
  assert.ok(tag.includes(require("../../package.json").version), `etag ${tag} names the version`);
  assert.equal(first.headers.get("cache-control"), "no-cache");
  await first.text();
  const second = await fetch(url, { headers: { "if-none-match": tag }, signal: AbortSignal.timeout(30000) });
  assert.equal(second.status, 304);
  assert.equal(second.headers.get("x-content-type-options"), "nosniff");
  assert.equal(reads.n, 0);
});

test("every route logs its status and time in ms to the dashboard log, without the query", { timeout: 60000 }, async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  await ask(dashboard, "/api/version");
  await ask(dashboard, "/no-such-page?q=private-search");
  const file = path.join(where.dir, "logs", "dashboard.log");
  const log = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
  await until(() => /GET \/no-such-page 404/.test(log()));
  assert.match(log(), /GET \/api\/version 200 \d+ ms\n/);
  assert.match(log(), /GET \/no-such-page 404 \d+ ms\n/);
  assert.doesNotMatch(log(), /private-search/);
});

/** A project with a github.com origin; the fake gh answers one PR whose check has `conclusion` */
function github(t) {
  const where = fixture(t, { bare: true });
  where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
  const file = path.join(where.dir, "fake gh prs.json");
  const answer = (conclusion) => fs.writeFileSync(file, JSON.stringify([{ number: 12, state: "OPEN", statusCheckRollup: [{ name: "unit", status: "COMPLETED", conclusion }] }]));
  const vars = { TRICKSTER_GH: path.join(__dirname, "..", "helpers", "fake-gh.js"), FAKE_GH_FILE: file };
  const before = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  return { where, answer };
}

test("a PR poll with the same answer keeps the same list, a different answer replaces it", { timeout: 60000 }, async (t) => {
  const { where, answer } = github(t);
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

test("the repository's remote is read once per draw", { timeout: 60000 }, (t) => {
  const { where } = github(t);
  const { githubRepo } = lib("dashboard", "prs.js");
  const first = githubRepo(where.main);
  where.git("remote", "set-url", "origin", "https://github.com/bob/other.git");
  assert.equal(githubRepo(where.main), first);
});
