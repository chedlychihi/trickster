// Story #703 security round 1 (docs/specs/red-evidence.md): the red-evidence writers stay cheap and inert on hostile text.
// Targets: scripts/lib/causes.js (saveRedLanes, withCause), scripts/lanes/file-fails.js (readFails), scripts/ship/train-red.js (redPr),
// scripts/lib/config.js (prGate.redLogBytes). Choices of this test: a CI print line starts with "| "; `printBytes` is the cap in bytes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const load = (...parts) => require(path.join(ROOT, "scripts", ...parts));
function folder(t, name = "trickster sec é ") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
}
const red = (extra = {}) => ({ name: "A", status: "red", code: 1, command: "node --test", output: "", failed: [], ...extra });

test("saveRedLanes finishes on 200 KB of 'a.' (the credential patterns are not quadratic)", (t) => {
  const { saveRedLanes } = load("lib", "causes.js");
  const started = Date.now();
  saveRedLanes(folder(t), { command: "check" }, [red({ output: "a.".repeat(100000), command: "a.".repeat(100000) })], { err() {} });
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`);
});

test("saveRedLanes never throws: a malformed red result gives null", (t) => {
  const { saveRedLanes } = load("lib", "causes.js");
  assert.equal(saveRedLanes(folder(t), { command: "check" }, [null], { err() {} }), null);
});

function printed(t, reds, entry = {}) {
  const { withCause } = load("lib", "causes.js");
  const lines = [];
  return withCause(folder(t), { command: "check", red: reds, printLog: true, ...entry }, async () => 1, { err: (text) => lines.push(String(text)) })
    .then(() => lines.join("\n"));
}

test("the CI print prefixes every log line, so workflow commands in test output are inert", async (t) => {
  const evil = "::add-mask::x\n::error::y\n::stop-commands::tok\nplain";
  const text = await printed(t, [red({ output: evil, failed: [{ file: "test/a.test.js", output: evil, tests: [{ name: "t", error: evil }] }] })]);
  const body = text.split("\n").filter((line) => !line.startsWith("cause:"));
  assert.ok(body.some((line) => line.includes("::add-mask::x")), text);
  for (const line of body) assert.match(line, /^\| /, `an unprefixed line: ${line}`);
});

test("the CI print still shows the sections when the cause file cannot be saved (no trust folder)", async (t) => {
  const text = await printed(t, [red({ failed: [{ file: "test/a.test.js", output: "OWN-OUTPUT", tests: [{ name: "cart", error: "boom" }] }] })]);
  assert.match(text, /OWN-OUTPUT/);
  assert.match(text, /cart/);
});

test("the CI print is capped by printBytes", async (t) => {
  const text = await printed(t, [red({ output: "x".repeat(5000) })], { printBytes: 500 });
  assert.match(text, /xxx/);
  assert.ok(Buffer.byteLength(text) < 1500, `${Buffer.byteLength(text)} bytes`);
});

test("prGate.redLogBytes: default 65536, an integer of at least 1", () => {
  const { withDefaults, validateConfig } = load("lib", "config.js");
  assert.equal(withDefaults({ trickster: "1.0.0" }).prGate.redLogBytes, 65536);
  const problems = (value) => JSON.stringify(validateConfig({ trickster: "1.0.0", prGate: { redLogBytes: value } }));
  assert.match(problems(0), /redLogBytes/);
  assert.doesNotMatch(problems(1000), /redLogBytes/);
});

test("readFails reads only a regular file, never a link", (t) => {
  const { readFails } = load("lanes", "file-fails.js");
  const dir = folder(t);
  const real = path.join(dir, "real.jsonl"), link = path.join(dir, "fails.jsonl");
  fs.writeFileSync(real, `${JSON.stringify({ type: "test:fail", file: path.join(dir, "a.test.js"), name: "n", message: "m" })}\n`);
  try { fs.symlinkSync(real, link); } catch { return t.skip("links cannot be created here"); }
  assert.deepEqual(readFails({ failsFile: link }, dir), []);
  assert.equal(readFails({ failsFile: real }, dir).length, 1);
});

test("the train's PR comment and Needs-you line use scrubbed lane and test names", (t) => {
  const gh = load("lib", "gh.js"), retro = load("story", "retro-log.js");
  const bodies = [], saved = { gh: gh.gh, rp: retro.recordProblems };
  gh.gh = (args) => { bodies.push(fs.readFileSync(args[args.indexOf("--body-file") + 1], "utf8")); };
  retro.recordProblems = () => ({ ok: true });
  delete require.cache[require.resolve(path.join(ROOT, "scripts", "ship", "train-red.js"))];
  const { redPr } = load("ship", "train-red.js");
  const logs = [], log = console.log;
  console.log = (text) => logs.push(String(text));
  t.after(() => { console.log = log; gh.gh = saved.gh; retro.recordProblems = saved.rp; delete require.cache[require.resolve(path.join(ROOT, "scripts", "ship", "train-red.js"))]; });
  redPr({ base: "main", repo: "o/r", ctx: { root: ROOT, state: ROOT } }, { number: 7, store: {} },
    { lane: "L https://u:hunter2pw@h.example/x", tests: ["t https://u:hunter2pw@h.example/y"] }, null);
  console.log = log;
  const all = `${logs.join("\n")}\n${bodies.join("\n")}`;
  assert.ok(bodies.length === 1 && logs.length, all);
  assert.doesNotMatch(all, /hunter2pw/);
});

// security round 2
test("scrub of 1 MB of unterminated OSC starts finishes under 1 s", () => {
  const { scrub } = load("checks", "secrets.js");
  const started = Date.now();
  scrub("\x1b]".repeat(500000));
  assert.ok(Date.now() - started < 1000, `${Date.now() - started} ms`);
});

test("failing() finishes on a long line of spaces", () => {
  const { failing } = load("lib", "failing-tests.js");
  const started = Date.now();
  failing(`✖ a${" ".repeat(80000)}`);
  assert.ok(Date.now() - started < 1000, `${Date.now() - started} ms`);
});

test("readFails keeps only the last ~16 KB of a file's output", (t) => {
  const { readFails } = load("lanes", "file-fails.js");
  const dir = folder(t), file = path.join(dir, "a.test.js"), failsFile = path.join(dir, "fails.jsonl");
  const line = (type, message) => `${JSON.stringify({ type, file, name: "n", message })}\n`;
  fs.writeFileSync(failsFile, line("test:fail", "m") + line("test:stdout", "x".repeat(100000)) + line("test:stdout", "END"));
  const [one] = readFails({ failsFile }, dir);
  assert.ok(one.output.length <= 17000, String(one.output.length));
  assert.ok(one.output.endsWith("END"));
});

test("the reporter stops writing after about 8 MB", async () => {
  const fileFails = load("lanes", "file-fails.js");
  const big = "y".repeat(1000000);
  async function* source() { for (let i = 0; i < 20; i++) yield { type: "test:stdout", data: { file: "a.test.js", name: "n", message: big } }; }
  let total = 0;
  for await (const chunk of fileFails(source())) total += chunk.length;
  assert.ok(total < 9 * 1024 * 1024, String(total));
});

test("saveRedLanes caps a very long file name at 500 characters", (t) => {
  const { saveRedLanes } = load("lib", "causes.js");
  const root = folder(t);
  fs.mkdirSync(path.join(root, ".git"));
  const saved = saveRedLanes(root, { command: "check" }, [red({ failed: [{ file: "f".repeat(5000), output: "", tests: [{ name: "t", error: "e" }] }] })], { err() {} });
  const record = JSON.parse(fs.readFileSync(saved.file, "utf8"));
  assert.ok(record.lanes[0].files[0].file.length <= 500, String(record.lanes[0].files[0].file.length));
});

test("a red-coded run with no red lane keeps the lanes' output in its cause log", async (t) => {
  const { withCause, causeTrust } = load("lib", "causes.js");
  const root = folder(t);
  fs.mkdirSync(path.join(root, ".git"));
  await withCause(root, { command: "check", red: [], output: "STOPPED-LANE-MARKER" }, async () => 1, { err() {} });
  const dir = path.join(causeTrust(root), "causes");
  const log = fs.readdirSync(dir).find((name) => name.endsWith(".log"));
  assert.match(fs.readFileSync(path.join(dir, log), "utf8"), /STOPPED-LANE-MARKER/);
});
