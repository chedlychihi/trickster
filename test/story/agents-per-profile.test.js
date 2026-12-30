// #1101 (docs/specs/agents-per-profile.md, Test plan "Journey agents-per-profile"): the start holds a setting's model and
// effort and how many of a kind run at once. The hook runs as Claude Code runs it, settings through `trickster set`, in a
// throwaway project; an agent's age is made with an old hook clock, never by waiting.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { pulse } = require("../helpers/agent-pulse");
const { smallCard } = require("../helpers/card");

const CLI = path.join(ROOT, "bin", "trickster.js");
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** Stories #1..#n; p.set / p.cli run trickster as the owner; p.start feeds an agent's start (claimed unless claim: false) */
function world(t, { stories = 1, profile } = {}) {
  const p = pulse(t, tpls);
  for (let n = 2; n <= stories; n += 1) p.ok("add", `Story ${n} é`, "--kind", "docs");
  if (profile) p.git("config", "--local", "trickster.work", profile);
  p.useProfile = (name) => p.git("config", "--local", "trickster.work", name);
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "" } });
  p.set = (key, value) => { const done = p.cli("set", `work.profiles.${key}`, String(value)); assert.equal(done.status, 0, `set ${key}: ${done.stderr}`); };
  let count = 0;
  p.input = (role, { story = 1, model, effort, line } = {}) => ({ hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent",
    tool_input: { subagent_type: `trickster:${role}`, description: `job ${count += 1}`, prompt: `Job card on story #${story}, branch feature/x.${line ? `\n${line}` : ""}`, ...(model ? { model } : {}), ...(effort ? { effort } : {}) } });
  p.start = (role, { min = 0, claim = true, ...options } = {}) => {
    const env = min ? { TRICKSTER_HOOK_NOW: String(Date.now() - min * 60000) } : {};
    const done = p.hook("agents-status", p.input(role, options), env);
    const id = `a${count}`;
    const own = { session_id: "s1", agent_id: id, agent_type: `trickster:${role}` };
    if (done.status === 0 && claim) p.hook("agents-status", { ...own, hook_event_name: "SubagentStart" }, env);
    const event = (hook_event_name, more) => p.feed("agents-status", { ...own, hook_event_name, ...more });
    return { status: done.status, err: done.stderr, said: done.stdout + done.stderr,
      tool: () => event("PostToolUse", { tool_name: "Read", tool_input: { file_path: "a.js" } }), stop: () => event("SubagentStop", { last_assistant_message: "PARTIAL" }) };
  };
  p.passes = (role, options) => { const done = p.start(role, options); assert.equal(done.status, 0, `${role} ${JSON.stringify(options || {})}: ${done.err}`); return done; };
  p.refused = (role, options) => { const done = p.start(role, options); assert.equal(done.status, 2, `${role} ${JSON.stringify(options || {})} must be refused: ${done.said}`); assert.match(done.err, /^Blocked: /m); return done.err; };
  return p;
}

test("a setting holds in its profile alone: a given or missing model that differs is refused, and clearing it lifts that", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("night.agents.card-reviewer.model", "haiku");
  p.passes("card-reviewer", { model: "opus" }).stop(); // normal has no setting
  const rows = p.cli("settings").stdout.split("\n").filter((line) => line.includes(".agents."));
  assert.equal(rows.length, 1, `only the set agent row: ${rows}`);
  assert.match(rows[0], /card-reviewer.*haiku/);
  p.useProfile("night");
  assert.match(p.refused("card-reviewer", { model: "opus" }), /haiku/);
  assert.match(p.refused("card-reviewer"), /haiku/, "a missing model ends up as the agent file's sonnet");
  p.passes("card-reviewer", { model: "haiku" }).stop();
  const cleared = p.cli("unset", "work.profiles.night.agents.card-reviewer.model");
  assert.equal(cleared.status, 0, cleared.stderr);
  p.passes("card-reviewer", { model: "opus" });
});

test("effort: high is refused with no setting; a setting's other effort is refused and a missing one only warns", { timeout: 120000 }, (t) => {
  const p = world(t);
  assert.match(p.refused("researcher", { effort: "high" }), /medium/);
  p.set("normal.agents.researcher.effort", "low");
  assert.match(p.refused("researcher", { effort: "medium" }), /\blow\b/);
  assert.match(p.passes("researcher").said, /effort/i, "the warning");
});

test("a brief with Route: tiny or Stronger: may name another model than the setting", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("normal.agents.card-reviewer.model", "sonnet");
  p.refused("card-reviewer", { model: "haiku" });
  p.passes("card-reviewer", { model: "haiku", line: "Route: tiny (at most 20 lines)" }).stop();
  p.passes("card-reviewer", { model: "opus", line: "Stronger: a parser the small model missed twice" });
});

test("story orchestrate and card brief name the model to start with", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("normal.agents.spec-reviewer.model", "opus");
  p.set("normal.agents.builder.model", "haiku");
  const card = path.join(p.wt, "..", "card é.md");
  fs.writeFileSync(card, smallCard());
  p.ok("card", "save", "1", card);
  const brief = p.ok("card", "brief", "1");
  assert.match(brief, /start builder with model: haiku/);
  assert.doesNotMatch(brief, /start spec-reviewer/, "only its own kind");
  const orchestrate = p.ok("orchestrate", "--no-status");
  assert.match(orchestrate, /start spec-reviewer with model: opus/);
  assert.match(orchestrate, /start builder with model: haiku/);
});

test("the third builder is refused with who runs and since when, and passes after one ends", { timeout: 120000 }, (t) => {
  const p = world(t, { stories: 3 });
  const first = p.passes("builder", { min: 12 });
  p.passes("builder", { story: 2, min: 4 });
  const why = p.refused("builder", { story: 3 });
  assert.match(why, /2 builders run:/);
  assert.match(why, /Story 1 é[^,]*\(12 min\)/);
  assert.match(why, /Story 2 é[^,]*\(4 min\)/);
  assert.match(why, /Start it when one is done/);
  assert.equal(p.listed().length, 2, "a refused start takes no place");
  first.stop();
  p.passes("builder", { story: 3 });
});

test("one refusal names the number first, then the wrong model", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("normal.agents.builder.model", "haiku");
  p.passes("builder", { model: "haiku" });
  p.passes("builder", { model: "haiku" });
  assert.match(p.refused("builder", { model: "opus" }), /2 builders run[\s\S]*haiku/);
});

test("starts at the same time take no more places than there are", { timeout: 120000 }, async (t) => {
  const p = world(t);
  const run = (input) => new Promise((done, fail) => {
    const child = spawn(process.execPath, [HOOK], { cwd: p.main, windowsHide: true, timeout: 100000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main } });
    child.stdout.resume();
    child.stderr.resume();
    child.on("error", (error) => { child.kill(); fail(error); });
    child.on("close", done);
    child.stdin.end(JSON.stringify({ cwd: p.main, ...input }));
  });
  const codes = await Promise.all([1, 2, 3, 4].map(() => run(p.input("builder"))));
  assert.deepEqual(codes.sort(), [0, 0, 2, 2]);
});

test("a place is free after 30 minutes without a sign, and after 5 for a start no agent claimed", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.passes("builder", { min: 31 }); // died without a word
  p.passes("builder", { min: 40 }).tool(); // an old start, a sign now: it counts
  p.passes("builder", { min: 6, claim: false }); // never came up
  p.passes("builder", { claim: false });
  assert.match(p.refused("builder"), /2 builders run/);
});

test("a started agent's entry keeps its model: the given one, else the role's; a resume that names none keeps none (#1256)", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.passes("builder", { model: "opus" });
  p.passes("card-reviewer");
  const resume = p.input("test-writer");
  resume.tool_input.resume = "b-1";
  assert.equal(p.hook("agents-status", resume).status, 0);
  assert.deepEqual(p.listed().map((entry) => [entry.role, entry.model]), [["builder", "opus"], ["card-reviewer", "sonnet"], ["test-writer", undefined]]);
});

test("a resumed builder passes and counts; a cloud entry does not count",{ timeout: 120000 }, (t) => {
  const p = world(t);
  p.write("agents-active.json", [{ role: "builder", job: "#1 cloud", since: new Date().toISOString(), cloud: true, branch: "feature/x" }]);
  const one = p.passes("builder");
  p.passes("builder");
  one.stop();
  for (const id of ["r1", "r2"]) p.feed("agents-status", { hook_event_name: "SubagentStart", session_id: "s1", agent_id: id, agent_type: "trickster:builder" });
  assert.equal(p.listed().filter((entry) => !entry.cloud).length, 3, "both resumed past the number");
  assert.match(p.refused("builder"), /3 builders run/);
});

test("test-writer and spec-reviewer run twice, explore-cheap three times, another kind once, and `most` raises it", { timeout: 120000 }, (t) => {
  const p = world(t, { stories: 3 });
  for (const kind of ["test-writer", "spec-reviewer"]) {
    p.passes(kind);
    p.passes(kind, { story: 2 });
    assert.match(p.refused(kind, { story: 3 }), new RegExp(`2 ${kind}`));
  }
  for (let n = 0; n < 3; n += 1) p.passes("explore-cheap");
  assert.match(p.refused("explore-cheap"), /3 explore-cheap/);
  p.passes("retro");
  assert.match(p.refused("retro"), /retro/);
  p.set("normal.agents.retro.most", 2);
  p.passes("retro");
  p.refused("retro");
  for (let n = 0; n < 3; n += 1) p.passes("researcher"); // one per pick (skills references, ux-research)
  assert.match(p.refused("researcher"), /3 researchers/);
});

test("effort above medium is refused for every agent start, also when the list is locked", { timeout: 120000 }, (t) => {
  const p = world(t);
  const high = (type) => {
    const input = p.input("x", { effort: "high" });
    if (type) input.tool_input.subagent_type = type;
    else delete input.tool_input.subagent_type;
    const done = p.hook("agents-status", input);
    assert.equal(done.status, 2, `${type}: ${done.stderr}`);
    assert.match(done.stderr, /^Blocked: .*above medium/m);
  };
  for (const type of [undefined, "general-purpose", "Explore", "my-reviewer", "other:researcher"]) high(type);
  fs.writeFileSync(path.join(p.state, "agents-active.json.lock"), JSON.stringify({ pid: process.pid })); // held by a live process
  for (const type of ["Explore", "trickster:researcher"]) high(type);
});

test("a kind nobody has is refused with the list of kinds", { timeout: 120000 }, (t) => {
  const p = world(t);
  const done = p.cli("set", "work.profiles.normal.agents.reseacher.model", "haiku");
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /reseacher[\s\S]*builder[\s\S]*researcher/);
});

test("an entry dated in the future counts as now, so its place frees", { timeout: 120000 }, (t) => {
  const p = world(t);
  const later = new Date(Date.now() + 5 * 3600000).toISOString();
  p.write("agents-active.json", ["f1", "f2"].map((agentId) => ({ role: "builder", job: "#1 later", since: later, doingAt: later, agentId })));
  assert.match(p.refused("builder"), /2 builders run/);
  for (const one of p.listed()) for (const key of ["since", "doingAt"]) assert.ok(Date.parse(one[key]) <= Date.now(), `${key} ${one[key]}`);
});

test("a resume through the Agent tool passes without naming a model", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("normal.agents.card-reviewer.model", "haiku");
  const input = p.input("card-reviewer");
  input.tool_input.resume = "a7";
  const done = p.hook("agents-status", input);
  assert.equal(done.status, 0, done.stderr);
});

test("another plugin's agent of the same name is neither counted nor held", { timeout: 120000 }, (t) => {
  const p = world(t);
  const theirs = p.input("retro");
  theirs.tool_input.subagent_type = "other:retro";
  assert.equal(p.hook("agents-status", theirs).status, 0);
  p.passes("retro");
});

test("an agent list that cannot be read refuses nothing and says so", { timeout: 120000 }, (t) => {
  const p = world(t);
  fs.writeFileSync(path.join(p.state, "agents-active.json"), "{ half a li");
  assert.match(p.passes("builder", { claim: false }).said, /list/i);
});

test("with builders 0 a builder is refused because the main conversation builds, not told to wait for another builder", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("normal.builders", 0);
  const why = p.refused("builder");
  assert.match(why, /builders is 0\): the main conversation builds/);
  assert.doesNotMatch(why, /when one is done/, "there is none to wait for");
});

test("a Lens: brief line makes no second reviewer of a role on a story", { timeout: 120000 }, (t) => {
  const p = world(t, { stories: 2 });
  for (const role of ["card-reviewer", "security-reviewer", "ux-reviewer"]) {
    p.passes(role, { line: "Lens: security" });
    p.passes(role, { story: 2 });
    assert.ok(p.refused(role, { line: "Lens: edges" }).includes(role));
  }
  assert.ok(p.listed().every((one) => !Object.hasOwn(one, "lens")));
});
