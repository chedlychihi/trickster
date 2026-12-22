// `trickster approve <lane>` (#42): the owner approves a lane's command through Claude Code's own permission prompt
// (setup's `ask` rule), never a typed yes in a terminal. The approval keeps its hash (the command plus env.pass) and
// its place (the clone's trust folder). An unapproved lane is refused and the refusal names `trickster approve`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, count, put } = require("../helpers/lanes");
const { ROOT, minimalConfig, project } = require("../helpers/project");
const approval = () => require("../../scripts/lanes/approval");

const cli = (p, args, options = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 20000, ...options,
});

test("an unapproved lane is refused without a question, naming trickster approve <lane>; the approval lets it run", (t) => {
  const p = fixture(t);
  const refused = check(p, ["--all"], { input: "yes\nyes\n" });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Unapproved lanes/);
  for (const name of ["A", "B"]) assert.match(refused.stderr, new RegExp(`approve ${name}\\b`));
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
  assert.match(said.join("\n"), /approve unit\b/);
  record(p.trust, "npm test");
  assert.equal(await approve(p.trust, "npm test", { lane: "unit" }), true);
});

// ---------- what approve says it did (docs/specs/ship-merge.md, Test plan "Approve")

const real = (file) => fs.realpathSync.native(file);
const withConfig = (p, change) => put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, ...change })); // the branch's own config
const lane = (name) => ({ name, command: `"${process.execPath}" "${name}.js"`, files: [`${name}/**`] });

test("approve prints the lane, its command, env.pass and the clone's approvals file; a lane the branch adds is saved in the main clone's trust folder; again: already approved", (t) => {
  const p = fixture(t, { env: { pass: ["B_NAME", "A_NAME"] } });
  const added = lane("C");
  withConfig(p, { lanes: [...p.config.lanes, added] }); // a worktree on a branch that adds the lane
  const saved = cli(p, ["approve", "C"]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /^Approved in this clone: lane C runs /);
  assert.ok(saved.stdout.includes(added.command), "the command"); assert.match(saved.stdout, /with env\.pass (A_NAME, B_NAME|B_NAME, A_NAME)/);
  const file = /; saved in (.+)$/m.exec(saved.stdout)?.[1];
  assert.ok(file, `the file is named: ${saved.stdout}`);
  assert.equal(real(file), real(path.join(p.trust, "approvals.json")), "the clone's trust folder, the same from every worktree");
  assert.equal(approval().isApproved(p.trust, added.command, ["A_NAME", "B_NAME"]), true);
  const again = cli(p, ["approve", "C"]);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already approved;/); assert.ok(again.stdout.includes("approvals.json"), "the file is still named");
});

test("approve resolves local-check (a custom prGate.localCheck only), screenshot and an extension lane", (t) => {
  const p = fixture(t);
  const [custom, shots, extra] = [lane("custom"), lane("shots"), lane("E")];
  assert.equal(cli(p, ["approve", "local-check"]).status, 1, "trickster check itself is no lane to approve");
  withConfig(p, { prGate: { localCheck: custom.command }, ui: { screenshotLane: { command: shots.command, url: "http://127.0.0.1:9/" } }, extensions: [{ kind: "lane", ...extra }] });
  for (const [name, one] of [["local-check", custom], ["screenshot", shots], ["E", extra]]) {
    const done = cli(p, ["approve", name]);
    assert.equal(done.status, 0, `${name}: ${done.stderr}`); assert.ok(done.stdout.includes(one.command), name);
    assert.equal(approval().isApproved(p.trust, one.command), true, name);
  }
});

test("approve: a name with / , or a space asks for one lane per line and saves nothing; the no-lane text names the folder and the lanes", (t) => {
  const p = fixture(t);
  for (const name of ["docs/codex", "A,B", "A B"]) {
    const done = cli(p, ["approve", name]);
    assert.equal(done.status, 1, name); assert.match(done.stderr, /approve one lane per line/, name);
  }
  assert.equal(cli(p, ["approve", "A", "B"]).status, 1, "two names");
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing saved");
  assert.match(cli(p, ["approve", "nope"]).stderr, /trickster approve: no lane nope in .*trickster\.config\.json \(lanes: A, B\)/);
});

test("approve without a config says where and what to run; an approvals.json that cannot be written is an error naming the file", (t) => {
  const bare = project(t, { config: null });
  const none = cli({ wt: bare.main }, ["approve", "A"]);
  assert.equal(none.status, 1); assert.match(none.stderr, /trickster approve: no trickster\.config\.json in .*: run \/trickster:setup first/);
  const p = fixture(t);
  fs.mkdirSync(path.join(p.trust, "approvals.json"), { recursive: true }); // a folder where the file should be
  const failed = cli(p, ["approve", "A"]);
  assert.equal(failed.status, 1, failed.stdout);
  assert.match(failed.stderr, /trickster approve: lane A was not saved in .*approvals\.json \((EISDIR|EPERM)/);
  assert.doesNotMatch(failed.stdout, /Approved in this clone/);
});

// ---------- #656 `approve --all` (docs/specs/ci-route.md value 8): the workflow approves every lane of its fresh clone

test("approve --all saves every lane's approval and prints one Approved line per lane", (t) => {
  const p = fixture(t);
  const done = cli(p, ["approve", "--all"]);
  assert.equal(done.status, 0, done.stderr);
  const lines = done.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 2, done.stdout);
  for (const [at, one] of p.config.lanes.entries()) {
    assert.match(lines[at], new RegExp(`^Approved in this clone: lane ${one.name} runs `));
    assert.ok(lines[at].includes(one.command), "the command it approved is shown");
    assert.equal(approval().isApproved(p.trust, one.command), true, one.name);
  }
  const green = check(p, ["--all"]);
  assert.equal(green.status, 0, green.stdout + green.stderr);
});

test("approve --all with one lane's command refused saves none and exits non-zero", (t) => {
  const p = fixture(t);
  withConfig(p, { lanes: [p.config.lanes[0], { ...lane("C"), command: "npm\ttest" }, p.config.lanes[1]] }); // a tab hides text
  const done = cli(p, ["approve", "--all"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stderr, /trickster approve: refused command/);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "the lanes before the refused one are not saved either");
  assert.doesNotMatch(done.stdout, /Approved in this clone/);
});

test("approve --all with a lane name, and approve with no argument, are usage errors that save nothing", (t) => {
  const p = fixture(t);
  for (const args of [["approve", "--all", "A"], ["approve", "A", "--all"], ["approve"]]) {
    const done = cli(p, args);
    assert.equal(done.status, 1, args.join(" "));
    assert.match(done.stderr, /trickster approve: .*(--all|name one lane)/, args.join(" "));
  }
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing saved");
});

test("approve --all says already approved for lanes approved before, and exits 0", (t) => {
  const p = fixture(t);
  assert.equal(cli(p, ["approve", "A"]).status, 0);
  const done = cli(p, ["approve", "--all"]);
  assert.equal(done.status, 0, done.stderr);
  const lines = done.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 2, done.stdout);
  assert.match(lines.find((one) => /lane A /.test(one)), /already approved;/);
  assert.doesNotMatch(lines.find((one) => /lane B /.test(one)), /already approved/);
  const again = cli(p, ["approve", "--all"]);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.stdout.match(/already approved;/g).length, 2);
});

test("approve --all is held by Away: it exits non-zero naming Away and saves nothing", (t) => {
  const p = fixture(t);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  const done = cli(p, ["approve", "--all"]);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stdout + done.stderr, /Away/);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing approved");
});
