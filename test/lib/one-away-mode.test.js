// One way to work unattended (#1491, docs/specs/one-away.md, part A): <git dir>/trickster/away.json = { at, until, cap? }
// is the only state; it ends by no time limit; the old git config keys, the switches nightRun and riskyMerge and
// `work --away|<profile>` are gone. Every hook and CLI runs as a child that ends before the test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, dashboardStartOff } = require("../helpers/project");
const { seedAway } = require("../helpers/switch");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require("../../scripts/lib/" + name);
const T = { timeout: 120000 };
const H = 3600e3;
const owned = (t) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
const env = (p) => ({ ...process.env, CLAUDECODE: "", TRICKSTER_AGENT: "", CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") });
const cli = (p, args, cwd = p.main) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 });
const said = (run) => `${run.stdout}${run.stderr}`;
const config = (p) => lib("config").loadConfig(p.main);
const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const work = (p) => { const run = cli(p, ["work"]); assert.equal(run.status, 0, said(run)); return run.stdout; };

test("is away with away.json's start, end and cap, and `work` names the end", T, (t) => {
  const p = owned(t);
  const since = Date.now() - H, until = Date.now() + H;
  seedAway(p.main, { since, until, cap: 90 });
  assert.equal(lib("workflow-mode").currentMode(p.main, config(p)), "Away");
  const state = lib("workflow-mode").away(p.main, Date.now());
  assert.deepEqual([new Date(state.since).getTime(), new Date(state.until).getTime(), state.over, state.cap], [since, until, false, 90]);
  assert.ok(work(p).includes(`away: on, until ${clock(until)}`), work(p));
});

test("stays away two days past the end, says the time was up, and a session start says Away is on", T, (t) => {
  const p = owned(t);
  saveCopy(p.main);
  dashboardStartOff(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const until = Date.now() - 48 * H;
  const file = seedAway(p.main, { since: until - 2 * H, until });
  assert.equal(lib("workflow-mode").currentMode(p.main, config(p)), "Away");
  assert.equal(lib("workflow-mode").away(p.main, Date.now()).over, true);
  assert.ok(work(p).includes(`away: on, time was up at ${clock(until)}`), work(p));
  const welcome = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 });
  assert.match(welcome.stdout, /Away is on/);
  assert.ok(fs.existsSync(file), "no time limit ends Away by itself");
});

test("reads the old git config keys as not away", T, (t) => {
  const p = owned(t);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + H).toISOString());
  assert.equal(lib("workflow-mode").currentMode(p.main, config(p)), "Normal");
  assert.match(work(p), /^away: off$/m);
});

test("reads an unreadable away.json as not away and prints why", T, (t) => {
  const p = owned(t);
  const file = seedAway(p.main);
  for (const text of ["{ not json", "[]"]) {
    fs.writeFileSync(file, text);
    assert.equal(lib("workflow-mode").currentMode(p.main, config(p)), "Normal", text);
    const out = work(p);
    assert.match(out, /away: off/, text);
    assert.match(out, /away\.json/, text);
  }
});

test("an unreadable away.json is named in the welcome and in the merge and approve answers", T, (t) => {
  const { fixture } = require("../helpers/lanes");
  const p = fixture(t, { project: { name: "x", owner: "t" } });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  fs.writeFileSync(seedAway(p.main), "{ not json");
  const why = /\(away\.json unreadable: [^)]+/;
  const welcome = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 });
  assert.match(welcome.stdout, why, "welcome");
  assert.match(said(cli(p, ["merge", "1"])), why, "merge");
  assert.match(said(cli(p, ["approve", "A"], p.wt)), why, "approve");
});

test("refuses lane approval and a dashboard restart while away, past the end too, and names \"back\"", T, (t) => {
  const { fixture } = require("../helpers/lanes");
  const p = fixture(t, { project: { name: "x", owner: "t" } });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  for (const until of [Date.now() + H, Date.now() - 48 * H]) {
    seedAway(p.main, { since: until - 2 * H, until });
    const approve = cli(p, ["approve", "A"], p.wt);
    assert.equal(approve.status, 1, said(approve));
    assert.ok(said(approve).includes('Away is on: only you approve. Say "back".'), said(approve));
    const restart = cli(p, ["dashboard", "--restart", "--port", "0"]);
    assert.equal(restart.status, 1, said(restart));
    assert.ok(said(restart).includes('Away is on: only you restart. Say "back".'), said(restart));
  }
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing approved");
});

test("refuses `work --away`, `work night` and `work light`, and away stays off", T, (t) => {
  const p = owned(t);
  for (const args of [["--away", "2"], ["--away", "off"], ["night"], ["light"]]) {
    const run = cli(p, ["work", ...args]);
    assert.equal(run.status, 1, `work ${args.join(" ")}: ${said(run)}`);
  }
  assert.match(work(p), /^away: off$/m);
  assert.equal(fs.existsSync(path.join(p.main, ".git", "trickster", "away.json")), false);
});

test("has no nightRun and no riskyMerge switch", T, (t) => {
  const p = owned(t);
  const names = lib("switches").SWITCHES.map((row) => row.name);
  assert.deepEqual(names.filter((name) => ["nightRun", "riskyMerge"].includes(name)), []);
  for (const [name, value] of [["nightRun", "12:00"], ["riskyMerge", "on"]]) assert.equal(cli(p, ["switch", name, value]).status, 1, name);
});
