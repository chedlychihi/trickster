// #1190 (docs/specs/short-menu.md value 5, journey skill-used): each run of one of our skills leaves one line, and
// `trickster doctor` names a `step` skill that should have run and did not. The record is only ever written by the hook,
// so no test here depends on its file name or format.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy } = require("../helpers/project");

const DAY = 86400000;
const NOON = new Date().setUTCHours(12, 0, 0, 0);
const ago = (days) => NOON - days * DAY;
const run = (args, options) => spawnSync(process.execPath, args, { encoding: "utf8", windowsHide: true, timeout: 90000, ...options });

function fixture(t) {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" } }) });
  saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  /** one Skill call through the hook after every tool call; `agent` for a call inside a subagent */
  p.call = (skill, { days = 0, agent = false, args } = {}) => {
    const input = { hook_event_name: "PostToolUse", tool_name: "Skill", tool_input: { skill, args }, session_id: "s1", cwd: p.main, ...(agent ? { agent_id: "a1", agent_type: "trickster:builder" } : {}) };
    const done = run([path.join(ROOT, "scripts", "hooks", "agents-status.js"), "story-state"], { cwd: p.main, input: JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_HOOK_NOW: String(ago(days)) } });
    assert.equal(done.status, 0, done.stderr);
  };
  /** every line of the state folder (the pinned copy aside) that holds `word` */
  p.lines = (word, folder = state) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "pkg" ? [] : p.lines(word, file);
    return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.includes(word)).map((line) => ({ file, line }));
  });
  /** one story with this title, merged `merged` days ago (null: nothing shipped), in a clone 40 days old */
  p.shipped = (title, merged = 2) => {
    const added = run([path.join(ROOT, "bin", "trickster.js"), "story", "add", title], { cwd: p.main });
    assert.equal(added.status, 0, added.stderr);
    const facts = [{ ts: new Date(ago(40)).toISOString(), story: null, kind: "profile-set", by: "claude", data: {} },
      ...(merged === null ? [] : [{ ts: new Date(ago(merged)).toISOString(), story: "1", kind: "merged", by: "ship", data: {} }])];
    fs.writeFileSync(path.join(state, "facts.jsonl"), facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
  };
  /** the names in doctor's note, [] without one */
  p.named = () => {
    const done = run([path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main });
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
    const start = "note: should run and did not in the last 14 days: ";
    const note = done.stdout.split(/\r?\n/).find((line) => line.startsWith(start));
    return note ? note.slice(start.length).split(", ").map((one) => one.replace(/ \(.*\)$/, "")) : [];
  };
  return p;
}

test("a skill run of ours leaves one line with its day and who ran it, never the chat's text, and never stops the call", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.call("trickster:reuse-first", { args: "words of the chat" });
  p.call("trickster:reuse-first", { agent: true, args: "words of the chat" });
  p.call("humanizer:humanizer");
  const lines = p.lines("reuse-first");
  assert.equal(lines.length, 2, "one line per call");
  const day = new Date(NOON).toISOString().slice(0, 10);
  for (const { line } of lines) { assert.ok(line.includes(day), line); assert.doesNotMatch(line, /words of the chat/); }
  assert.notEqual(lines[0].line, lines[1].line, "the chat's call and the agent's differ");
  assert.deepEqual(p.lines("humanizer"), [], "not our skill");
  p.call("sync");
  assert.equal(p.lines("\"sync\"").length, 1, "our skill without the prefix");
  fs.rmSync(lines[0].file);
  fs.mkdirSync(lines[0].file); // the record cannot be written
  p.call("trickster:reuse-first");
});

const UNRUN = ["ship-a-branch", "pr-format", "worktree", "sync"];
const NEVER = ["ci-failure", "codex", "references", "regroup", "ux-research", "assess", "checkup", "where", "extend", "project-cleanup"];

test("doctor names a step skill without a run, feature-build only after a feature, never a some or request one", { timeout: 120000 }, (t) => {
  for (const [title, feature] of [["Add the export feature", true], ["Fix the broken export", false]]) {
    const p = fixture(t);
    p.shipped(title);
    p.call("trickster:ci-failure", { days: 20 }); // the record is 20 days old
    p.call("trickster:reuse-first", { days: 1 });
    const named = p.named();
    assert.deepEqual(UNRUN.filter((name) => !named.includes(name)), [], `${title}: ${named}`);
    assert.equal(named.includes("feature-build"), feature, `${title}: ${named}`);
    assert.deepEqual(named.filter((name) => name === "reuse-first" || NEVER.includes(name)), [], title);
    assert.equal(new Set(named).size, named.length, "a due one is named once");
  }
});

test("doctor names no skill while the record is younger than 14 days, or when nothing shipped", { timeout: 120000 }, (t) => {
  for (const [first, merged] of [[10, 2], [20, null]]) {
    const p = fixture(t);
    p.shipped("Add the export feature", merged);
    p.call("trickster:ci-failure", { days: first });
    assert.ok(p.lines("ci-failure").length, "the record was written");
    assert.deepEqual(p.named().filter((name) => [...UNRUN, "feature-build", "reuse-first"].includes(name)), [], `record ${first} days, merged ${merged}`);
  }
});
