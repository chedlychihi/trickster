// #1078 (docs/specs/light-one-builder.md, journey one-builder): one builder beside one Codex job. The codex fixture's
// project (fake Codex only); agent starts go through the hook as Claude Code runs it; a silent agent is an old entry.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const TAKEN = /1 builder places? (?:is|are) taken: /;

// the codex fixture's story #1 (a card, tests written) and a docs story #2 and #3, the fake Codex
function oneBuilder(t) {
  const p = require("../helpers/codex").fixture(t, true, "dirty");
  for (const title of ["Second é", "Third é"]) p.store.change((list) => require("../../scripts/story/stories").addStory(list, { title, kind: "docs" }));
  require("../helpers/stage-moves").legacyMove(p.store, 1, "tests", { branch: "feature/a-1-value" });
  const env = () => ({ ...p.env, TRICKSTER_AGENT: "", CLAUDE_PROJECT_DIR: p.main });
  p.cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, env: env(), encoding: "utf8", windowsHide: true, timeout: 120000 });
  p.ok = (...args) => { const done = p.cli(...args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`); return done.stdout; };
  let count = 0;
  p.start = (story) => spawnSync(process.execPath, [HOOK], { cwd: p.main, env: env(), encoding: "utf8", windowsHide: true, timeout: 120000,
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent",
      tool_input: { subagent_type: "trickster:builder", description: `job ${count += 1}`, prompt: `Job card on story #${story}, branch feature/x.` } }) });
  p.idle = () => p.ok("story", "orchestrate", "--no-status").split("\n").filter((line) => /^Idle slot: .*is ready$/.test(line));
  return p;
}

test("one builder: a second start is refused, a Codex job still starts, and --unset brings the project's number back", { timeout: 300000 }, (t) => {
  const p = oneBuilder(t);
  p.ok("set", "work.builders", "1");
  assert.equal(p.start(2).status, 0);
  const second = p.start(3);
  assert.equal(second.status, 2, second.stdout + second.stderr);
  assert.match(second.stderr, TAKEN);
  p.ok("codex", "run", "1");
  p.ok("set", "--unset", "work.builders");
  const third = p.start(3);
  assert.equal(third.status, 0, third.stderr);
});

test("a builder that gives no sign holds its place for the start and the idle line, and after 30 minutes for neither", { timeout: 300000 }, (t) => {
  const p = oneBuilder(t);
  p.ok("set", "work.builders", "1");
  const silent = (min) => {
    const at = new Date(Date.now() - min * 60000).toISOString();
    fs.writeFileSync(path.join(p.store.dir, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#2 Second é", since: at, agentId: "a1" }]));
  };
  silent(12);
  assert.deepEqual(p.idle(), []);
  const why = p.start(3);
  assert.equal(why.status, 2, why.stdout + why.stderr);
  assert.match(why.stderr, /no sign for 12 min; free at \d\d:\d\d if it stays silent/);
  silent(31);
  assert.equal(p.idle().length, 1);
  assert.equal(p.start(3).status, 0);
});
