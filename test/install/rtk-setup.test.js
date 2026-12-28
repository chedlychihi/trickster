// Journey rtk-setup, part 1 (#908, docs/features/install-and-update.md, Test plan lines 1 to 4, 7 and 10): `trickster setup --rtk` installs the fixed rtk.
// The install function runs in this process with the table as an argument (as installShim({ home, registry }) does); a local server, a fake
// program, a fake registry, every home variable in temp. The interface the builder must meet: the comment block of test/helpers/rtk-setup.js.
// Parts 2 and 3: rtk-setup-2.test.js (remove, PATH and shim), rtk-setup-3.test.js (agent, second project, two at once, two Claude folders).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const H = require("../helpers/rtk-setup");
const { WIN, HOST, PROG, SKIP, sh, world, program, fakeRegistry, hookCommands, forward, sha256 } = H;

const NAME = `rtk-fake-1.2.1${WIN ? ".zip" : ".tar.gz"}`;
const SIX = ["git diff", "git show", "git log -p", "git format-patch", "gh pr diff", "gh api"];
const real = (file) => fs.realpathSync.native(file).toLowerCase();
/** `--rtk`; elsewhere than Windows the PATH line is for the profile, so a second run (PATH set) writes the hook */
async function installed(w) {
  let run = await w.install();
  if (!WIN && run.code === 0) { w.onPath(w.bin); run = await w.install(); }
  return run;
}

test("a yes installs the program, the PATH entry, the hook, rtk's config and the record; a second run changes nothing", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  let run = await w.install();
  assert.equal(run.code, 0, run.text);
  assert.equal(sha256(fs.readFileSync(w.program)), sha256(fs.readFileSync(path.join(w.root, "release 1.2.1", PROG))), "the program of the archive");
  assert.equal(fs.existsSync(path.join(w.bin, "evil.txt")), false, "only the program is unpacked");
  if (WIN) { assert.equal(w.registry.writes.length, 1); assert.ok(w.registry.get().value.endsWith(w.bin), "the folder is on the user PATH"); }
  else {
    assert.match(run.text, /export PATH=/, "the PATH line for the shell profile");
    assert.deepEqual(hookCommands(w.settings), [], "no PATH yet, so no hook");
    w.onPath(w.bin); run = await w.install(); assert.equal(run.code, 0, run.text);
  }
  const entry = JSON.parse(fs.readFileSync(w.settings, "utf8")).hooks.PreToolUse[0];
  assert.equal(entry.matcher, "Bash");
  assert.equal(entry.hooks.length, 1);
  assert.equal(entry.hooks[0].type, "command");
  assert.ok(Number(entry.hooks[0].timeout) > 0, "the entry has a time limit");
  assert.ok(entry.hooks[0].command.includes(forward(w.step)) && entry.hooks[0].command.includes(forward(w.program)), `the entry runs the safety step with the program: ${entry.hooks[0].command}`);
  assert.deepEqual(fs.readFileSync(w.step), fs.readFileSync(path.join(__dirname, "..", "..", "scripts", "install", "rtk-step.js")), "the step is a copy, byte for byte");
  const config = w.configFile();
  assert.ok(!path.relative(w.root, config).startsWith(".."), `rtk's config ${config} lies in the test's temp folders`);
  for (const name of SIX) assert.ok(fs.readFileSync(config, "utf8").includes(`"${name}"`), `${name} is left out of rtk's rewriting`);
  const record = JSON.parse(fs.readFileSync(w.record, "utf8"));
  assert.equal(record.version, "1.2.1");
  assert.equal(real(record.program), real(w.program));
  assert.deepEqual(record.hooks.map((hook) => real(hook.file)), [real(w.settings)]);
  assert.equal(path.resolve(record.config.file), path.resolve(config));
  assert.equal(real(record.step), real(w.step), "the record names the copy of the step");
  if (WIN) assert.equal(record.pathAdded, true);
  assert.match(run.lines.at(-1), /restart Claude Code/i);
  const row = require("../../scripts/install/suggested").toolStates(w.project, { env: w.env, home: w.home }).find((one) => one.name === "rtk");
  assert.deepEqual([row.installed, row.version], [true, "1.2.1"], "`trickster tools` shows it with its version");
  assert.deepEqual(fs.readdirSync(path.join(w.home, ".trickster")).filter((name) => /lock/.test(name)), [], "no lock left behind");
  const before = w.snapshot(), writes = WIN ? w.registry.writes.length : 0;
  const again = await w.install();
  assert.equal(again.code, 0, again.text);
  assert.deepEqual(w.snapshot(), before, "a second run changes nothing");
  assert.equal(w.server.hits.length, 1, "one download in all");
  if (WIN) assert.equal(w.registry.writes.length, writes);
});

test("the hook command is quoted for sh: a $ and an apostrophe in the home path", { timeout: 120000, skip: SKIP || (!sh && "no sh on this machine to run a hook command") }, async (t) => {
  const w = await world(t, { name: "it's $HOME é ü" }).offer();
  const run = await installed(w);
  assert.equal(run.code, 0, run.text);
  const [command] = hookCommands(w.settings);
  const env = { ...w.env, FAKE_STEP_PRELOAD: "1", NODE_OPTIONS: `--require "${forward(require.resolve("../helpers/rtk-setup"))}"` }; // the step's start of rtk is the fake (see the helper)
  const input = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" }, permission_mode: "bypassPermissions", cwd: w.project });
  const ran = spawnSync(sh, ["-c", command], { cwd: w.project, env, input, encoding: "utf8", windowsHide: true, timeout: 30000 });
  assert.equal(ran.status, 0, `${command}: ${ran.stderr}`);
  const call = w.calls("rtk").at(-1);
  assert.deepEqual(call.args, ["hook", "claude"]);
  assert.equal(real(call.exe), real(w.program), "the program of the home folder, not a cut-off path");
  assert.equal(JSON.parse(ran.stdout).hookSpecificOutput.updatedInput.command, "rtk ls", "the step ran from the quoted path and passed the answer");
});

const FAILURES = [
  ["a wrong checksum", async (w) => { w.table.systems[HOST].sha256 = "0".repeat(64); }, /checksum/i, (w) => assert.deepEqual(w.calls("tar"), [], "nothing is unpacked before the checksum matches")],
  ["a download that breaks halfway", async (w, t) => { await w.offer({ [NAME]: { cut: w.archive } }); }, /download/i, (w) => assert.deepEqual(w.calls("tar"), [])],
  ["a download above 20 MB", async (w) => { await w.offer({ [NAME]: { big: 21 * 1024 * 1024 } }); }, /20 ?MB|too (big|large)|large/i, (w) => assert.deepEqual(w.calls("tar"), [])],
  ["no tar", async (w) => { w.tar = path.join(w.root, "no", "tar"); }, /tar/i, () => {}],
  ["the time limit", async (w) => { await w.offer({ [NAME]: { hang: true } }); }, /time|limit/i, (w) => assert.deepEqual(w.calls("tar"), []), { timeoutMs: 700 }],
  ["an unreadable settings file", async (w) => { fs.writeFileSync(w.settings, "{ not json"); }, /settings\.json/, () => {}],
  ["a program that is not the table's version", async (w) => { w.env.FAKE_RTK_VERSION = "9.9.9"; }, /version/i, (w) => {
    const [call] = w.calls("tar");
    assert.ok(call && !fs.existsSync(call.cwd) && !call.cwd.startsWith(w.project), `tar ran in a new temp folder (${call?.cwd}) that is removed after a failure`);
  }],
];
for (const [name, arrange, says, extra, more] of FAILURES) {
  test(`${name}: nothing written, one line, exit code 1`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    await arrange(w, t);
    const before = w.snapshot();
    const run = await w.install(more);
    assert.equal(run.code, 1, run.text);
    assert.equal(run.lines.length, 1, `one line: ${run.text}`);
    assert.match(run.lines[0], says);
    if (/settings/.test(name)) assert.ok(forward(run.lines[0]).includes(forward(w.settings)), "the line names the file");
    assert.deepEqual(w.snapshot(), before, "the PC stays as it was, the settings byte for byte");
    if (WIN) assert.equal(w.registry.writes.length, 0, "no PATH write");
    extra(w);
  });
}

test("rtk not running by its bare name: program kept, no hook, the line says PATH; a second run writes the hook without downloading again", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  if (WIN) w.registry = fakeRegistry({ ignoreSet: true });
  const first = await w.install();
  assert.deepEqual(hookCommands(w.settings), [], first.text);
  assert.match(first.text, /PATH/);
  if (WIN) w.registry = fakeRegistry({ user: { value: `C:\\Tools;${w.bin}`, type: "REG_EXPAND_SZ" } }); else w.onPath(w.bin);
  const second = await w.install();
  assert.equal(second.code, 0, second.text);
  assert.equal(hookCommands(w.settings).length, 1);
  assert.equal(w.server.hits.length, 1, "the second run finishes what is missing");
});

/** The user's own rtk (a winget install) on the PATH, answering as `side` says */
function usersRtk(w, side) {
  const file = program(path.join(w.root, "winget é", PROG), side);
  w.onPath(path.dirname(file));
  return file;
}

test("an rtk already on the PATH is not replaced: its version named as untested, only the hook is written, pointing at it", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const mine = usersRtk(w, { version: "1.1.0", hook: "ok" });
  const bytes = fs.readFileSync(mine);
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  assert.deepEqual(fs.readFileSync(mine), bytes);
  assert.equal(fs.existsSync(w.program), false, "no program of ours beside it");
  assert.equal(w.server.hits.length, 0, "nothing downloaded");
  assert.match(run.text, /1\.1\.0/);
  assert.match(run.text, /not the tested/i);
  const [command] = hookCommands(w.settings);
  assert.ok(command && command.includes(forward(mine)) && command.includes(forward(w.step)), `the step runs the user's rtk: ${command}`);
  assert.equal(fs.existsSync(w.step), true, "the step is copied even when the program is the user's");
  assert.equal(JSON.parse(fs.readFileSync(w.record, "utf8")).program ?? null, null, "the record names no program of ours");
});

const HOOKS = [
  ["the user's Claude settings, `rtk hook claude` under another matcher (a Bash one is replaced, rtk-swap.test.js)", (w) => [w.settings, { hooks: { PreToolUse: [{ matcher: "Read", hooks: [{ type: "command", command: "rtk hook claude" }] }] } }]],
  ["the user's Claude settings, an rtk-rewrite script", (w) => [w.settings, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "~/.claude/hooks/rtk-rewrite.sh" }] }] } }]],
  ["the project's settings.json", (w) => [path.join(w.project, ".claude", "settings.json"), { hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "/usr/bin/rtk hook claude" }] }] } }]],
  ["the project's settings.local.json", (w) => [path.join(w.project, ".claude", "settings.local.json"), { hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "rtk hook claude" }] }] } }]],
];
for (const [where, put] of HOOKS) {
  test(`a hook that names rtk already in ${where}: nothing is written`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = await world(t).offer();
    const [file, settings] = put(w);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(settings));
    const before = w.snapshot();
    const run = await w.install();
    assert.match(run.text, /rtk/);
    assert.deepEqual(w.snapshot(), before, "two rewriting hooks would fight: nothing is written");
    assert.equal(w.server.hits.length, 0);
  });
}

test("an rtk of the user that does not answer `hook check` as expected: no entry, its version named", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w, { version: "1.1.0", hook: "broken" });
  const before = w.snapshot();
  const run = await w.install();
  assert.deepEqual(hookCommands(w.settings), [], run.text);
  assert.match(run.text, /1\.1\.0/);
  assert.deepEqual(w.snapshot(), before, "the settings are not touched");
});

test("a tar.exe and an rtk.exe in the project folder are never run", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const planted = (WIN ? ["tar.exe", "rtk.exe"] : ["tar"]).map((name) => program(path.join(w.project, name)));
  if (!WIN) w.env.PATH = `.${path.delimiter}${w.env.PATH}`; // a bare `tar` would find ./tar
  process.chdir(w.project);
  const run = await w.install({ tar: undefined }); // the default unpacker, by its full path
  assert.equal(run.code, 0, run.text);
  const starts = w.calls().filter((call) => call.exe);
  assert.ok(starts.length >= 2, "tar and rtk were started");
  assert.deepEqual(starts.filter((call) => !path.isAbsolute(call.exe)), [], "every program is started by its full path");
  assert.deepEqual(starts.filter((call) => planted.some((file) => real(file) === real(call.exe))), [], "a planted program was started");
  assert.equal(fs.existsSync(w.program), true);
});

test("a served file with another checksum is refused with the real table, whatever is served", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const { TABLE } = require("../../scripts/install/rtk");
  await w.offer({ [TABLE.systems[HOST].file]: Buffer.from("not rtk at all") });
  const before = w.snapshot();
  const run = await w.install({ table: undefined }); // the real table
  assert.equal(run.code, 1, run.text);
  assert.match(run.lines[0], /checksum/i);
  assert.deepEqual(w.snapshot(), before);
  assert.deepEqual(w.calls("tar"), []);
});

test("an address that is not http://127.0.0.1:<port> or the real one is refused before any connection", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const { port } = new URL(w.server.address);
  const before = w.snapshot();
  for (const address of [`http://localhost:${port}`, `https://127.0.0.1:${port}`, `http://127.0.0.1.evil.test:${port}`, `http://127.0.0.1:${port}@evil.test`, `ftp://127.0.0.1:${port}`]) {
    const run = await w.install({ address });
    assert.equal(run.code, 1, `${address}: ${run.text}`);
    assert.equal(run.lines.length, 1);
  }
  assert.equal(w.server.hits.length, 0, "no request reached the server");
  assert.deepEqual(w.snapshot(), before);
});

test("a start that fails (Windows refuses the program): one line, nothing installed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const before = w.snapshot();
  let refused = 0;
  const refuse = (file, args, options) => {
    if (!/^rtk(\.exe)?$/i.test(path.basename(file))) return H.start(file, args, options);
    refused += 1;
    return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawn UNKNOWN"), { code: "UNKNOWN" }) };
  };
  const run = await w.install({ start: refuse });
  assert.ok(refused >= 1, "the program was started through the caller's start, which refused it");
  assert.equal(run.code, 1, run.text);
  assert.equal(run.lines.length, 1);
  assert.match(run.lines[0], /rtk/i);
  assert.deepEqual(w.snapshot(), before, "the PC stays as it was");
});

test("every program is started through the caller's `start`; no variable, setting or word of the command changes what is started", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  const started = [];
  const spy = (file, args, options) => { started.push(path.basename(file).toLowerCase()); return H.start(file, args, options); };
  Object.assign(w.env, { TRICKSTER_START: "x", TRICKSTER_RTK_START: "x", RTK_START: "x", START: "x" });
  assert.equal((await w.install({ start: spy })).code, 0);
  assert.ok(started.includes(PROG) && started.some((name) => /^tar/.test(name)), `tar and rtk went through start: ${started}`);
  for (const file of ["rtk.js", "rtk-fetch.js", "rtk-hook.js"]) {
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "scripts", "install", file), "utf8");
    assert.doesNotMatch(source, /env(\.|\[["'`])[A-Za-z_]*START/i, `${file} reads no variable for what is started`);
  }
});
