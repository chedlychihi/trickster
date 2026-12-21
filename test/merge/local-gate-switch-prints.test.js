// #749 part 1 (docs/specs/local-gate-switch.md, value 10; Test plan row 17): every command that reads the switch prints its one
// line, `local gate: on` or `local gate: off`, exactly once (ship, merge, check, story status, doctor; `switch` itself is in
// local-gate-switch-command.test.js); merge adds the skipped line only when off took effect. Fake gh, temp folders with spaces.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("../helpers/merge-gate");
const { hosted, GITHUB } = require("../helpers/ci-hosted");
const { read } = require("../helpers/ship");
const { saveCopy } = require("../helpers/project");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const { switchProject, seedState, OFF, cli, ghEnv } = require("../helpers/switch");

const T = { timeout: 240000 };
const SKIPPED = /^local gate: off, skipped for this PR \(config, workflow or risky path\); the required check decides$/gm;
const say = (run) => `${run.stdout}\n${run.stderr}`;
/** how many lines are exactly `local gate: <value>` */
const lines = (text, value = "(?:on|off)") => (text.match(new RegExp(`^local gate: ${value}$`, "gm")) || []).length;

test("ship prints `local gate: off` once", T, (t) => {
  const p = gating(t, { prGate: GITHUB });
  seedState(p.trust, OFF());
  p.commit("A/input.txt", "two");
  const done = p.run("ship", p.args);
  assert.equal(lines(say(done), "off"), 1, say(done));
  assert.equal(done.status, 0, say(done));
});

test("check prints `local gate: off` once", T, (t) => {
  const p = gating(t);
  seedState(p.trust, OFF());
  const done = p.run("check", ["--no-post"]);
  assert.equal(lines(say(done), "off"), 1, say(done));
  assert.equal(done.status, 0, say(done));
});

test("story status prints `local gate: off` once", T, (t) => {
  const p = switchProject(t);
  p.seed(OFF());
  const done = cli(["story", "status", "--no-file"], p.wt, ghEnv(p.dir));
  assert.equal(lines(say(done), "off"), 1, say(done));
  assert.equal(done.status, 0, say(done));
});

test("doctor prints `local gate: on` once with no state file", T, (t) => {
  const p = switchProject(t);
  saveCopy(p.main);
  const done = cli(["doctor"], p.main, ghEnv(p.dir));
  assert.equal(lines(say(done), "on"), 1, say(done));
  assert.equal(done.status, 0, say(done));
});

function mergeWith(t, files, state = OFF()) {
  const p = hosted(t, { files: {} });
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  p.sha = p.open();
  if (state) seedState(p.trust, state);
  return { p, done: p.merge() };
}
const config = (p) => JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), project: { name: "renamed" } });

test("merge prints `local gate: off` once, and the skipped line once when off took effect (a config PR)", T, (t) => {
  const p = hosted(t, { files: {} });
  p.commit("trickster.config.json", config(p));
  p.sha = p.open();
  secured(p);
  seedState(p.trust, OFF());
  const done = p.merge();
  assert.equal(lines(say(done), "off"), 1, say(done));
  assert.equal((say(done).match(SKIPPED) || []).length, 1, say(done));
  assert.equal(done.status, 0, say(done));
});

test("merge prints `local gate: off` once and no skipped line for a PR the switch changes nothing for (guard row 8 text)", T, (t) => {
  const { done } = mergeWith(t, { "A/input.txt": "two" });
  assert.equal(lines(say(done), "off"), 1, say(done));
  assert.doesNotMatch(say(done), /skipped for this PR/);
  assert.equal(done.status, 0, say(done));
});

test("merge shows the last switch-set fact once", T, (t) => {
  const p = hosted(t, { files: {} });
  p.commit("A/input.txt", "two");
  p.sha = p.open();
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), kind: "switch-set", by: "owner", data: { by: "owner", name: "localGate", from: "on", to: "off" } })}\n`);
  const done = p.merge();
  assert.equal((say(done).match(/^last switch change: localGate on -> off at \S+ by owner$/gm) || []).length, 1, say(done));
});

test("merge prints `local gate: on` once and no skipped line with no state file, on a config PR", T, (t) => {
  const p = hosted(t, { files: {} });
  p.commit("trickster.config.json", config(p));
  p.sha = p.open();
  const done = p.merge();
  assert.equal(lines(say(done), "on"), 1, say(done));
  assert.doesNotMatch(say(done), /skipped for this PR/);
});
