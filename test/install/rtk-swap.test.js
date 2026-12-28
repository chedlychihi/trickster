// Journey rtk-swap (#908, docs/features/install-and-update.md and docs/features/install-and-update.md rule k): rtk's own hook (`rtk hook claude`, by any path) is
// replaced by the safety step, `--remove-rtk` puts it back, and `trickster update` refreshes the step's copy. Same fakes as rtk-setup.test.js (the comment
// block of test/helpers/rtk-setup.js); nothing real: a plain-file rtk, temp homes, a fake registry, no program of ours started.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { WIN, PROG, SKIP, world, program, hookCommands, forward } = require("../helpers/rtk-setup");

const ROOT = path.join(__dirname, "..", "..");
const OWN = "rtk hook claude";
const entry = (command = OWN, more = {}, ...others) => ({ matcher: "Bash", hooks: [{ type: "command", command, ...more }, ...others.map((one) => ({ type: "command", command: one }))] });
const put = (file, settings) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(settings)); };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
/** The user's own rtk on the PATH (a winget install) */
function usersRtk(w) {
  const file = program(path.join(w.root, "winget é", PROG), { version: "1.1.0", hook: "ok" });
  w.onPath(path.dirname(file));
  return file;
}
/** `--rtk`; elsewhere than Windows a second run (PATH set) writes the hook */
async function installed(w) {
  let run = await w.install();
  if (!WIN && run.code === 0 && !hookCommands(w.settings).some((command) => command.includes("rtk-step"))) { w.onPath(w.bin); run = await w.install(); }
  return run;
}

test("the swap: only the command inside the entry changes, our timeout, a second hook in the entry stays, the record names the old command and timeout", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { theme: "dark", hooks: { PreToolUse: [entry(OWN, { timeout: 7 }, "node mine.js")] } });
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  assert.match(run.text, /Replaced rtk's own hook/);
  const after = read(w.settings);
  assert.equal(after.theme, "dark");
  assert.equal(after.hooks.PreToolUse.length, 1, "no second entry");
  const [one, two] = after.hooks.PreToolUse[0].hooks;
  assert.equal(after.hooks.PreToolUse[0].matcher, "Bash");
  assert.ok(one.command.includes(forward(w.step)), one.command);
  assert.ok(Number(one.timeout) > 0 && one.timeout !== 7, "the entry takes our timeout");
  assert.equal(two.command, "node mine.js", "the other hook of the entry stays");
  assert.deepEqual(read(w.record).hooks[0].replaced, { command: OWN, timeout: 7 });
});

for (const command of ["rtk.exe hook claude", "/usr/local/bin/rtk hook claude", "'C:/Program Files/rtk/rtk.exe' hook claude", '"/opt/my tools/rtk" hook claude']) {
  test(`rtk's own hook written \`${command}\` is replaced`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    usersRtk(w);
    put(w.settings, { hooks: { PreToolUse: [entry(command)] } });
    const run = await w.install();
    assert.equal(run.code, 0, run.text);
    assert.deepEqual(hookCommands(w.settings).map((one) => one.includes(forward(w.step))), [true]);
    assert.equal(read(w.record).hooks[0].replaced.command, command);
  });
}

for (const [what, settings] of [
  ["another matcher", { hooks: { PreToolUse: [{ matcher: "Read", hooks: [{ type: "command", command: OWN }] }] } }],
  ["more words after `hook claude`", { hooks: { PreToolUse: [entry(`${OWN} --verbose`)] } }],
  ["another rtk hook (`rtk hook gemini`)", { hooks: { PreToolUse: [entry("rtk hook gemini")] } }],
  ["a command that only names rtk", { hooks: { PreToolUse: [entry("echo rtk hook claude")] } }],
]) {
  test(`${what}: named, nothing written`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    usersRtk(w);
    put(w.settings, settings);
    const before = w.snapshot();
    const run = await w.install();
    assert.match(run.text, /rtk/);
    assert.deepEqual(w.snapshot(), before);
  });
}

test("the swap with rtk installed by trickster: the same line, the program is ours", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  put(w.settings, { hooks: { PreToolUse: [entry(OWN, { timeout: 5 })] } });
  const run = await installed(w);
  assert.equal(run.code, 0, run.text);
  assert.ok(hookCommands(w.settings).every((command) => command.includes(forward(w.step)) && command.includes(forward(w.program))), hookCommands(w.settings).join("|"));
  assert.equal(hookCommands(w.settings).length, 1);
  assert.deepEqual(read(w.record).hooks[0].replaced, { command: OWN, timeout: 5 });
});

test("a crash between the record and the settings (the settings write fails): the old hook still works, a second run finishes the swap", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry(OWN, { timeout: 7 })] } });
  const bytes = fs.readFileSync(w.settings), rename = fs.renameSync;
  fs.renameSync = (from, to) => { if (String(to) === w.settings) throw Object.assign(new Error("disk full"), { code: "EIO" }); return rename(from, to); };
  let first;
  try { first = await w.install(); } finally { fs.renameSync = rename; }
  assert.equal(first.code, 1, first.text);
  assert.deepEqual(fs.readFileSync(w.settings), bytes, "the old hook is still there and works");
  assert.deepEqual(read(w.record).hooks[0].replaced, { command: OWN, timeout: 7 }, "the old command is recorded before the settings are written");
  const second = await w.install();
  assert.equal(second.code, 0, second.text);
  assert.deepEqual(hookCommands(w.settings).map((one) => one.includes(forward(w.step))), [true]);
  assert.deepEqual(read(w.record).hooks[0].replaced, { command: OWN, timeout: 7 }, "the first old command is kept");
});

test("`rtk init` adds its entry again: the next --rtk removes it, the record keeps the first old command", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry(OWN, { timeout: 7 })] } });
  await w.install();
  const settings = read(w.settings);
  settings.hooks.PreToolUse.push(entry(OWN, {}, "node other.js"));
  put(w.settings, settings);
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  const commands = hookCommands(w.settings);
  assert.equal(commands.filter((one) => one.includes(forward(w.step))).length, 1);
  assert.ok(!commands.includes(OWN), "rtk's own entry is gone again");
  assert.ok(commands.includes("node other.js"), "another hook in that entry stays");
  assert.deepEqual(read(w.record).hooks[0].replaced, { command: OWN, timeout: 7 });
  const quiet = w.snapshot();
  await w.install();
  assert.deepEqual(w.snapshot(), quiet, "a third run changes nothing");
});

for (const [what, original] of [["with its timeout", { timeout: 7 }], ["without a timeout", {}]]) {
  test(`--remove-rtk puts the old command back exactly, ${what}`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    usersRtk(w);
    const settings = { theme: "dark", hooks: { PreToolUse: [entry(OWN, original, "node mine.js")] } };
    put(w.settings, settings);
    await w.install();
    assert.ok(hookCommands(w.settings)[0].includes(forward(w.step)), "swapped first");
    const run = await w.remove();
    assert.equal(run.code, 0, run.text);
    assert.deepEqual(read(w.settings), settings, "the settings are as before the install");
    assert.equal(fs.existsSync(w.step), false);
    assert.equal(fs.existsSync(w.record), false);
  });
}

test("--remove-rtk with rtk gone from the PATH: the entry is taken out, the old hook is not put back, one line says so", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const mine = usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry(OWN, { timeout: 7 }, "node mine.js")] } });
  await w.install();
  fs.rmSync(mine);
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.deepEqual(hookCommands(w.settings), ["node mine.js"], "a hook that would fail every command is not written back");
  assert.match(run.text, /not put back|did not put/i);
});

test("an old record without the old command: --rtk and --remove-rtk still work", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  await w.install();
  const record = read(w.record);
  for (const hook of record.hooks) delete hook.replaced;
  fs.writeFileSync(w.record, JSON.stringify(record));
  const before = w.snapshot();
  assert.equal((await w.install()).code, 0);
  assert.deepEqual(w.snapshot(), before, "a second run changes nothing");
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.deepEqual(hookCommands(w.settings), []);
  assert.equal(fs.existsSync(w.record), false);
});

test("an rtk hook in the settings of another Claude folder (~/.claude) is named and does not stop the run", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  const other = path.join(w.home, ".claude", "settings.json");
  put(other, { hooks: { PreToolUse: [entry(OWN)] } });
  const bytes = fs.readFileSync(other);
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  assert.ok(forward(run.text).includes(forward(other)), "the other file is named");
  assert.deepEqual(fs.readFileSync(other), bytes, "and left as it is");
  assert.equal(hookCommands(w.settings).length, 1, "the entry is written in the folder in use");
});

// ---------- trickster update refreshes the step's copy (#275 does the same for the shim's runner)

const SOURCE = path.join(ROOT, "scripts", "install", "rtk-step.js");
const hook = () => require(path.join(ROOT, "scripts", "install", "rtk-hook.js"));
const recorded = (w, step = w.step) => put(w.record, { version: "1.2.1", edition: "rtk-oss", program: null, step, pathAdded: false, hooks: [], config: null });
const stale = (w) => { fs.mkdirSync(w.bin, { recursive: true }); fs.writeFileSync(w.step, "// an older step\n"); };

test("refreshStep: the record names the copy and it differs: the package's step is copied; the same bytes: nothing", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  stale(w); recorded(w);
  hook().refreshStep({ home: w.home });
  assert.deepEqual(fs.readFileSync(w.step), fs.readFileSync(SOURCE));
  const before = w.snapshot();
  hook().refreshStep({ home: w.home });
  assert.deepEqual(w.snapshot(), before);
});

test("refreshStep creates nothing: no record, a record without a step, a record naming another path, a copy that is gone", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  stale(w);
  hook().refreshStep({ home: w.home });
  assert.equal(fs.readFileSync(w.step, "utf8"), "// an older step\n", "no record: untouched");
  recorded(w, null);
  hook().refreshStep({ home: w.home });
  assert.equal(fs.readFileSync(w.step, "utf8"), "// an older step\n", "a record without a step: untouched");
  recorded(w, path.join(w.root, "elsewhere", "rtk-step.js"));
  hook().refreshStep({ home: w.home });
  assert.equal(fs.readFileSync(w.step, "utf8"), "// an older step\n", "a record naming another path: untouched");
  fs.rmSync(w.step); recorded(w);
  hook().refreshStep({ home: w.home });
  assert.equal(fs.existsSync(w.step), false, "never creates one");
});

const update = (t, w, more = {}) => {
  const { project, minimalConfig, DEV_CHANNEL } = require("../helpers/project");
  const { sourceRepo } = require("../helpers/source");
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", sourceRepo(t).dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, USERPROFILE: w.home, HOME: w.home, ...more } });
};
test("trickster update refreshes a stale step copy", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  stale(w); recorded(w);
  const done = update(t, w);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(fs.readFileSync(w.step), fs.readFileSync(SOURCE), "update re-copied the step");
});

test("trickster update survives a failed refresh: one notice line, the update goes on", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  stale(w);
  fs.writeFileSync(w.record, "{ not json");
  const done = update(t, w);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /notice: .*rtk/i);
  assert.equal(fs.readFileSync(w.step, "utf8"), "// an older step\n");
});
