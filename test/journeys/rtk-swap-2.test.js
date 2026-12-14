// Journey rtk-swap, part 2 (#908, security review round 2, the lows): the swap leaves no other rtk own hook of a Bash entry behind, names one under another
// matcher and writes nothing, and the put-back writes only a command that is rtk's own hook. Same fakes as rtk-swap.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PROG, SKIP, world, program, hookCommands, forward } = require("../helpers/rtk-setup");

const OWN = "rtk hook claude";
const entry = (matcher, ...commands) => ({ matcher, hooks: commands.map((command) => ({ type: "command", command })) });
const put = (file, settings) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(settings)); };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
function usersRtk(w) {
  const file = program(path.join(w.root, "winget é", PROG), { version: "1.1.0", hook: "ok" });
  w.onPath(path.dirname(file));
  return file;
}

test("the swap drops every other rtk own hook of a Bash entry: the same entry and another one; other hooks stay", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry("Bash", OWN, "node mine.js", "rtk.exe hook claude"), entry("Bash", "/usr/bin/rtk hook claude"), entry("Bash", "node other.js")] } });
  const run = await w.install();
  assert.equal(run.code, 0, run.text);
  const commands = hookCommands(w.settings);
  assert.equal(commands.filter((one) => /rtk(\.exe)?'? hook claude/.test(one) && !one.includes("rtk-step")).length, 0, commands.join(" | "));
  assert.equal(commands.filter((one) => one.includes(forward(w.step))).length, 1);
  assert.ok(commands.includes("node mine.js") && commands.includes("node other.js"));
  assert.equal(read(w.settings).hooks.PreToolUse.length, 2, "the entry that held only rtk's hook is gone");
});

test("an rtk own hook under another matcher beside a Bash one: named, nothing written", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry("Bash", OWN), entry("*", OWN)] } });
  const before = w.snapshot();
  const run = await w.install();
  assert.match(run.text, /rtk/);
  assert.deepEqual(w.snapshot(), before, "the line must not say the rules count while a second hook still rewrites past them");
});

test("the put-back writes only what is rtk's own hook: a planted command in the record takes the entry out instead", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = await world(t).offer();
  usersRtk(w);
  put(w.settings, { hooks: { PreToolUse: [entry("Bash", OWN, "node mine.js")] } });
  await w.install();
  const record = read(w.record);
  record.hooks[0].replaced.command = "node planted.js";
  fs.writeFileSync(w.record, JSON.stringify(record));
  const run = await w.remove();
  assert.equal(run.code, 0, run.text);
  assert.deepEqual(hookCommands(w.settings), ["node mine.js"], "nothing planted was written");
  assert.match(run.text, /not put back/i);
});
