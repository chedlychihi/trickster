// The dashboard's key, the unit rules (docs/specs/dashboard-key.md, Test plan "Rules"; story #900): no page, part, asset or event
// holds the key; the ping's three forms; the guard's refusals for a subagent; a refusal that is not about the key keeps its text;
// the help text names the new commands and no start token. Dashboards on port 0 closed by each test, hooks run as children.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const live = require("../helpers/dashboard-live");
const { project, minimalConfig, ROOT } = require("../helpers/project");
const K = require("../helpers/dashboard-key");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const guard = (command) => require(GUARD).refusal(command);

test("no page, part, asset or stream event holds the key; the page scripts load key.js first and none reads data-token", { timeout: 60000 }, async (t) => {
  const where = live.fixture(t), dashboard = await live.serve(t, where.main), port = dashboard.address().port;
  const reader = await live.stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  const everything = [JSON.stringify(reader.events)];
  for (const route of ["/old", "/story/1", "/story/2", "/api/part/head", "/api/part/card-1", "/api/part/top-needs", "/api/part/panel-2", "/assets/key.js", "/assets/client.js", "/assets/panel.js", "/assets/board-actions.js"]) {
    const answer = await live.ask(dashboard, route);
    assert.equal(answer.status, 200, route);
    everything.push(answer.body);
  }
  assert.ok(everything.every((text) => !text.includes(live.TOKEN)), "the key is nowhere in the page, a part, a script or the stream");
  assert.ok(everything.every((text) => !/data-token|dataset\.token/.test(text)), "no data-token is drawn or read");
  const page = (await live.ask(dashboard, "/old")).body;
  assert.ok(page.indexOf('src="/assets/key.js"') > 0 && page.indexOf('src="/assets/key.js"') < page.indexOf('src="/assets/client.js"'), "key.js loads before the scripts that post");
  assert.equal((await K.get(port, "/assets/key.js")).status, 200);
});

test("data-boot and the stream's boot are a random id of their own, new at each start, and not the key", { timeout: 60000 }, async (t) => {
  const where = live.fixture(t), boots = [];
  for (let at = 0; at < 2; at += 1) {
    const dashboard = await live.serve(t, where.main), reader = await live.stream(t, dashboard);
    await reader.waitFor((one) => one.events.length >= 1);
    const boot = reader.events[0].data.boot, page = (await live.ask(dashboard, "/old")).body;
    assert.match(page, new RegExp(`<body[^>]*data-boot="${boot}"`));
    assert.notEqual(boot, live.TOKEN);
    boots.push(boot);
  }
  assert.notEqual(boots[0], boots[1], "a new id at each start");
});

test("the ping has three forms: only { app }; with a nonce { app, proof }; with the key as well the full answer", { timeout: 60000 }, async (t) => {
  const where = live.fixture(t, { bare: true }), dashboard = await live.serve(t, where.main, { sha: "c".repeat(64) }), port = dashboard.address().port;
  assert.deepEqual((await K.get(port, "/api/ping")).json, { app: "trickster-dashboard" });
  const nonce = "5ee4d00ddeadbeef";
  const proven = (await K.get(port, `/api/ping?n=${nonce}`)).json;
  assert.deepEqual(Object.keys(proven).sort(), ["app", "proof"]);
  assert.equal(proven.proof, K.proofOf(live.TOKEN, nonce), "the HMAC-SHA256 of the nonce under the key, as hex");
  assert.notEqual((await K.get(port, "/api/ping?n=0123abcd")).json.proof, proven.proof, "another nonce, another proof");
  const wrong = (await K.get(port, `/api/ping?n=${nonce}`, { "x-trickster-token": K.OTHER_KEY })).json;
  assert.deepEqual(Object.keys(wrong).sort(), ["app", "proof"], "a wrong key gets no more");
  const full = (await K.get(port, `/api/ping?n=${nonce}`, { "x-trickster-token": live.TOKEN })).json;
  assert.equal(full.pid, process.pid);
  assert.equal(full.sha, "c".repeat(64));
  for (const field of ["main", "version", "code"]) assert.ok(full[field], `the full answer names ${field}`);
});

test("a refusal that is not about the key keeps its own text and is not the key's", { timeout: 60000 }, async (t) => {
  const where = live.fixture(t), dashboard = await live.serve(t, where.main), port = dashboard.address().port;
  const look = await K.post(port, "/api/story/1/look", { verdict: "ok" }, { key: live.TOKEN, headers: { "sec-fetch-site": "none" } });
  assert.equal(look.status, 403);
  assert.match(look.json.error, /owner's: from the dashboard page only/);
  assert.notEqual(look.json.code, "key");
  const origin = await K.post(port, "/api/stories", { text: "x" }, { key: live.TOKEN, origin: "http://evil.example" });
  assert.equal(origin.status, 403);
  assert.match(origin.json.error, /another page/);
  assert.notEqual(origin.json.code, "key");
  const host = await K.post(port, "/api/stories", { text: "x" }, { key: live.TOKEN, headers: { host: "evil.example" } });
  assert.match(host.json.error, /own address/);
  const wrong = await K.post(port, "/api/stories", { text: "x" }, { key: K.OTHER_KEY });
  assert.equal(wrong.json.code, "key", "only a refused key carries the key's code");
});

test("guard: a subagent never reads the key file or runs --link or --new-key, with today's text; the other dashboard commands pass", { timeout: 30000 }, () => {
  const today = /dashboard's start token is the owner's: a subagent never reads or sends it/;
  for (const command of ["cat .trickster/dashboard-key", "Get-Content C:\\proj\\.trickster\\dashboard-key", "type .trickster\\dashboard-key", "trickster dashboard --link", "trickster dashboard --link --print",
    "node bin/trickster.js dashboard --new-key", "trickster.exe dashboard --port 0 --link", "cd x && trickster dashboard --new-key"]) {
    assert.match(guard(command) || "", today, command);
  }
  for (const command of ["trickster dashboard", "trickster dashboard --ensure", "trickster dashboard --restart", "trickster dashboard --port 0", "git status"]) assert.equal(guard(command), null, command);
});

test("guard, run as the hook: a subagent's --link is refused (exit 2); the main conversation's --link --print passes", { timeout: 60000 }, (t) => {
  const p = project(t, { config: minimalConfig() });
  const run = (input) => spawnSync(process.execPath, [GUARD], { cwd: p.main, input: JSON.stringify({ tool_name: "Bash", cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, timeout: 30000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  const agent = run({ agent_id: "a1", agent_type: "trickster:builder", tool_input: { command: "trickster dashboard --link --print" } });
  assert.equal(agent.status, 2, agent.stderr);
  assert.match(agent.stderr, /start token is the owner's/);
  assert.equal(run({ tool_input: { command: "trickster dashboard --link --print" } }).status, 0, "the main conversation may open the app's browser pane");
  assert.equal(run({ agent_id: "a1", tool_input: { command: "trickster dashboard --ensure" } }).status, 0);
});

test("help: the dashboard lines name --link and --new-key and no start token", { timeout: 60000 }, () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "help"], { encoding: "utf8", windowsHide: true, timeout: 30000 });
  const lines = (run.stdout + run.stderr).split("\n"), at = lines.findIndex((line) => /^\s*dashboard\b/.test(line));
  assert.ok(at >= 0, "the dashboard command is listed");
  const block = [lines[at]];
  for (let next = at + 1; next < lines.length && /^\s{20,}\S/.test(lines[next]); next += 1) block.push(lines[next]);
  assert.ok(!/start token/i.test(block.join("\n")), "no start token in the help");
  assert.match(block.join("\n"), /--link/);
  assert.match(block.join("\n"), /--new-key/);
});
