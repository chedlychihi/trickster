// Journey rtk-setup, part 2 (#908, docs/specs/only-rtk.md, Spec value 8 and Build rules d to f; Test plan lines 5 and 9): `trickster setup --remove-rtk`
// takes back only what ~/.trickster/rtk.json names, and `--remove-shim` keeps the PATH entry while rtk is installed. Same fakes as part 1;
// the interface the builder must meet is the comment block of test/helpers/rtk-setup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { WIN, PROG, SKIP, world, program, hookCommands, forward } = require("../helpers/rtk-setup");

const WINDOWS_ONLY = SKIP || (!WIN && "the PATH entry is a registry value on Windows only; elsewhere the PATH line is printed and no profile is edited");
const USERS = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node mine.js" }] }] }, theme: "dark" };
/** `--rtk`; elsewhere than Windows a second run (PATH set) writes the hook */
async function installed(w) {
  let run = await w.install();
  if (!WIN && run.code === 0) { w.onPath(w.bin); run = await w.install(); }
  return run;
}
const edit = (file, change) => { const json = JSON.parse(fs.readFileSync(file, "utf8")); change(json); fs.writeFileSync(file, JSON.stringify(json)); };

test("--remove-rtk takes the program, the hook entry, the unchanged config and the record away; the user's own hook and settings stay", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  fs.writeFileSync(w.settings, JSON.stringify(USERS));
  assert.equal((await installed(w)).code, 0);
  assert.equal(hookCommands(w.settings).length, 2);
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.equal(fs.existsSync(w.program), false);
  assert.equal(fs.existsSync(w.step), false, "the copy of the safety step goes with the rest");
  assert.deepEqual(hookCommands(w.settings), ["node mine.js"]);
  assert.equal(JSON.parse(fs.readFileSync(w.settings, "utf8")).theme, "dark");
  assert.equal(fs.existsSync(w.configFile()), false, "the config rtk got from us is unchanged, so it goes");
  assert.equal(fs.existsSync(w.record), false);
  if (WIN) assert.ok(!w.registry.get().value.includes(w.bin), "the record says rtk added the PATH entry and no shim is left");
});

test("a hook entry the user changed since is named and left; the rest is taken back", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  edit(w.settings, (json) => { json.hooks.PreToolUse[0].hooks[0].command += " --my-flag"; });
  const run = await w.remove();
  assert.match(run.text, /changed/i);
  assert.ok(hookCommands(w.settings).some((command) => command.endsWith("--my-flag")), "the changed entry stays");
});

test("a changed hook entry that still names our program: the program stays too and the line says so; a later remove, the entry gone, takes everything", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  edit(w.settings, (json) => { json.hooks.PreToolUse[0].hooks[0].command += " --my-flag"; });
  const run = await w.remove();
  assert.match(run.text, /changed/i);
  assert.match(run.text, /stays/i, "the line says the program stays");
  assert.equal(fs.existsSync(w.program), true, "every command of the user would fail without it");
  assert.equal(fs.existsSync(w.step), true, "the entry still runs the step: it stays too");
  assert.equal(fs.existsSync(w.record), true, "what stands is still named");
  assert.ok(hookCommands(w.settings).some((command) => command.endsWith("--my-flag")));
  edit(w.settings, (json) => { json.hooks.PreToolUse = []; });
  assert.equal((await w.remove()).code, 0);
  assert.equal(fs.existsSync(w.program), false, "the user's change is gone: the program goes");
  assert.equal(fs.existsSync(w.step), false);
  assert.equal(fs.existsSync(w.record), false);
});

test("the user's own rtk config is never changed by an install or a remove; the missing names are printed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const own = '[tracking]\nenabled = false\n[hooks]\nexclude_commands = ["git diff"]\n';
  fs.mkdirSync(path.dirname(w.configFile()), { recursive: true });
  fs.writeFileSync(w.configFile(), own);
  const run = await installed(w);
  assert.equal(fs.readFileSync(w.configFile(), "utf8"), own);
  for (const name of ["git show", "git log -p", "git format-patch", "gh pr diff", "gh api"]) assert.ok(run.text.includes(name), `the line names ${name}, left in rtk's rewriting`);
  await w.remove();
  assert.equal(fs.readFileSync(w.configFile(), "utf8"), own);
});

test("a config the user changed since the install is named and left by --remove-rtk", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  fs.appendFileSync(w.configFile(), "\n# mine\n");
  const run = await w.remove();
  assert.equal(fs.existsSync(w.configFile()), true);
  assert.ok(forward(run.text).includes(forward(w.configFile())), "named");
});

test("a record that names things already gone: remove says so and goes on", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  fs.rmSync(w.program);
  fs.writeFileSync(w.settings, "{}");
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.match(run.text, /gone|missing|not (found|there)|already/i);
  assert.equal(fs.existsSync(w.record), false);
});

test("--remove-rtk deletes a program only at the path it computes, never at one read from the record", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  const victim = path.join(w.root, "victim.txt");
  fs.writeFileSync(victim, "mine");
  const record = JSON.parse(fs.readFileSync(w.record, "utf8"));
  fs.writeFileSync(w.record, JSON.stringify({ ...record, program: victim }));
  await w.remove();
  assert.equal(fs.readFileSync(victim, "utf8"), "mine");
  assert.equal(fs.existsSync(w.program), false, "its own program, at the computed path, is taken");
});

test("an rtk of the user stays: its hook entry is taken away, the program is not", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const mine = program(path.join(w.root, "winget é", PROG), { version: "1.1.0", hook: "ok" });
  w.onPath(path.dirname(mine));
  assert.equal((await w.install()).code, 0);
  assert.equal(hookCommands(w.settings).length, 1);
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.deepEqual(hookCommands(w.settings), []);
  assert.equal(fs.existsSync(w.step), false, "the copy of the safety step is ours: it goes");
  assert.equal(fs.existsSync(mine), true, "the user's own rtk is never touched");
});

test("--remove-shim keeps the program, the record and (Windows) the PATH entry while rtk is installed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  await installed(w);
  const shim = require("../../scripts/install/shim");
  const options = { home: w.home, platform: process.platform, registry: w.registry || undefined, broadcast: w.registry?.broadcast };
  shim.installShim(options);
  shim.removeShim(options);
  assert.equal(fs.existsSync(w.program), true);
  assert.equal(fs.existsSync(w.record), true);
  if (WIN) assert.ok(w.registry.get().value.includes(w.bin), "the folder stays on the PATH: rtk's hook needs it");
});

test("--remove-rtk keeps the PATH entry while the shim is installed", { timeout: 120000, skip: WINDOWS_ONLY }, async (t) => {
  const w = await world(t).offer();
  const shim = require("../../scripts/install/shim");
  const options = { home: w.home, platform: process.platform, registry: w.registry, broadcast: w.registry.broadcast };
  shim.installShim(options);
  await installed(w);
  assert.equal((await w.remove()).code, 0);
  assert.ok(w.registry.get().value.includes(w.bin), "the shim still uses the folder");
});

test("the record says rtk did not add the PATH entry the shim had; the shim's own removal then takes it away", { timeout: 120000, skip: WINDOWS_ONLY }, async (t) => {
  const w = await world(t).offer();
  const shim = require("../../scripts/install/shim");
  const options = { home: w.home, platform: process.platform, registry: w.registry, broadcast: w.registry.broadcast };
  shim.installShim(options);
  await installed(w);
  assert.equal(JSON.parse(fs.readFileSync(w.record, "utf8")).pathAdded, false, "the folder was on the PATH before rtk");
  await w.remove();
  shim.removeShim(options);
  assert.ok(!w.registry.get().value.includes(w.bin), "the shim's own removal takes its entry once nothing else needs it");
});
