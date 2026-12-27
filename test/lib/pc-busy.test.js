// #1078 (docs/specs/light-one-builder.md value 3): PC busy, one setting per clone. While on, one heavy job at a time in
// this session and a Codex job at low priority, whatever `heavy` and `priority` say; the night profile ignores it. The
// heavy slots are taken in-process with a private HOME and a faked free machine; only the fake Codex of
// test/helpers/codex.js runs. Every slot taken is released in a cleanup that runs on failure too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, dashboardStartOff } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

const heavy = () => require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));
const RUNNER = os.getPriority();
const LOW = os.constants.priority.PRIORITY_BELOW_NORMAL;

/** The Codex fixture with heavy 5 saved in the clone; the fake writes its own priority as the report */
function world(t) {
  const p = fixture(t, true, "patches", { heavySlots: 5 });
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\n`
    + `process.stdin.on('end', () => fs.writeFileSync(args[args.indexOf('-o') + 1], String(require('node:os').getPriority())));\n`);
  if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  p.cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  p.ok = (...args) => { const done = p.cli(...args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`); return done.stdout; };
  p.ok("set", "work.profiles.normal.heavy", "5");
  p.priority = () => {
    fs.rmSync(path.join(p.store.dir, "codex"), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); // a first job each time
    p.ok("codex", "run", "1");
    return Number(fs.readFileSync(read(path.join(p.store.dir, "codex/1.json")).report, "utf8"));
  };
  return p;
}

/** asks for this session's slots, all released with the test → ask(): { got, waited, release } */
function slots(t, p) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é busy "));
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = home; process.env.USERPROFILE = home;
  require("../helpers/slot-machine").fakeOs(t, { usable: 20, total: 20, busy: 10 });
  const asked = [];
  t.after(async () => {
    for (const one of asked) { try { await (await one.slot).release(); } catch { /* released already, or never got */ } }
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  return () => {
    const one = { got: false, waited: false, released: false };
    one.slot = heavy().acquireHeavy({ job: "ship-check", story: asked.length + 1, root: p.main, onWait: () => { one.waited = true; } })
      .then((slot) => { one.got = true; return slot; });
    one.release = async () => { if (!one.released) { one.released = true; await (await one.slot).release(); } };
    asked.push(one);
    return one;
  };
}

/** the job either got its slot or printed its waiting line, within a deadline */
async function answered(one) {
  const deadline = Date.now() + 20000;
  while (!one.got && !one.waited) {
    assert.ok(Date.now() < deadline, "neither a slot nor a waiting line");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return one.got ? "runs" : "waits";
}

test("PC busy on: the second heavy job of this session waits, with heavy 5 saved; a waiting job keeps its limit when it goes off", { timeout: 120000 }, async (t) => {
  const p = world(t);
  p.ok("set", "pcBusy", "true");
  const ask = slots(t, p);
  const first = ask();
  assert.equal(await answered(first), "runs");
  const second = ask();
  assert.equal(await answered(second), "waits");
  p.ok("set", "pcBusy", "false");
  const third = ask();
  assert.equal(await answered(third), "runs", "off: the old limit is back");
  assert.equal(second.got, false, "the job already waiting keeps the limit it began with");
  await third.release();
  await first.release();
  await second.release();
});

test("PC busy on: a Codex job runs at low priority; off again, at the runner's", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.ok("set", "pcBusy", "true");
  assert.equal(p.priority(), LOW);
  p.ok("set", "pcBusy", "false");
  assert.equal(p.priority(), RUNNER);
});

test("the night profile ignores PC busy: two heavy jobs run and a Codex job keeps the runner's priority", { timeout: 300000 }, async (t) => {
  const p = world(t);
  p.ok("set", "pcBusy", "true");
  p.git("config", "--local", "trickster.work", "night");
  const ask = slots(t, p);
  const first = ask(), second = ask();
  assert.equal(await answered(first), "runs");
  assert.equal(await answered(second), "runs");
  await first.release();
  await second.release();
  assert.equal(p.priority(), RUNNER);
});

test("the session start names PC busy while it is on, and not when it is off", { timeout: 300000 }, (t) => {
  const p = world(t);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  const start = () => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000,
      input: JSON.stringify({ cwd: p.main, hook_event_name: "SessionStart", source: "startup" }), env: { ...p.env, TRICKSTER_AGENT: "", CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(done.status, 0, done.stderr);
    return JSON.parse(done.stdout).hookSpecificOutput.additionalContext;
  };
  p.ok("set", "pcBusy", "true");
  assert.match(start(), /PC busy/i);
  p.ok("set", "pcBusy", "false");
  assert.doesNotMatch(start(), /PC busy/i);
});
