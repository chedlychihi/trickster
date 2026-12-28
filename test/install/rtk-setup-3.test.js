// Journey rtk-setup, part 3 (#908, docs/features/install-and-update.md, Build rules d, e, g, i; Test plan lines 6, 8 and 9): an agent is refused in the command itself
// and by the guard, a second project or a clone with another table replaces nothing, two runs at once write one entry, two Claude folders get one
// entry each. Same fakes as part 1; the interface the builder must meet is the comment block of test/helpers/rtk-setup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { WIN, SKIP, world, hookCommands, forward } = require("../helpers/rtk-setup");

const ROOT = path.join(__dirname, "..", "..");
/** `--rtk`; elsewhere than Windows a second run (PATH set) writes the hook */
async function installed(w) {
  let run = await w.install();
  if (!WIN && run.code === 0) { w.onPath(w.bin); run = await w.install(); }
  return run;
}

for (const flag of ["--rtk", "--remove-rtk"]) {
  test(`${flag} refuses an agent in the command itself: one line, nothing written, nothing downloaded`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    const before = w.snapshot();
    const run = await w.main([flag], { env: { ...w.env, TRICKSTER_AGENT: "builder" } });
    assert.equal(run.code, 1, run.text);
    assert.equal(run.lines.length, 1);
    assert.match(run.lines[0], /agent/i);
    assert.match(run.lines[0], /owner/i);
    assert.deepEqual(w.snapshot(), before);
    assert.equal(w.server.hits.length, 0);
  });

  test(`the real command: trickster setup ${flag} from an agent is refused, with the network blocked`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t);
    const before = w.snapshot();
    const env = { ...w.env, TRICKSTER_AGENT: "builder", NODE_OPTIONS: `--require "${path.join(ROOT, "test", "helpers", "rtk-setup.js").replace(/\\/g, "/")}"` };
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "setup", flag], { cwd: w.project, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(ran.status, 1, `${ran.stdout}${ran.stderr}`);
    assert.match(`${ran.stdout}${ran.stderr}`, /agent/i);
    assert.deepEqual(w.snapshot(), before);
  });
}

test("the guard refuses `trickster setup --rtk` and `--remove-rtk` from an agent, also behind rtk, and lets the main conversation ask", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t);
  fs.writeFileSync(path.join(w.project, "trickster.config.json"), JSON.stringify({ version: 1 }));
  const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
  const judge = (tool, command, extra = {}) => runGates({ hook_event_name: "PreToolUse", tool_name: tool, cwd: w.project, tool_input: { command }, ...extra }, GATES, { err() {}, out() {} });
  for (const tool of ["Bash", "PowerShell"]) for (const command of ["trickster setup --rtk", "trickster setup --remove-rtk", "rtk trickster setup --rtk", "rtk proxy trickster setup --remove-rtk"]) {
    assert.equal(judge(tool, command, { agent_id: "builder" }), 2, `${tool}: ${command}`);
    assert.equal(judge(tool, command.replace(/^rtk (proxy )?/, "")), 0, `${tool}: the main conversation may ask the owner for it`);
  }
});

test("a second project, and a clone with another table version, replace nothing and say \"installed by trickster\"", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  assert.equal((await installed(w)).code, 0);
  const program = fs.readFileSync(w.program), record = fs.readFileSync(w.record, "utf8");
  const second = path.join(w.root, "second project é");
  fs.mkdirSync(second);
  await w.offer({}, { tableVersion: "1.3.0" }); // another table: its own file name and checksum, its own server
  const other = { table: w.table, server: w.server };
  const before = w.snapshot();
  const run = await w.install({ cwd: second, table: other.table, address: other.server.address });
  assert.equal(run.code, 0, run.text);
  assert.match(run.text, /installed by trickster/i);
  assert.match(run.text, /1\.2\.1/);
  assert.deepEqual(fs.readFileSync(w.program), program, "the program is not replaced");
  assert.equal(fs.readFileSync(w.record, "utf8"), record, "nothing is re-recorded");
  assert.deepEqual(w.snapshot(), before);
  assert.equal(other.server.hits.length, 0, "nothing is downloaded");
});

test("two runs at once write one hook entry, one PATH entry and a whole record", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const registryFile = path.join(w.root, "registry.json");
  if (!WIN) w.onPath(w.bin);
  const given = path.join(w.root, "options.json");
  fs.writeFileSync(given, JSON.stringify({ home: w.home, env: w.env, cwd: w.project, table: w.table, address: w.server.address, registryFile, tar: w.tar, timeoutMs: 120000 }));
  const children = [1, 2].map(() => {
    const child = spawn(process.execPath, [path.join(ROOT, "test", "helpers", "rtk-setup.js"), "--run-install", given], { cwd: w.root, env: w.env, windowsHide: true });
    t.after(() => { try { child.kill(); } catch { /* gone */ } });
    let text = "";
    child.stdout.on("data", (chunk) => { text += chunk; }); child.stderr.on("data", (chunk) => { text += chunk; });
    return new Promise((done) => child.on("close", (code) => done({ code, text })));
  });
  for (const { code, text } of await Promise.all(children)) assert.equal(code, 0, text);
  assert.equal(hookCommands(w.settings).length, 1, "one entry");
  assert.equal(JSON.parse(fs.readFileSync(w.record, "utf8")).hooks.length, 1);
  if (WIN) assert.equal(JSON.parse(fs.readFileSync(registryFile, "utf8")).writes.length, 1, "one PATH write");
});

test("a second --rtk under another CLAUDE_CONFIG_DIR adds the missing entry; --remove-rtk clears both", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  assert.equal((await installed(w)).code, 0);
  const second = path.join(w.root, "claude two é");
  fs.mkdirSync(second);
  w.env = { ...w.env, CLAUDE_CONFIG_DIR: second };
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  assert.equal(hookCommands(w.settings).length, 1);
  assert.equal(hookCommands(path.join(second, "settings.json")).length, 1, "the entry in the second folder");
  assert.equal(JSON.parse(fs.readFileSync(w.record, "utf8")).hooks.length, 2);
  assert.equal(w.server.hits.length, 1, "no second download");
  assert.equal((await w.remove()).code, 0);
  assert.deepEqual([hookCommands(w.settings), hookCommands(path.join(second, "settings.json"))], [[], []], "both cleared");
});

test("--remove-rtk names a Claude settings file it cannot read, leaves it byte for byte and clears the other", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  const second = path.join(w.root, "claude two é");
  fs.mkdirSync(second);
  w.env = { ...w.env, CLAUDE_CONFIG_DIR: second };
  await w.install();
  const broken = path.join(second, "settings.json");
  fs.writeFileSync(broken, "{ broken");
  const run = await w.remove();
  assert.ok(forward(run.text).includes(forward(broken)), run.text);
  assert.equal(fs.readFileSync(broken, "utf8"), "{ broken");
  assert.deepEqual(hookCommands(w.settings), [], "the readable one is cleared");
});
