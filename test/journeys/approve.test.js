// `trickster approve <lane>` (#42): the owner approves a lane's command through Claude Code's own permission prompt
// (setup's `ask` rule), never a typed yes in a terminal. The approval keeps its hash (the command plus env.pass) and
// its place (the clone's trust folder). An unapproved lane is refused and the refusal names `trickster approve`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, count, put } = require("../helpers/lanes");
const { ROOT, minimalConfig } = require("../helpers/project");
const approval = () => require("../../scripts/lanes/approval");

const cli = (p, args, options = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 20000, ...options,
});

test("an unapproved lane is refused without a question, naming trickster approve <lane>; the approval lets it run", (t) => {
  const p = fixture(t);
  const refused = check(p, ["--all"], { input: "yes\nyes\n" });
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /A: red unapproved/);
  assert.match(refused.stdout + refused.stderr, /trickster approve A/);
  assert.doesNotMatch(refused.stdout + refused.stderr, /Type yes|interactive terminal/);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "a typed yes approves nothing");
  for (const name of ["A", "B"]) {
    const done = cli(p, ["approve", name]);
    assert.equal(done.status, 0, done.stderr);
    assert.ok(done.stdout.includes(p.config.lanes.find((lane) => lane.name === name).command), "the command it approved is shown");
  }
  assert.equal(approval().isApproved(p.trust, p.config.lanes[0].command), true);
  const green = check(p, ["--all"]);
  assert.equal(green.status, 0, green.stdout + green.stderr);
  assert.equal(count(p, "A"), 1);
});

test("approve: an unknown lane is refused; a changed command needs a new approval; env.pass is part of it", (t) => {
  const p = fixture(t);
  const unknown = cli(p, ["approve", "nope"]);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /no lane nope/);
  assert.equal(cli(p, ["approve"]).status, 1);
  assert.equal(cli(p, ["approve", "A"]).status, 0);
  const { isApproved } = approval();
  const config = { ...p.config, env: { pass: ["B_NAME", "A_NAME"] } };
  put(p.wt, "trickster.config.json", minimalConfig(config));
  assert.equal(isApproved(p.trust, p.config.lanes[0].command, ["A_NAME", "B_NAME"]), false, "a new env.pass name asks again");
  assert.equal(cli(p, ["approve", "A"]).status, 0);
  assert.equal(isApproved(p.trust, p.config.lanes[0].command, ["A_NAME", "B_NAME"]), true, "the order of env.pass does not matter");
});

test("record refuses a command with control characters; approve() never asks, it only reads", async (t) => {
  const p = fixture(t);
  const { record, approve, isApproved } = approval();
  for (const bad of ["npm test\x1b[2K\rrm -rf x", "npm test\r", "npm\ttest", "npm test‮"]) {
    assert.throws(() => record(p.trust, bad), /control character/, JSON.stringify(bad));
    assert.equal(isApproved(p.trust, bad), false);
  }
  const said = [];
  let asked = 0;
  assert.equal(await approve(p.trust, "npm test", { lane: "unit", isTTY: true, ask: async () => { asked += 1; return "yes"; }, err: (line) => said.push(line) }), false);
  assert.equal(asked, 0);
  assert.match(said.join("\n"), /trickster approve unit/);
  record(p.trust, "npm test");
  assert.equal(await approve(p.trust, "npm test", { lane: "unit" }), true);
});
