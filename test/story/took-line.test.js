// #1247 journey took-line (docs/specs/lowest-cost.md, value 4 and 5): at built, green and merged the main
// conversation hears how long it took; with runTokens on, the tokens too. Merges run the real CLI with the fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const MERGED = /merged, \d+\smin after the start: /;
const TOKENS = { work: { profiles: Object.fromEntries(["light", "normal", "turbo", "night"].map((name) => [name, { runTokens: "on" }])) } };

/** the lines queued for the main conversation, per session */
const queued = (state) => Object.fromEntries((fs.existsSync(state) ? fs.readdirSync(state) : []).filter((name) => name.startsWith("untold-facts-") && name.endsWith(".jsonl"))
  .map((name) => [name.slice("untold-facts-".length, -".jsonl".length), fs.readFileSync(path.join(state, name), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).map((line) => line.later ?? line)]));
const linesOf = (state, session) => (queued(state)[session] || []).join("\n");

/** a builder of story 1 from `from` to `to` minutes ago, its record one answer of 111 written and 222 re-read */
function builder(p, home, id, from, to) {
  const file = path.join(home, "projects", "agents", `${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ type: "assistant", message: { id, usage: { input_tokens: 0, output_tokens: 111, cache_read_input_tokens: 222, cache_creation_input_tokens: 0 } } })}\n`);
  const hook = (ago, input) => {
    const done = spawnSync(process.execPath, [HOOK], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
      env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, CLAUDE_CODE_SESSION_ID: "chat", TRICKSTER_HOOK_NOW: String(Date.now() - ago * C.MIN) },
      input: JSON.stringify({ cwd: p.main, session_id: "chat", ...input }) });
    assert.equal(done.status, 0, done.stderr);
  };
  hook(from, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", description: "build", prompt: "Job card on story #1." } });
  const agent = { agent_id: id, agent_type: "trickster:builder" };
  hook(from, { hook_event_name: "SubagentStart", ...agent });
  hook(to, { hook_event_name: "SubagentStop", ...agent, agent_transcript_path: file, last_assistant_message: "DONE: built" });
}
function building(t, extra = {}) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, ...extra }) });
  const home = C.claudeHome(t);
  return { p, home, state: C.stories(p.main) };
}

test("built: the main conversation is told the time of the builder's runs, without tokens by default", { timeout: 120000 }, (t) => {
  const s = building(t);
  builder(s.p, s.home, "a1", 20, 8);
  builder(s.p, s.home, "a2", 5, 0);
  const told = linesOf(s.state, "chat");
  assert.match(told, /built in 17 min/);
  assert.doesNotMatch(told, /token/i);
});

test("built with runTokens on: the line shows the tokens too", { timeout: 120000 }, (t) => {
  const s = building(t, TOKENS);
  builder(s.p, s.home, "a1", 12, 0);
  const line = linesOf(s.state, "chat").split("\n").find((one) => /built in 12 min/.test(one)) || "";
  assert.match(line, /token/i, `queued:\n${linesOf(s.state, "chat")}`);
  assert.match(line, /(?<!\d)(111|222|333)(?!\d)/);
});

test("built in the main conversation: the time since the story's first row", { timeout: 120000 }, (t) => {
  const s = building(t);
  C.addRows(s.state, C.agentRow({ role: "test-writer", seconds: 0 }, 30));
  const done = C.cli(s.p.main, ["story", "fact", "1", "built", "--force", "built in the main conversation"], { CLAUDE_CODE_SESSION_ID: "chat" });
  assert.equal(done.status, 0, done.stderr);
  assert.match(linesOf(s.state, "chat"), /built in 3[01] min/);
});

test("a time line alone ends no watch: it is told with the next news or at the next turn", (t) => {
  const lib = require("../../scripts/hooks/agents-status-lib");
  const file = lib.queueOf(C.stories(project(t).main), "chat"), dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  lib.push(dir, "chat", "#1: built in 12 min", true);
  assert.deepEqual(lib.take(file), [], "the watch's take: no news");
  assert.deepEqual(lib.take(file, true), ["#1: built in 12 min"], "a turn's take");
  lib.push(dir, "chat", "#1: built in 12 min", true);
  lib.push(dir, "chat", "news");
  assert.deepEqual(lib.take(file), ["#1: built in 12 min", "news"]);
});

test("green: the check's own output says how long it took", { timeout: 120000 }, (t) => {
  const L = require("../helpers/lanes");
  const p = L.fixture(t);
  C.claudeHome(t);
  L.seed(p);
  C.stories(p.main);
  const done = L.check(p, ["--story", "1", "--no-post", "--all"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.match(done.stdout, /green after \d/);
});

/** N open PRs, each story with one builder run 45 minutes back */
function shipping(t, count, extra = {}) {
  const { train, say } = require("../helpers/merge-train");
  const p = train(t, Array.from({ length: count }, () => ({})), extra);
  p.env.CLAUDE_CONFIG_DIR = C.claudeHome(t);
  for (let story = 1; story <= count; story += 1) C.addRows(p.state, C.agentRow({ story, agentId: `a${story}`, seconds: 0, tokens: C.tokens(111, 222) }, 45));
  const merge = (args, env = {}) => {
    p.asked(["1", ...args].join(" "));
    const run = p.run("merge", ["1", ...args], { env: { ...p.env, ...env } });
    assert.equal(run.status, 0, say(run));
    return run;
  };
  return { p, say, merge };
}

test("merged: merge says the time from the story's first row, without tokens by default", { timeout: 120000 }, (t) => {
  const { merge } = shipping(t, 1);
  const line = merge([]).stdout.split("\n").find((one) => MERGED.test(one)) || "";
  assert.match(line, /merged, 4[5-9]\smin after the start: /);
  assert.doesNotMatch(line, /token/i);
});

test("merged with runTokens on: the line shows the tokens too", { timeout: 120000 }, (t) => {
  const { merge, say } = shipping(t, 1, TOKENS);
  const run = merge([]);
  const line = run.stdout.split("\n").find((one) => MERGED.test(one)) || "";
  assert.match(line, /token/i, say(run));
  assert.match(line, /(?<!\d)(111|222|333)(?!\d)/);
});

test("merged by a train: a line for each story, none for one older than the kept rows", { timeout: 120000 }, (t) => {
  const { p, say } = shipping(t, 3);
  const old = new Date(Date.now() - 40 * 24 * 60 * C.MIN).toISOString();
  const list = path.join(p.state, "stories.json");
  const stories = JSON.parse(fs.readFileSync(list, "utf8"));
  stories.items.find((one) => one.id === 2).addedAt = old;
  fs.writeFileSync(list, JSON.stringify(stories));
  const facts = path.join(p.state, "facts.jsonl");
  fs.writeFileSync(facts, fs.readFileSync(facts, "utf8").split("\n").filter(Boolean).map(JSON.parse)
    .map((fact) => `${JSON.stringify(fact.kind === "added" && /(^|-)2$/.test(String(fact.story)) ? { ...fact, ts: old } : fact)}\n`).join(""));
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(run.stdout.split("\n").filter((one) => MERGED.test(one)).length, 2, say(run));
});

test("an unattended merge queues the line once for the story's session", { timeout: 120000 }, (t) => {
  const { seedState, entry, HOUR } = require("../helpers/switch");
  const { trustDir } = require("../../scripts/lib/main-checkout");
  const { p, merge } = shipping(t, 1);
  p.fact(1, "agent-started", "hook", { role: "builder", session: "story-session" });
  const later = new Date(Date.now() + HOUR);
  seedState(trustDir(p.main), { autoMerge: entry("on"), nightRun: { value: `${String(later.getHours()).padStart(2, "0")}:${String(later.getMinutes()).padStart(2, "0")}`, at: new Date(Date.now() - HOUR).toISOString(), by: "owner" } });
  merge(["--auto"], { CLAUDE_CODE_SESSION_ID: "merging-session" });
  const all = Object.values(queued(p.state)).flat().filter((one) => MERGED.test(one));
  assert.equal(all.length, 1, JSON.stringify(queued(p.state)));
  assert.match(linesOf(p.state, "story-session"), MERGED);
});

test("merged: a main row and a check before the first agent run do not start the clock", { timeout: 120000 }, (t) => {
  const { p, merge } = shipping(t, 1);
  const ago = (min) => new Date(Date.now() - min * C.MIN).toISOString();
  C.addRows(p.state, { kind: "main", story: 1, at: ago(200), startedAt: ago(201), seconds: 60, tokens: null, answers: 1, missingTokens: 1, missingSeconds: 0 },
    { kind: "check", story: 1, at: ago(150), seconds: 60, status: "green" });
  assert.match(merge([]).stdout, /merged, 4[5-9]\smin after the start: /);
});
