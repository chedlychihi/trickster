// Phase 6 (docs/specs/trickster.md, Order 6): the dashboard. The server on 127.0.0.1 with its page registry; the
// journey safety's dashboard part (a foreign Host or Origin → 403, a POST without the start token → 403, no approval
// route); story text escaped in every page; the extension registry (a stage after its core stage, one replacing a core
// stage refused, a broken page extension named while the core pages still serve); each core page rendered from a
// fixture state. The crash log and the CLI's start: test/phase6-launch.test.js. Servers start on port 0 and are closed
// by each test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const TOKEN = "start-token-for-tests"; // trickster: allow-secret (a fixed test value)
const EVIL = "<img src=x onerror=alert(1)>";

/** A project with stories in several stages, an agent at work, two check results and a session hand-off */
function fixture(t, extra = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ...extra }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory, stepStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const add = (fields) => store.change((list) => addStory(list, fields, { by: "you" })).item;
  const set = (id, fields) => assert.equal(store.change((list) => setStory(list, String(id), fields)).status, 200);
  add({ title: "Cart total", kind: "feature" }); // 1: Next
  add({ title: `${EVIL} title`, kind: "fix", details: "<script>alert(2)</script>" }); // 2: needs you
  set(2, { needs: "Answer <b>me</b>" });
  assert.equal(store.change((list) => stepStory(list, "2", { add: "<script>step()</script> done" })).status, 200);
  add({ title: "Search page", kind: "feature" }); // 3: building, a builder on it
  set(3, { stage: "spec", doneWhen: ["Search works"] });
  set(3, { stage: "building", branch: "feature/a-3-search", agent: "builder" });
  add({ title: "Release notes page", kind: "docs" }); // 4: waiting merge
  set(4, { doneWhen: ["Notes shown"], stage: "merge", pr: 12, branch: "docs/a-4-notes" });
  add({ title: "Old release notes", kind: "docs" }); // 5: done
  set(5, { stage: "done" });
  const dir = store.dir;
  const since = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
  fs.writeFileSync(path.join(dir, "agents-active.json"), JSON.stringify([
    { role: "builder", job: "#3 Search page", since: since(10), doing: "Edit: src/<search>.js" },
    { role: "test-writer", job: "#1 Cart total", since: since(13 * 60) }, // over 12 h: dropped
  ]));
  fs.mkdirSync(path.join(dir, "checks"));
  fs.writeFileSync(path.join(dir, "checks", "1000-old.json"), JSON.stringify({ at: since(120), lanes: [{ name: "unit", status: "red", seconds: 20, failCount: 3, attempts: [{}] }] }));
  fs.writeFileSync(path.join(dir, "checks", "2000-new.json"), JSON.stringify({ at: since(5), lanes: [
    { name: "unit", status: "green", seconds: 12.5, attempts: [{}, {}] },
    { name: "docs", status: "red", seconds: 3, failCount: 2, output: "<b>2 failed</b>", attempts: [{}] },
  ] }));
  lib("story", "handoffs.js").saveSession(dir, "Resume the <cart> story");
  return { ...where, store, dir };
}

/** A dashboard on 127.0.0.1, port 0, closed after the test */
async function serve(t, root, options = {}) {
  const { createDashboard } = lib("dashboard", "server.js");
  const dashboard = createDashboard({ root, port: 0, token: TOKEN, user: "alice", ...options });
  await dashboard.listen();
  t.after(() => dashboard.close());
  return dashboard;
}

/** One request; host and origin default to the dashboard's own address → { status, type, body } */
function ask(dashboard, route, { method = "GET", host, origin, token, body, raw, type = "application/json" } = {}) {
  const port = dashboard.address().port;
  const data = raw ?? (body === undefined ? null : JSON.stringify(body));
  const headers = { host: host ?? `127.0.0.1:${port}`, ...(origin ? { origin } : {}), ...(token ? { "x-trickster-token": token } : {}), ...(data ? { "content-type": type, "content-length": Buffer.byteLength(data) } : {}) };
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, type: String(res.headers["content-type"] || ""), body: text }));
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

const html = async (dashboard, route) => {
  const answer = await ask(dashboard, route);
  assert.equal(answer.status, 200, `${route}: ${answer.body.slice(0, 300)}`);
  assert.match(answer.type, /text\/html/);
  return answer.body;
};

// ---------- The server and its safety (journey safety, dashboard part)

test("the server binds 127.0.0.1 only; the config's dashboard.port defaults to 7777", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  assert.equal(dashboard.address().address, "127.0.0.1");
  assert.equal(lib("lib", "config.js").withDefaults({}).dashboard.port, 7777);
  const ping = await ask(dashboard, "/api/ping");
  assert.equal(ping.status, 200);
  assert.equal(JSON.parse(ping.body).app, "trickster-dashboard");
});

test("a Host other than 127.0.0.1 or localhost on this port → 403; both own names are served", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const port = dashboard.address().port;
  // (an empty Host cannot be sent: Node's client puts its own in)
  for (const host of ["evil.example", `evil.example:${port}`, `127.0.0.1:${port + 1}`, "localhost", `127.0.0.2:${port}`, `localhost.evil.example:${port}`]) {
    assert.equal((await ask(dashboard, "/", { host })).status, 403, `Host ${host}`);
  }
  assert.equal((await ask(dashboard, "/", { host: `localhost:${port}` })).status, 200);
  assert.equal((await ask(dashboard, "/", { host: `127.0.0.1:${port}` })).status, 200);
  // pinned: a trailing-dot name and IPv6 loopback are other names; the host's case does not matter
  for (const host of [`localhost.:${port}`, `[::1]:${port}`]) assert.equal((await ask(dashboard, "/", { host })).status, 403, `Host ${host}`);
  assert.equal((await ask(dashboard, "/", { host: `LOCALHOST:${port}` })).status, 200);
});

test("bad requests: an unknown stage → 400, a body over 16 KB → 413, a JSON body that is no object → 400, /assets/__proto__ → 404", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const post = (route, options) => ask(dashboard, route, { method: "POST", origin, token: TOKEN, ...options });
  assert.equal((await post("/api/stories/1/stage", { body: { stage: "flying" } })).status, 400);
  const big = await post("/api/stories", { raw: JSON.stringify({ text: "x".repeat(20 * 1024) }) });
  assert.equal(big.status, 413, big.body);
  for (const raw of ["null", "[1,2]", '"text"', "7"]) assert.equal((await post("/api/stories", { raw })).status, 400, raw);
  const proto = await ask(dashboard, "/assets/__proto__");
  assert.equal(proto.status, 404);
  assert.doesNotMatch(proto.body, /scripts[\\/]+dashboard/i, "no install path in the answer");
  assert.equal((await ask(dashboard, "/")).status, 200, "the server still serves");
});

test("a dashboard move obeys the same gate as trickster story set: a fact-decided stage and an open sub-task are refused", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const move = (id, stage) => ask(dashboard, `/api/stories/${id}/stage`, { method: "POST", origin, token: TOKEN, body: { stage } });
  // #1's stage now follows from a fact: the CLI refuses a typed stage without --force
  assert.equal(where.store.record({ story: "1", kind: "agent-started", by: "builder", data: { role: "builder", branch: "feature/a-1-cart" } }).error, undefined);
  const cli = spawnSync(process.execPath, [CLI, "story", "set", "1", "--stage", "done"], { cwd: where.main, encoding: "utf8", windowsHide: true });
  assert.equal(cli.status, 1, cli.stdout);
  const refused = await move(1, "done");
  assert.ok(refused.status >= 400 && refused.status < 500, refused.body);
  assert.match(refused.body, /follows from agent-started/);
  assert.equal(where.store.read().items.find((one) => one.id === 1).stage, "building");
  // #4 has an open sub-task: Done is refused by the story rules
  const { withItem } = lib("story", "stories.js"); const { addTask } = lib("story", "extras.js");
  assert.equal(where.store.change((list) => withItem(list, "4", (item) => addTask(item, "Proofread", Date.now()))).status, 200);
  const open = await move(4, "done");
  assert.equal(open.status, 409, open.body); assert.match(open.body, /sub-task/);
  assert.notEqual(where.store.read().items.find((one) => one.id === 4).stage, "done");
});

test("a foreign Origin → 403 on a GET and a POST, even with the token", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const port = dashboard.address().port;
  for (const origin of ["http://evil.example", `http://127.0.0.1:${port + 1}`, "null", `https://127.0.0.1:${port}`]) {
    assert.equal((await ask(dashboard, "/", { origin })).status, 403, `GET Origin ${origin}`);
    assert.equal((await ask(dashboard, "/api/stories", { method: "POST", origin, token: TOKEN, body: { text: "From afar" } })).status, 403, `POST Origin ${origin}`);
  }
  assert.equal((await ask(dashboard, "/", { origin: `http://localhost:${port}` })).status, 200);
  assert.ok(!where.store.read().items.some((item) => item.title === "From afar"), "nothing added from a foreign page");
});

test("every POST needs the start token: none or a wrong one → 403, nothing written; the right one adds the idea", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const before = fs.readFileSync(where.store.file, "utf8");
  assert.equal((await ask(dashboard, "/api/stories", { method: "POST", origin, body: { text: "No token" } })).status, 403);
  assert.equal((await ask(dashboard, "/api/stories", { method: "POST", origin, token: "wrong", body: { text: "Wrong token" } })).status, 403);
  assert.equal((await ask(dashboard, "/api/stories/1/stage", { method: "POST", origin, body: { stage: "hold" } })).status, 403);
  assert.equal(fs.readFileSync(where.store.file, "utf8"), before, "the story list untouched");
  const added = await ask(dashboard, "/api/stories", { method: "POST", origin, token: TOKEN, body: { text: "A new idea\n\nwith details" } });
  assert.equal(added.status, 200, added.body);
  const item = where.store.read().items.find((one) => one.title === "A new idea");
  assert.ok(item, "the idea is a story");
  assert.equal(item.stage, "inbox");
  assert.equal(item.by, "you");
  const moved = await ask(dashboard, `/api/stories/${item.id}/stage`, { method: "POST", origin, token: TOKEN, body: { stage: "todo" } });
  assert.equal(moved.status, 200, moved.body);
  assert.equal(where.store.read().items.find((one) => one.id === item.id).stage, "todo");
  assert.equal((await ask(dashboard, "/api/stories", { method: "POST", origin, token: TOKEN, body: { text: "x" }, type: "text/plain" })).status, 415);
});

test("the page carries the start token for its own buttons; the CLI prints it", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  assert.equal(dashboard.token, TOKEN);
  assert.match(await html(dashboard, "/"), new RegExp(`data-token="${TOKEN}"`));
  const { createDashboard } = lib("dashboard", "server.js");
  const fresh = createDashboard({ root: where.main, port: 0 });
  assert.match(fresh.token, /^[0-9a-f]{32,}$/, "a random token per start");
  assert.notEqual(fresh.token, createDashboard({ root: where.main, port: 0 }).token);
});

test("no route approves lane commands or changes approvals", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  for (const route of ["/api/approve", "/api/approvals", "/api/lanes/approve", "/api/commands/approve", "/api/config"]) {
    assert.equal((await ask(dashboard, route, { method: "POST", origin, token: TOKEN, body: { command: "npm test" } })).status, 404, route);
  }
  assert.ok(dashboard.postRoutes.length > 0);
  for (const route of dashboard.postRoutes) assert.doesNotMatch(String(route), /approv|config|lane/i);
});

test("story text is escaped on every page: titles, needs, steps, details, an agent's doing and a check's output", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  for (const route of ["/", "/todo", "/story/2", "/checks", "/runs", "/runs/2000-new"]) {
    const page = await html(dashboard, route);
    assert.doesNotMatch(page, /<img src=x/i, route);
    assert.doesNotMatch(page, /<script>(alert|step)/i, route);
    assert.doesNotMatch(page, /<b>(me|2 failed)<\/b>/i, route);
    assert.doesNotMatch(page, /src\/<search>/, route);
  }
  assert.match(await html(dashboard, "/story/2"), /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(await html(dashboard, "/story/2"), /&lt;script&gt;step\(\)&lt;\/script&gt; done/);
  assert.match(await html(dashboard, "/runs/2000-new"), /&lt;b&gt;2 failed&lt;\/b&gt;/);
});

// ---------- The extension registry

test("registry: a stage extension sits right after its core stage; one replacing a core stage or after none is refused, named", () => {
  const { loadRegistry } = lib("dashboard", "registry.js");
  const config = lib("lib", "config.js").withDefaults({ trickster: "1.0.0", extensions: [
    { kind: "stage", name: "Waiting for deploy", after: "merge", endsWith: "deployed" },
    { kind: "stage", name: "Checks", after: "spec", endsWith: "checked" },
    { kind: "stage", name: "Somewhere", after: "nowhere", endsWith: "x" },
    { kind: "lane", name: "e2e", command: "npm run e2e", files: ["e2e/**"] },
    { kind: "agents", dir: ".claude/agents" },
    { kind: "skills", dir: ".claude/skills" },
    { kind: "importer", name: "old", module: "tools/import/old.js" },
  ] });
  const registry = loadRegistry(process.cwd(), config);
  const names = registry.stages.map((stage) => stage.label);
  assert.equal(names[names.indexOf("Waiting merge") + 1], "Waiting for deploy");
  assert.deepEqual(names.filter((name) => name === "Checks"), ["Checks"], "the core Checks stays once");
  assert.ok(!names.includes("Somewhere"));
  for (const core of lib("story", "stages.js").STAGES) assert.ok(registry.stages.some((stage) => stage.id === core.id), `core stage ${core.id} kept`);
  assert.equal(registry.problems.length, 2);
  assert.match(registry.problems.join("\n"), /Checks.*core stage/);
  assert.match(registry.problems.join("\n"), /Somewhere.*nowhere/);
  assert.deepEqual(registry.lanes.map((lane) => lane.name), ["e2e"]);
  assert.deepEqual(registry.agents, [".claude/agents"]);
  assert.deepEqual(registry.skills, [".claude/skills"]);
  assert.deepEqual(registry.importers.map((one) => one.name), ["old"]);
});

test("Board: the stage extension's column follows its core stage's; a done story without its end fact waits there", async (t) => {
  const where = fixture(t, { extensions: [{ kind: "fact", name: "deployed" }, { kind: "stage", name: "Waiting for deploy", after: "merge", endsWith: "deployed" }] });
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/");
  // rewritten for part 3 (dashboard-part3.md, "Columns", "After merge"): an extension stage after Merge is a lane of After merge
  const merged = (body) => body.slice(body.indexOf("After merge"));
  const lanes = merged(page);
  assert.ok(lanes.indexOf("Waiting for deploy") >= 0 && lanes.indexOf("Waiting for deploy") < lanes.indexOf("Done · last 7 days"), "its lane comes before Done");
  assert.ok(lanes.indexOf("Old release notes") > lanes.indexOf("Waiting for deploy") && lanes.indexOf("Old release notes") < lanes.indexOf("Done · last 7 days"), "the story waits there");
  fs.appendFileSync(path.join(where.dir, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: "5", kind: "deployed", by: "you", data: {} })}\n`);
  const after = merged(await html(dashboard, "/"));
  assert.ok(after.indexOf("Old release notes") > after.indexOf("Done · last 7 days"), "Done once its end fact is recorded");
});

test("a page extension loads from its module; a broken one is named on the page and the core pages still serve", async (t) => {
  const where = fixture(t, { extensions: [
    { kind: "page", name: "Coverage", module: "tools/coverage-page.js" },
    { kind: "page", name: "Broken", module: "tools/broken-page.js" },
    { kind: "page", name: "Missing", module: "tools/missing-page.js" },
    { kind: "page", name: "Throws", module: "tools/throws-page.js" },
  ] });
  fs.mkdirSync(path.join(where.main, "tools"));
  fs.writeFileSync(path.join(where.main, "tools", "coverage-page.js"), "module.exports = { render: ({ esc, stories }) => `<p>Coverage of ${esc(stories.length)} stories</p>` };\n");
  fs.writeFileSync(path.join(where.main, "tools", "broken-page.js"), "throw new Error('broken on load');\n");
  fs.writeFileSync(path.join(where.main, "tools", "throws-page.js"), "module.exports = { render: () => { throw new Error('broken on render'); } };\n");
  const dashboard = await serve(t, where.main);
  const board = await html(dashboard, "/");
  assert.match(board, /Broken.*broken on load/s);
  assert.match(board, /Missing.*(not found|Cannot find)/is);
  assert.match(board, /href="\/x\/coverage"/);
  for (const route of ["/todo", "/checks", "/runs", "/story/1"]) await html(dashboard, route);
  assert.match(await html(dashboard, "/x/coverage"), /Coverage of 5 stories/);
  const throws = await ask(dashboard, "/x/throws");
  assert.equal(throws.status, 500);
  assert.match(throws.body, /Throws.*broken on render/s);
  assert.match(throws.body, /href="\/todo"/, "the shell still draws");
  assert.equal((await ask(dashboard, "/x/broken")).status, 404);
});

// ---------- The core pages from a fixture state

test("Board: the columns in workflow order, the story cards, what needs you, the owner and the pipeline", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/");
  // rewritten for part 3: the By-main-story Board has lanes under the column heads; the columns are the Flat view's
  const heads = [...page.matchAll(/<div\b(?=[^>]*\bclass="[^"]*\bch\b)[^>]*\bdata-column="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(heads, ["todo", "spec", "building", "checks", "look", "merge"]);
  const flat = [...(await html(dashboard, "/?group=off")).matchAll(/data-col="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(flat.filter((id) => id !== "hold"), ["todo", "spec", "building", "checks", "look", "merge"]);
  for (const title of ["Cart total", "Search page", "Release notes page", "Old release notes"]) assert.match(page, new RegExp(title));
  assert.match(page, /data-needs-you[^>]*>[\s\S]*Answer &lt;b&gt;me&lt;\/b&gt;/);
  assert.match(page, /builder/);
  assert.match(page, /PR #12/);
  assert.match(page, /data-owner[^>]*>[\s\S]*alice[\s\S]*this clone/i);
  assert.match(page, /data-pipeline/);
  assert.match(page, /data-palette/, "the Ctrl K palette");
  assert.match(page, /<svg class="ico"/, "the icons");
  assert.match(page, /src="\/assets\/client\.js"/);
  assert.match(page, /href="\/assets\/look\.css"/);
  assert.equal((await ask(dashboard, "/assets/client.js")).status, 200);
  assert.match((await ask(dashboard, "/assets/look.css")).type, /text\/css/);
});

test("story panel: the lifecycle stepper, the chips, steps by stage, the move log (part 4 replaces the stage log); an unknown story → 404", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/story/3");
  assert.match(page, /data-stepper/);
  assert.match(page, /data-step="spec"[^>]*data-state="done"/);
  assert.match(page, /data-step="building"[^>]*data-state="now"/);
  assert.match(page, /data-step="merge"[^>]*data-state="todo"/);
  assert.match(page, /feature\/a-3-search/);
  assert.match(page, /data-move-log/);
  assert.equal((await ask(dashboard, "/story/99")).status, 404);
  assert.equal((await ask(dashboard, "/story/abc")).status, 404);
});

test("to-do list: the groups in order (Needs you, Agents working, Next, Waiting merge), Inbox, Done, the + Idea form", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/todo");
  const groups = [...page.matchAll(/data-group="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(groups.filter((id) => ["needs", "working", "next", "waiting", "done"].includes(id)), ["needs", "working", "next", "waiting", "done"]);
  assert.match(page, /data-idea-form/);
  assert.match(page, /Cart total/);
});

test("Today is gone: /today is 404 (dashboard spec)", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await ask(dashboard, "/today")).status, 404);
  // TODO part 3: the old Today checks (needs-you titles escaped, "Resume the <cart> story" hand-off, running agent,
  // last check docs red) move to the Board head's folded hand-off and plan lines.
});

test("Checks: each lane's latest result and the insights (fail rate, slowest; no retry insight); none: no checks yet", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/checks");
  assert.match(page, /data-lane="unit"[^>]*data-state="green"/);
  assert.match(page, /data-lane="docs"[^>]*data-state="red"/);
  assert.match(page, /data-insight="fail-rate"[\s\S]*unit[\s\S]*1 of 2/);
  assert.doesNotMatch(page, /data-insight="retried"/, "a flaky test is fixed, never re-run: no retry insight");
  assert.match(page, /data-insight="slowest"[\s\S]*unit/);
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true });
  assert.match(await html(dashboard, "/checks"), /No checks yet/);
  assert.match(await html(dashboard, "/runs"), /No runs yet/);
});

test("Runs: every check run newest first with its lanes and time; one run's page with each lane's output", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/runs");
  const runs = [...page.matchAll(/data-run="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(runs, ["2000-new", "1000-old"]);
  assert.match(page, /15\.5 s/, "the run's time: its lanes' seconds");
  const one = await html(dashboard, "/runs/2000-new");
  assert.match(one, /docs/);
  assert.match(one, /2 failing/);
  assert.match(one, /2 attempts/, "an old run record with two attempts still shows");
  for (const bad of ["/runs/..%2Fstories", "/runs/nope", "/runs/a.b"]) assert.equal((await ask(dashboard, bad)).status, 404, bad);
});

test("Running now: the agents at work with their story and what they do; an entry over 12 h is left out; no page of its own", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await ask(dashboard, "/running")).status, 404, "its content is on the Board (part 3)");
  const page = await html(dashboard, "/");
  assert.match(page, /data-agent="builder"/);
  assert.match(page, /#3/);
  assert.match(page, /Edit: src\/&lt;search&gt;\.js/);
  assert.doesNotMatch(page, /data-agent="test-writer"/);
  const { agentsOf } = lib("dashboard", "running.js");
  assert.deepEqual(agentsOf([{ role: "x", job: "#2 y", since: new Date().toISOString() }, null, "bad"]).map((agent) => agent.story), [2]);
});

test("lifecycle: an on-hold story has no current step; the pipeline counts the open stories per stage", () => {
  const { stepper, pipeline } = lib("dashboard", "lifecycle.js");
  const held = stepper({ stage: "hold", stageLog: [{ stage: "todo", at: "2026-11-24T08:00:00Z" }, { stage: "spec", at: "2026-11-24T09:00:00Z" }, { stage: "hold", at: "2026-11-24T10:00:00Z" }] });
  assert.doesNotMatch(held, /data-state="now"/);
  assert.match(held, /data-hold/);
  const counts = pipeline([{ stage: "spec" }, { stage: "spec" }, { stage: "building" }, { stage: "done" }]);
  assert.match(counts, /data-pipe="spec"[^>]*>[\s\S]*?2/);
  assert.doesNotMatch(counts, /data-pipe="done"/);
});


test("story panel over the Board: /story/<id> draws the Board plus a 420px right-side panel with a Close link to /", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/story/3");
  assert.match(page, /data-part="lanes"/, "the Board stays");
  assert.match(page, /Cart total/);
  assert.match(page, /<aside class="story-panel" data-story-panel="3"[^>]*>[\s\S]*data-panel="3"[\s\S]*<\/aside>/);
  assert.match(page, /<aside class="story-panel"[\s\S]*<a [^>]*href="\/"[^>]*data-panel-close|<aside class="story-panel"[\s\S]*<a [^>]*data-panel-close[^>]*href="\/"/);
  assert.doesNotMatch(await html(dashboard, "/"), /story-panel/);
  assert.match(await html(dashboard, "/"), /<a class="story story-card[^"]*" data-story="3" href="\/story\/3"/);
  assert.equal((await ask(dashboard, "/story/99")).status, 404);
  assert.equal((await ask(dashboard, "/story/abc")).status, 404);
});

test("story panel over the Board: the panel's CSS and the client's Esc, Close and Back without a reload", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const css = (await ask(dashboard, "/assets/look.css")).body;
  const rule = css.match(/\.story-panel\s*\{([^}]*)\}/)?.[1] || "";
  assert.match(rule, /position:\s*fixed/);
  assert.match(rule, /right:\s*0/);
  assert.match(rule, /width:\s*420px/);
  const client = (await ask(dashboard, "/assets/client.js")).body;
  assert.match(client, /Escape/);
  assert.match(client, /data-panel-close/);
  assert.match(client, /history\.(pushState|replaceState)/);
  assert.match(client, /popstate/);
});

test("story panel over the Board: the aside is labelled; the client focuses Close on open and gives focus back to the card", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  assert.match(await html(dashboard, "/story/3"), /<aside class="story-panel"[^>]*aria-label="Story #3"/);
  const client = (await ask(dashboard, "/assets/client.js")).body;
  assert.match(client, /panel-close[\s\S]{0,80}\.focus\(\)|\.focus\(\)[\s\S]{0,80}panel-close/, "Close takes focus when the panel opens");
  assert.match(client, /opener[\s\S]{0,200}\.focus\(\)/, "Esc and Close return focus to the card that opened it");
});
