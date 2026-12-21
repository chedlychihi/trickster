// Story #916 (docs/specs/fast-tests.md, part 3, Spec values 5 and 7): the choice of cause of `trickster tests why` as one
// pure function over measured numbers (scripts/lanes/why.js: chooseCause), every row of value 5 and their order; the
// lane's time limit; the rules of value 7 in rules/test-quality.md. No process, no temp folder; no real time is read.
// chooseCause({ ms, tests: [{ name, ms }], gitMs, commands: ["<git subcommand>", ...] }) → { cause, fix, name?, top? }
// where cause is "test" | "git" | "split" | "none" and fix the one line shown.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const why = () => require(path.join(ROOT, "scripts", "lanes", "why.js"));
const even = (count, each) => Array.from({ length: count }, (_, n) => ({ name: `t${n}`, ms: each }));
const pick = (over) => why().chooseCause({ ms: 1000, tests: even(5, 100), gitMs: 0, commands: [], ...over });

test("one test over half of the time: its name, look at this test first", { timeout: 120000 }, () => {
  const got = pick({ tests: [{ name: "builds the thing", ms: 600 }, { name: "small", ms: 100 }] });
  assert.equal(got.cause, "test");
  assert.equal(got.name, "builds the thing");
  assert.match(got.fix, /look at this test first/);
});

test("a test at exactly half of the time is not over half", { timeout: 120000 }, () => {
  assert.equal(pick({ tests: [{ name: "half", ms: 500 }, { name: "rest", ms: 500 }] }).cause, "none");
});

test("git over 40% of the time with more than two init or clone: build the sample repository once per file and copy it", { timeout: 120000 }, () => {
  const commands = ["init", "init", "clone", "status", "status"];
  const got = pick({ gitMs: 450, commands });
  assert.equal(got.cause, "git");
  assert.match(got.fix, /build the sample repository once per file and copy it/);
});

test("git over 40% with two init and clone or fewer: ask git less often, the three most frequent commands named", { timeout: 120000 }, () => {
  const commands = ["status", "status", "status", "status", "rev-parse", "rev-parse", "rev-parse", "log", "log", "add", "init", "clone"];
  const got = pick({ gitMs: 450, commands });
  assert.equal(got.cause, "git");
  assert.match(got.fix, /ask git less often/);
  assert.doesNotMatch(got.fix, /sample repository/);
  assert.deepEqual(got.top, ["status", "rev-parse", "log"]);
});

test("git at exactly 40% of the time is not over 40%", { timeout: 120000 }, () => {
  assert.equal(pick({ gitMs: 400, commands: ["init", "init", "init"] }).cause, "none");
});

test("more than 10 tests, none over a quarter of the time: split the file", { timeout: 120000 }, () => {
  const got = pick({ tests: even(11, 80) });
  assert.equal(got.cause, "split");
  assert.match(got.fix, /split the file/);
});

test("10 tests are not more than 10; a test over a quarter (but not half) stops the split", { timeout: 120000 }, () => {
  assert.equal(pick({ tests: even(10, 80) }).cause, "none");
  assert.equal(pick({ tests: [{ name: "big", ms: 300 }, ...even(10, 50)] }).cause, "none");
});

test("else: no clear cause", { timeout: 120000 }, () => {
  const got = pick({});
  assert.equal(got.cause, "none");
  assert.match(got.fix, /no clear cause/);
});

test("order: a test over half wins over git; git wins over a split", { timeout: 120000 }, () => {
  const commands = ["init", "init", "init"];
  assert.equal(pick({ tests: [{ name: "big", ms: 700 }, ...even(10, 20)], gitMs: 500, commands }).cause, "test");
  assert.equal(pick({ tests: even(12, 70), gitMs: 500, commands }).cause, "git");
});

test("the lane's limit: its timeoutMinutes in milliseconds, 15 minutes when it has none", { timeout: 120000 }, () => {
  assert.equal(why().limitMs({ name: "u", timeoutMinutes: 40 }), 40 * 60000);
  assert.equal(why().limitMs({ name: "u" }), 15 * 60000);
});

// ---------- value 7: the rules, one line each, in the form of the other rule tests

const rule = fs.readFileSync(path.join(ROOT, "rules", "test-quality.md"), "utf8");
const lineOf = (pattern) => rule.split(/\r?\n/).filter((line) => pattern.test(line));
const R = [
  ["a sample repository is built once per file and copied", /sample repositor/i, /once per file/i, /cop(y|ied)/i],
  ["a test asks git in one call for what one call can tell", /one call/i, /git/i, /start/i],
  ["a file near its time limit is split before it meets it", /near its time limit/i, /split/i, /before/i],
  ["a limit comes from a measured run on the slowest system", /measured run/i, /slowest system/i, /limit/i],
  ["a child runs outside the checkout", /outside the checkout/i, /child/i, /./],
];
for (const [name, ...patterns] of R) {
  test(`rules/test-quality.md: ${name}`, { timeout: 120000 }, () => {
    const found = lineOf(patterns[0]);
    assert.ok(found.length >= 1, `a line for: ${name}`);
    assert.ok(found.some((line) => /^- /.test(line) && patterns.every((one) => one.test(line))), `one bullet line says all of it: ${found.join(" | ")}`);
  });
}

test("rules/test-quality.md: the git rule also says to start no program a test does not need", { timeout: 120000 }, () => {
  assert.ok(lineOf(/one call/i).some((line) => /no program|not need/i.test(line)), lineOf(/one call/i).join(" | "));
});

// ---------- stop: a traced pid is killed only when the process that has it now started when the trace says it did

const idle = (t) => {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true });
  t.after(() => child.kill("SIGKILL"));
  return child;
};
const gone = (child) => new Promise((resolve) => (child.exitCode !== null || child.signalCode ? resolve() : child.once("exit", resolve)));
/** stop() a running parent whose trace says a second, unrelated process started and did not end; "event" is that spawn line */
async function stopped(t, event) {
  const parent = idle(t), other = idle(t);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "why stop é-"));
  t.after(() => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* left in temp */ } });
  fs.writeFileSync(path.join(folder, `${other.pid}.jsonl`), `${JSON.stringify({ type: "spawn", pid: other.pid, ...event() })}\n`);
  await require(path.join(ROOT, "scripts", "lanes", "why-run.js")).stop(parent, folder);
  await gone(parent);
  return other;
}
const running = (child) => { try { process.kill(child.pid, 0); return true; } catch { return false; } }; // a signal sent before the parent's own has landed

test("stop: a traced pid whose process started when the trace says is killed", { timeout: 120000 }, async (t) => {
  const other = await stopped(t, () => ({ at: Date.now() }));
  await gone(other);
  assert.equal(running(other), false);
});

test("stop: a traced pid whose process started at another time (a reused number) is left alone", { timeout: 120000 }, async (t) => {
  const other = await stopped(t, () => ({ at: Date.now() - 600000 }));
  assert.equal(running(other), true);
});

test("stop: a traced pid with no logged start time is left alone", { timeout: 120000 }, async (t) => {
  const other = await stopped(t, () => ({}));
  assert.equal(running(other), true);
});

test("the trace preload: a non-string git argument raises no TypeError of ours; a caller's timeout and killSignal stay", { timeout: 120000 }, (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "why trace é-"));
  t.after(() => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* left in temp */ } });
  const script = `const cp = require("node:child_process");
try { cp.execFileSync("git", [5], { stdio: "ignore" }); } catch (error) { console.log("type=" + error.name); }
const done = cp.spawnSync(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeout: 300, killSignal: "SIGTERM" });
console.log("signal=" + done.signal);`;
  const run = require("node:child_process").spawnSync(process.execPath, ["-e", script], { encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, TRICKSTER_WHY_TRACE: folder, TRICKSTER_WHY_DEADLINE: String(Date.now() + 600000), NODE_OPTIONS: `--require=${JSON.stringify(path.join(ROOT, "scripts", "lanes", "why-trace.js"))}` } });
  assert.doesNotMatch(run.stdout, /type=TypeError/, run.stdout + run.stderr);
  assert.match(run.stdout, /signal=SIGTERM/);
});

test("stop: the process query gets as long as any PowerShell read, a cold runner takes over 5 s (#979)", { timeout: 120000, skip: process.platform !== "win32" }, async (t) => {
  const cp = require("node:child_process"), file = require.resolve(path.join(ROOT, "scripts", "lanes", "why-run.js"));
  const original = cp.execFile, asked = [];
  t.after(() => { cp.execFile = original; delete require.cache[file]; });
  cp.execFile = (program, args, options, done) => { asked.push(options.timeout); done(null, "[]"); };
  delete require.cache[file];
  const parent = idle(t);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "why query é-"));
  t.after(() => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* left in temp */ } });
  await require(file).stop(parent, folder);
  await gone(parent);
  assert.deepEqual(asked, [require(path.join(ROOT, "scripts", "lib", "process-start.js")).QUERY_MS]);
  assert.ok(asked[0] >= 20000, String(asked[0]));
});

test("stop: a traced pid is killed even when the process query answers nothing, a loaded runner outlasts it (#979)", { timeout: 120000, skip: process.platform !== "win32" }, async (t) => {
  const cp = require("node:child_process"), file = require.resolve(path.join(ROOT, "scripts", "lanes", "why-run.js"));
  const original = cp.execFile;
  t.after(() => { cp.execFile = original; delete require.cache[file]; });
  cp.execFile = (program, args, options, done) => done(new Error("query timed out"), "");
  delete require.cache[file];
  const other = await stopped(t, () => ({ at: Date.now() }));
  for (let i = 0; i < 100 && running(other); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(running(other), false);
});
