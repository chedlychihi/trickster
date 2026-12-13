// The dashboard's key, fix round 1 (docs/specs/dashboard-key.md; story #900): the codes die with the key, a link opened in a tab that
// already shows the dashboard is swapped (hashchange), and the guard names only the key file itself. The CLI cases: key-cli.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const live = require("../helpers/dashboard-live");
const K = require("../helpers/dashboard-key");
const { makeEnv } = require("../helpers/panel-env");
const { ROOT } = require("../helpers/project");

const guard = (command) => require(path.join(ROOT, "scripts", "hooks", "fact-guard.js")).refusal(command);
const TODAY = /start token is the owner's/;

test("a link made before --new-key no longer opens: the codes are cleared when the key changes", { timeout: 60000 }, async (t) => {
  const where = live.fixture(t, { bare: true }), dashboard = await live.serve(t, where.main), port = dashboard.address().port;
  const code = (await K.post(port, "/api/key/code", {}, { key: K.KEY })).json.code;
  assert.match(code, /^[0-9a-f]{32}$/);
  assert.equal((await K.post(port, "/api/key/new", { key: K.OTHER_KEY }, { key: K.KEY })).status, 200);
  const late = await K.post(port, "/api/key", { code });
  assert.equal(late.status, 403, "the old link is dead");
  assert.ok(!late.body.includes(K.OTHER_KEY) && !late.body.includes(K.KEY), "no key in the refusal");
});

test("a link opened in a tab that already shows the dashboard (only the hash changes) is swapped too", { timeout: 30000 }, async () => {
  const env = makeEnv();
  env.storage.delete("trickster-key");
  env.window.location.pathname = "/story/27";
  env.window.location.search = "?tab=1";
  env.reply = (call) => (call.url === "/api/key" ? [200, { key: "second-key" }] : [200, {}]);
  env.load("key.js");
  await env.flush();
  assert.deepEqual(env.fetches.filter((call) => call.method === "POST"), [], "no code at load: nothing is sent");
  env.window.location.hash = "#code=fresh1";
  env.dispatch(env.window, "hashchange");
  await env.flush();
  assert.deepEqual(env.fetches.filter((call) => call.method === "POST").map((call) => [call.url, call.body]), [["/api/key", { code: "fresh1" }]]);
  assert.equal(env.storage.get("trickster-key"), "second-key");
  assert.equal(env.replaced.at(-1), "/story/27?tab=1");
});

test("guard: only the key file's own name is refused; a spec, a test, a branch or a source that holds the words pass", { timeout: 30000 }, () => {
  for (const command of ["cat docs/specs/dashboard-key.md", "node --test test/unit/dashboard-key-codes.test.js", "git switch fix/a-900-dashboard-key", "git add src/dashboard-keys.ts", "git log -- scripts/dashboard/assets/key.js"]) assert.equal(guard(command), null, command);
  for (const command of ["cat .trickster/dashboard-key", "cat \".trickster/dashboard-key\"", "cat .trickster\\dashboard-key; echo", "cat dashboard-key", "type C:\\p\\.trickster\\dashboard-key"]) assert.match(guard(command) || "", TODAY, command);
});

test("guard: a key file name or --link split by a line continuation is refused after the lines are joined", { timeout: 30000 }, () => {
  assert.match(guard("cat .trickster/dashboard-\\\nkey") || "", TODAY);
  assert.match(guard("trickster dashboard \\\n  --link") || "", TODAY);
  assert.match(guard("Get-Content .trickster\\dashboard-`\nkey") || "", TODAY);
});
