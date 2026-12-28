// #1198 (docs/features/reviews-and-building.md, journey own-agents-verdict): a `stop` agent is a reviewer. Its verdict through
// `trickster verdict`, the one `approved` fact, the round-cap accept and the refusals. Real hooks and CLI, fake `gh`.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { put } = require("../helpers/ship");
const { ROOT } = require("../helpers/project");
const { command } = require("../helpers/verdict-command");
const { world, agentFile, NAME, FILE, ENTRY } = require("../helpers/own-agents");

const T = { timeout: 300000 };

/** story #1 built at a green head, the own agent placed; no verdict yet */
function ready(t) {
  const p = world(t);
  p.place();
  p.sha = p.change("A/input.txt", { roles: [] });
  p.green();
  return p;
}

test("CHANGES writes no approval and refuses the merge; a fix and APPROVED release it", T, (t) => {
  const p = ready(t);
  p.coreSays();
  p.ownSays("CHANGES");
  assert.equal(p.approved().length, 0);
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), new RegExp(NAME));
  assert.equal(p.state1(), "OPEN");
  const sha = p.change("A/input.txt");
  p.green();
  p.ownSays("APPROVED");
  assert.deepEqual(p.approved().map((one) => one.data.sha), [sha]);
  p.mergedOk(p.merge());
});

test("the card-reviewer's APPROVED alone writes no approval; the own agent's writes exactly one", T, (t) => {
  const p = ready(t);
  command(p, "card-reviewer", cardStarted(p), ["APPROVED", "--sha", p.sha]);
  assert.equal(p.verdictRun.status, 0, p.say(p.verdictRun));
  assert.equal(p.approved().length, 0);
  p.ownSays("APPROVED");
  assert.deepEqual(p.approved().map((one) => one.data.sha), [p.sha]);
});

/** a card-reviewer started through the hooks → its agent id */
function cardStarted(p, id = "card-1") {
  const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt: "Job card on story #1, branch feature/x." } });
  assert.equal(started.status, 0, started.stderr);
  p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:card-reviewer", agent_id: id });
  return id;
}

test("card-reviewer and the own agent approve at the same moment: exactly one approval", T, async (t) => {
  const p = ready(t);
  cardStarted(p);
  assert.equal(p.startOwn("own-1").status, 0);
  const calls = [p.logOwn("card-1", "APPROVED", p.sha, "trickster:card-reviewer"), p.logOwn("own-1", "APPROVED", p.sha)];
  const runs = await Promise.all(calls.map((args) => new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "verdict", ...args], { cwd: p.main, env: p.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    let out = "";
    child.stdout.on("data", (data) => { out += data; }); child.stderr.on("data", (data) => { out += data; });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    child.on("close", (status) => resolve({ status, out }));
  })));
  assert.deepEqual(runs.map((one) => one.status), [0, 0], runs.map((one) => one.out).join("\n"));
  assert.deepEqual(p.approved().map((one) => one.data.sha), [p.sha]);
});

test("the user's accept at the round cap stands at that head; a new commit asks again", T, (t) => {
  const p = ready(t);
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1) p.change("A/input.txt", { roles: [] });
    p.ownSays("CHANGES");
  }
  const item = JSON.parse(require("node:fs").readFileSync(path.join(p.state, "stories.json"), "utf8")).items[0];
  const step = item.steps.find((one) => one.type === "question" && /^Round cap: #1/.test(one.text) && !one.done);
  assert.ok(step, "the own agent's rounds make the round-cap question");
  const answered = p.run("story", ["answer", `1.${step.id}`, "accept"], { cwd: p.main });
  assert.equal(answered.status, 0, p.say(answered));
  const next = p.change("A/input.txt");
  p.refusedFor(p.merge(), next);
});

test("the user's accept at the round cap lets the accepted head merge", T, (t) => {
  const p = ready(t);
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1) p.change("A/input.txt", { roles: [] });
    p.ownSays("CHANGES");
  }
  p.coreSays();
  p.green();
  const item = JSON.parse(require("node:fs").readFileSync(path.join(p.state, "stories.json"), "utf8")).items[0];
  const step = item.steps.find((one) => one.type === "question" && !one.done);
  assert.ok(step, "the round-cap question is open");
  assert.equal(p.run("story", ["answer", `1.${step.id}`, "accept"], { cwd: p.main }).status, 0);
  p.mergedOk(p.merge());
});

/** the verdict of an agent of `name` is refused and leaves no fact */
function refused(p, name) {
  const before = p.factsOf("verdict").length;
  const done = p.own("APPROVED", { name });
  assert.notEqual(done.status, 0, p.say(done));
  assert.equal(p.factsOf("verdict").length, before, p.say(done));
}

test("another plugin's agent cannot speak as the card-reviewer", T, (t) => {
  const p = world(t);
  p.change("A/input.txt", { roles: [] });
  refused(p, "otherplug:card-reviewer");
});

test("an own file whose head says a core name cannot speak as that reviewer", T, (t) => {
  const p = world(t);
  p.place([], { ".claude/agents/my-check.md": agentFile({ name: "card-reviewer" }) });
  p.change("A/input.txt", { roles: [] });
  refused(p, "card-reviewer");
});

/** the verdict command of a call that carries an id and no type (a resumed agent) → its run */
function resumedSays(p, id, sha) {
  const args = ["APPROVED", "--sha", sha];
  const logged = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: id, tool_input: { command: `trickster verdict ${args.join(" ")}` } }) });
  assert.equal(logged.status, 0, logged.stderr);
  return p.run("verdict", args, { cwd: p.main });
}

test("a resumed agent of another plugin with no type on its call cannot speak as the card-reviewer", T, (t) => {
  const p = world(t);
  const sha = p.change("A/input.txt", { roles: [] });
  p.startOwn("other-1", "otherplug:card-reviewer");
  const done = resumedSays(p, "other-1", sha);
  assert.notEqual(done.status, 0, p.say(done));
  assert.equal(p.factsOf("verdict").length, 0);
});

test("trickster's card-reviewer, resumed with no type on its call, records its verdict", T, (t) => {
  const p = world(t);
  const sha = p.change("A/input.txt", { roles: [] });
  p.startOwn("card-9", "trickster:card-reviewer");
  const done = resumedSays(p, "card-9", sha);
  assert.equal(done.status, 0, p.say(done));
});

test("a core name without trickster's mark records nothing, with no file of that name in the project", T, (t) => {
  const p = world(t);
  p.change("A/input.txt", { roles: [] });
  refused(p, "card-reviewer");
});

test("with the base unread a card-reviewer's APPROVED writes no approval", T, (t) => {
  const p = ready(t);
  p.git("update-ref", "-d", "refs/remotes/origin/main");
  command(p, "card-reviewer", cardStarted(p), ["APPROVED", "--sha", p.sha]);
  assert.equal(p.verdictRun.status, 0, p.say(p.verdictRun));
  assert.equal(p.approved().length, 0);
});

test("unattended, the orchestrator cannot accept over an own agent's CHANGES", T, (t) => {
  const p = ready(t);
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1) p.change("A/input.txt", { roles: [] });
    p.ownSays("CHANGES");
  }
  const item = JSON.parse(require("node:fs").readFileSync(path.join(p.state, "stories.json"), "utf8")).items[0];
  const step = item.steps.find((one) => one.type === "question" && !one.done);
  put(p.trust, "switches.json", JSON.stringify({ nightRun: { value: new Date(Date.now() + 3600000).toTimeString().slice(0, 5), at: new Date(Date.now() - 3600000).toISOString(), by: "owner" } }));
  const answered = p.run("story", ["answer", `1.${step.id}`, "accept", "--unattended"], { cwd: p.main });
  assert.notEqual(answered.status, 0, p.say(answered));
  assert.match(p.say(answered), /command-tester's CHANGES is open/);
});

test("the override of a core reviewer records its verdict as today", T, (t) => {
  const p = world(t);
  p.place([{ kind: "override", replaces: "agent:card-reviewer", file: ".claude/agents/my-card.md" }], { ".claude/agents/my-card.md": agentFile({ name: "card-reviewer" }) });
  p.change("A/input.txt", { roles: [] });
  p.ownSays("APPROVED", { name: "card-reviewer" });
});

test("a placed agent whose file says effort above medium is not started", T, (t) => {
  const p = world(t);
  p.place([ENTRY], { [FILE]: agentFile({ effort: "high" }) });
  const run = p.startOwn("own-1");
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.match(run.stderr, /effort/);
});

test("a verdict of an agent that only the branch has an entry for is refused", T, (t) => {
  const p = world(t);
  const config = JSON.parse(require("node:fs").readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  p.commit(FILE, agentFile());
  p.change("trickster.config.json", { roles: [], text: JSON.stringify({ ...config, extensions: [ENTRY] }, null, 2) });
  refused(p, NAME);
});
