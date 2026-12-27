// #1078 (docs/specs/light-one-builder.md values 2 and 8, data file "Who takes this card"): the one Codex place. A card
// saved --for codex is Codex's while Codex can take it; the start hook, `can-start`, the call line and the idle line say
// the same. Only the fake Codex of test/helpers/codex.js; a job another process holds is a record with a live pid.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { fixture, CARD } = require("../helpers/codex");
const { cardFor } = require("../helpers/card");
const Cards = require("../../scripts/story/cards");
const { onPath } = require("../../scripts/install/analyse");

const CLI = path.join(ROOT, "bin", "trickster.js");
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const SAVED = /#1 is saved for Codex and Codex is free: trickster codex run 1\./;
const DEAD_PID = 2147483646; // no process can hold it

/** The fixture's story #1 (tests written, a ready spec) with its card saved through the CLI, `who` as --for */
function world(t, who = "codex", { enabled = true } = {}) {
  const p = fixture(t, enabled, "dirty");
  const env = () => ({ ...p.env, TRICKSTER_AGENT: "", CLAUDE_PROJECT_DIR: p.main });
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, env: env(), encoding: "utf8", windowsHide: true, timeout: 120000 });
  p.save = (by = who, text = CARD) => {
    const file = path.join(p.dir, "card é.md");
    fs.writeFileSync(file, text);
    const done = p.cli("story", "card", "save", "1", file, "--for", by);
    assert.equal(done.status, 0, `card save: ${done.stderr}`);
  };
  let count = 0;
  /** one builder start as Claude Code runs the hook; its entry and facts are taken back, so each start is a first build */
  p.start = () => {
    const facts = fs.readFileSync(p.store.factsFile);
    const done = spawnSync(process.execPath, [HOOK], { cwd: p.main, env: env(), encoding: "utf8", windowsHide: true, timeout: 120000,
      input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent",
        tool_input: { subagent_type: "trickster:builder", description: `job ${count += 1}`, prompt: "Job card on story #1, branch feature/a-1-value." } }) });
    fs.rmSync(path.join(p.store.dir, "agents-active.json"), { force: true });
    fs.writeFileSync(p.store.factsFile, facts);
    return { status: done.status, said: `${done.stdout}${done.stderr}` };
  };
  p.passes = (why) => { const done = p.start(); assert.equal(done.status, 0, `${why}: ${done.said}`); return done.said; };
  p.refused = (why, pattern) => { const done = p.start(); assert.equal(done.status, 2, `${why}: must be refused: ${done.said}`); assert.match(done.said, pattern, why); };
  p.job = (id, more = {}) => {
    fs.mkdirSync(path.join(p.store.dir, "codex"), { recursive: true });
    fs.writeFileSync(path.join(p.store.dir, "codex", `${id}.json`), JSON.stringify({ id, state: "running", runnerPid: process.pid, startedAt: new Date().toISOString(), ...more }));
  };
  p.noJob = (id) => fs.rmSync(path.join(p.store.dir, "codex", `${id}.json`), { force: true });
  p.facts = (kind) => fs.readFileSync(p.store.factsFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((one) => one.kind === kind);
  /** the `trickster next` line of story #1 */
  p.call = () => {
    const done = p.cli("next");
    assert.equal(done.status, 0, done.stderr);
    const line = done.stdout.split("\n").find((one) => one.includes("(#1): "));
    assert.ok(line, `no call line for #1:\n${done.stdout}`);
    return done.stdout.slice(done.stdout.indexOf(line));
  };
  p.save();
  // in work, as a story with its tests written is on the board: else the call and idle lines ask for a spec first
  require("../helpers/stage-moves").legacyMove(p.store, 1, "tests", { branch: "feature/a-1-value" });
  return p;
}

test("a builder for a card saved --for codex is refused with the command, by the hook and can-start; another card passes with the note", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.refused("saved for Codex, Codex free", SAVED);
  const asked = p.cli("story", "can-start", "1", "--as", "builder");
  assert.equal(asked.status, 1, asked.stdout);
  assert.match(`${asked.stdout}${asked.stderr}`, SAVED);
  p.save("either");
  assert.match(p.passes("saved for either"), /Codex could take this/);
});

test("another story's running job frees the card for a builder; a crashed or overdue job does not count", { timeout: 300000 }, (t) => {
  const p = world(t);
  const minutesAgo = (min) => new Date(Date.now() - min * 60000).toISOString();
  p.job(2);
  p.passes("another story's job runs");
  p.job(2, { runnerPid: DEAD_PID });
  p.refused("a dead runner leaves Codex free", SAVED);
  p.job(2, { startedAt: minutesAgo(56) }); // no saved timeout: codex.timeoutMinutes, else 45, plus 10
  p.refused("older than its timeout plus 10 minutes", SAVED);
  p.job(2, { startedAt: minutesAgo(56), timeoutMinutes: 90 });
  p.passes("its own longer timeout still runs");
});

test("this story's own Codex job holds it: running says wait, done and not collected says collect", { timeout: 300000 }, (t) => {
  const p = world(t, "builder"); // value 8: for any card, before the card rule
  p.job(1);
  p.refused("running", /#1 is being built by Codex: wait for it\./);
  assert.match(p.call(), /wait for it/);
  p.job(1, { state: "done" });
  p.refused("done, not collected", /#1 has a Codex job to collect: trickster codex collect 1\./);
  assert.match(p.call(), /trickster codex collect 1/);
});

test("a red or crashed job of this story leaves it to a builder", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.refused("before any job", SAVED);
  p.job(1, { state: "red" });
  p.passes("red");
  p.job(1, { runnerPid: DEAD_PID });
  p.passes("crashed");
});

test("the card rule is for the first build only: a fix round goes to a builder", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.refused("first build", SAVED);
  assert.ok(!p.store.record({ story: 1, kind: "agent-started", data: { role: "builder" } }).error);
  p.passes("a builder started since the card's save");
  assert.doesNotMatch(p.call(), /codex run/, "the call line names no Codex run for a fix round");
  p.save(); // a new save: newer than that start
  p.refused("saved again", SAVED);
  assert.ok(!p.store.record({ story: 1, kind: "built", data: { branch: "feature/a-1-value", commit: p.git("rev-parse", "HEAD").trim() } }).error);
  p.passes("built before");
});

/** `trickster codex run 1` refused for one of value 8's cases: recorded, no `check red`, a builder passes, a new save ends it */
function recordsRefusal(p, args, env) {
  const done = spawnSync(process.execPath, [CLI, "codex", "run", "1", ...args], { cwd: p.main, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(done.status, 1, done.stdout);
  assert.equal(p.facts("codex-refused").length, 1, `recorded: ${done.stderr}`);
  assert.equal(p.facts("codex-red").length, 0, "not shown as a red check");
  p.passes("after the recorded refusal");
}

test("a run refused because codex is missing is recorded and frees the story until its card is saved again", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.refused("before the run", SAVED);
  const git = path.dirname(onPath("git", process.env));
  const env = { ...Object.fromEntries(Object.entries(p.env).filter(([key]) => key.toUpperCase() !== "PATH")), PATH: git, TRICKSTER_AGENT: "" };
  assert.ok(!onPath("codex", env), "no codex, real or fake, on this PATH");
  recordsRefusal(p, [], env);
  p.save();
  p.refused("a newer save", SAVED);
});

test("a run refused for an incomplete card is recorded", { timeout: 300000 }, (t) => {
  const p = world(t);
  Cards.saveCard(p.store.dir, 1, "# Half a card\n", { for: "codex" });
  recordsRefusal(p, [], { ...p.env, TRICKSTER_AGENT: "" });
});

test("a run refused for a never-kind is recorded", { timeout: 300000 }, (t) => {
  const p = world(t);
  Cards.saveCard(p.store.dir, 1, cardFor(["skills/x/SKILL.md"], { risk: [] }), { for: "either" });
  recordsRefusal(p, [], { ...p.env, TRICKSTER_AGENT: "" });
});

test("a run refused because another job runs records nothing", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.job(2);
  assert.equal(p.cli("codex", "run", "1").status, 1);
  assert.equal(p.facts("codex-refused").length, 0);
  p.noJob(2);
  p.refused("Codex free again", SAVED); // the other refusal did not free the story
});

test("a run whose clone fails is recorded and frees the story", { timeout: 300000 }, (t) => {
  const p = world(t);
  // the story's branch gets an entry git refuses to check out on every system
  const blob = p.git("rev-parse", "feature/a-1-value:value.js").trim();
  const entries = p.git("ls-tree", "feature/a-1-value");
  const tree = spawnSync("git", ["mktree"], { cwd: p.main, input: `${entries}100644 blob ${blob}\t.git\n`, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(tree.status, 0, tree.stderr);
  const bad = p.git("commit-tree", tree.stdout.trim(), "-p", "feature/a-1-value", "-m", "an entry no checkout takes").trim();
  p.git("update-ref", "refs/heads/feature/a-1-value", bad);
  recordsRefusal(p, [], { ...p.env, TRICKSTER_AGENT: "" });
});

test("with Codex off and the builder places full a card saved for Codex is refused like any other", { timeout: 300000 }, (t) => {
  const p = world(t, "codex", { enabled: false });
  const busy = { role: "builder", job: "#2 other", since: new Date().toISOString(), agentId: "b1" };
  // p.start takes the list back after each start: written again for the one start
  fs.writeFileSync(path.join(p.store.dir, "agents-active.json"), JSON.stringify([busy, { ...busy, agentId: "b2" }]));
  p.refused("places full", /2 builder places are taken: /);
});

test("a finished job is still collected after the project turns Codex off", { timeout: 300000 }, (t) => {
  const p = world(t);
  const ran = p.cli("codex", "run", "1");
  assert.equal(ran.status, 0, ran.stderr);
  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, codex: { ...config.codex, enabled: false } }));
  const done = p.cli("codex", "collect", "1");
  assert.doesNotMatch(`${done.stdout}${done.stderr}`, /Codex is (?:off|disabled)/i);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8")).state, "collected", done.stderr);
});

test("a card saved --for codex whose tests are not written yet names the test-writer, not a Codex run", { timeout: 300000 }, (t) => {
  const p = world(t);
  const kept = fs.readFileSync(p.store.factsFile, "utf8").split("\n").filter((line) => !line.includes('"tests-written"'));
  fs.writeFileSync(p.store.factsFile, kept.join("\n"));
  const line = p.call().split("\n")[0];
  assert.match(line, /test-writer/);
  assert.doesNotMatch(line, /codex run/);
});

test("a clone that turns Codex off sends a card saved for Codex to a builder", { timeout: 300000 }, (t) => {
  const p = world(t);
  const off = p.cli("set", "codex.enabled", "false");
  assert.equal(off.status, 0, off.stderr);
  assert.doesNotMatch(p.call(), /codex run/);
  p.passes("Codex off for this clone");
});

test("a job saves its timeout", { timeout: 300000 }, (t) => {
  const p = world(t);
  const done = p.cli("codex", "run", "1", "--timeout-minutes", "90");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8")).timeoutMinutes, 90);
});

test("the call line of a saved card names what the start allows", { timeout: 300000 }, (t) => {
  const p = world(t);
  assert.match(p.call(), /trickster codex run 1/);
  p.job(2);
  assert.doesNotMatch(p.call(), /codex run/, "another job runs: a builder");
  p.noJob(2);
  p.save("builder");
  assert.doesNotMatch(p.call(), /codex run/, "saved for a builder");
  p.save("either");
  assert.doesNotMatch(p.call(), /codex run/, "either, a free builder place: a builder");
  const busy = { role: "builder", job: "#2 other", since: new Date().toISOString(), agentId: "b1" };
  fs.writeFileSync(path.join(p.store.dir, "agents-active.json"), JSON.stringify([busy, { ...busy, agentId: "b2" }]));
  assert.match(p.call(), /trickster codex run 1/, "either, builder places full, Codex free");
});

test("with Codex off a card saved for Codex goes to a builder", { timeout: 300000 }, (t) => {
  const p = world(t, "codex", { enabled: false });
  assert.doesNotMatch(p.call(), /codex run/);
  p.passes("Codex off");
});

test("the idle line offers Codex a ready story whose card is saved for it", { timeout: 300000 }, (t) => {
  const p = world(t);
  const lines = () => { const done = p.cli("story", "orchestrate", "--no-status"); assert.equal(done.status, 0, done.stderr); return done.stdout; };
  assert.match(lines(), /Idle slot: .*\(#1\) is ready for Codex/);
  p.job(2);
  assert.doesNotMatch(lines(), /ready for Codex/, "Codex busy");
});
