// Existing regression cases, loaded by test/phase6-dashboard.test.js.
const { test, assert, fs, http, path, spawnSync, ROOT, project, minimalConfig, lib, CLI, TOKEN, EVIL, fixture, serve, ask, html } = require("./legacy-phase6-shared");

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
  assert.match(page, /Edit &lt;search&gt;\.js/, "the last file, cut to its file name (#342 fix round 1)");
  assert.doesNotMatch(page, /data-agent="test-writer"/);
  const { agentsOf } = lib("dashboard", "running.js");
  assert.deepEqual(agentsOf([{ role: "x", job: "#2 y", since: new Date().toISOString() }, null, "bad"]).map((agent) => agent.story), [2]);
});

test("lifecycle: an on-hold story has no current step", () => {
  const { stepper } = lib("dashboard", "lifecycle.js");
  const held = stepper({ stage: "hold", stageLog: [{ stage: "todo", at: "2026-11-24T08:00:00Z" }, { stage: "spec", at: "2026-11-24T09:00:00Z" }, { stage: "hold", at: "2026-11-24T10:00:00Z" }] });
  assert.doesNotMatch(held, /data-state="now"/);
  assert.match(held, /data-hold/);
});

test("the dead builders are gone: lifecycle exports only stepper, running only agentsOf, lists only todoPage (#365)", () => {
  assert.deepEqual(Object.keys(lib("dashboard", "lifecycle.js")), ["stepper"]);
  assert.deepEqual(Object.keys(lib("dashboard", "running.js")), ["agentsOf"]);
  assert.deepEqual(Object.keys(lib("dashboard", "lists.js")), ["todoPage"]);
});

test("story panel over the Board: /story/<id> draws the Board plus a 420px right-side panel with a Close link to /", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await html(dashboard, "/story/3");
  assert.match(page, /data-part="board-cols"/, "the Board stays"); // #342: Flat (board-cols) is the default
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
  assert.match(rule, /width:\s*540px/); // the peek (#681)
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

