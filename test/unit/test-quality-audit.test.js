// Story #63 (docs/specs/test-quality.md): the `doctor --audit` ratchets over test/** (literal-delay, child-not-stopped,
// temp-not-removed, no-timeout; counted per call site, baseline area testQuality keyed "<file>:<ratchet>") and the
// rule `test-quality` with the three agents that read it. Each case is a throwaway project; the CLI runs from it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const T = "{ timeout: 5000 }";
const head = 'const test = require("node:test");\nconst fs = require("node:fs");\nconst { spawn } = require("node:child_process");\n';

function audit(t, files, { command = "node --test", extra = [] } = {}) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, lanes: [{ name: "unit", command, files: ["test/**"] }], fallbackLane: "unit" }) });
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), head + text);
  }
  const run = (...args) => spawnSync(process.execPath, [CLI, "doctor", "--audit", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 30000 });
  return { p, run };
}

const flagged = (out, file, ratchet) => new RegExp(`${file.replace(/[./]/g, "\\$&")}[^\\n]*${ratchet}`).test(out);

test("literal-delay: a setTimeout or sleep over 50 ms with a number literal is flagged per call site; short ones, a deadline poll and a variable are not", (t) => {
  const bad = audit(t, { "test/delay.test.js": `test("a", ${T}, async () => { await new Promise((r) => setTimeout(r, 500)); await sleep(300); });\n` });
  const out = bad.run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "test/delay.test.js", "literal-delay"), out.stdout);
  assert.match(out.stdout, /2/, "two call sites");
  const clean = audit(t, {
    "test/ok.test.js": `async function until(check, ms = 5000) {\n  const deadline = Date.now() + ms;\n  while (Date.now() < deadline) { if (check()) return; await new Promise((r) => setTimeout(r, 100)); }\n  throw new Error("timeout");\n}\n`
      + `test("b", ${T}, async () => { await new Promise((r) => setTimeout(r, 20)); await sleep(50); await new Promise((r) => setTimeout(r, ms)); await until(() => true); });\n` });
  const ok = clean.run();
  assert.equal(ok.status, 0, ok.stdout);
});

test("child-not-stopped: a spawn, fork or execFile result never killed is flagged; a killed one, spawnSync and test/helpers/project.js are not", (t) => {
  const bad = audit(t, { "test/child.test.js": `test("a", ${T}, () => { const a = spawn(process.execPath, []); const b = fork("x.js"); execFile("node", []); });\n` });
  const out = bad.run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "test/child.test.js", "child-not-stopped"), out.stdout);
  const clean = audit(t, {
    "test/killed.test.js": `test("a", ${T}, (t) => { const a = spawn(process.execPath, []); t.after(() => a.kill()); require("node:child_process").spawnSync("x"); });\n`,
    "test/helpers/project.js": `const child = spawn(process.execPath, []);\n` });
  const ok = clean.run();
  assert.equal(ok.status, 0, ok.stdout);
});

test("temp-not-removed: a mkdtemp with no removal in the file is flagged; one with a removal and one in the shared helper are not", (t) => {
  const bad = audit(t, { "test/temp.test.js": `test("a", ${T}, () => { fs.mkdtempSync("x"); });\n` });
  const out = bad.run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "test/temp.test.js", "temp-not-removed"), out.stdout);
  const clean = audit(t, {
    "test/removed.test.js": `test("a", ${T}, (t) => { const d = fs.mkdtempSync("x"); t.after(() => fs.rmSync(d, { recursive: true, force: true })); });\n`,
    "test/helpers/project.js": `fs.mkdtempSync("x");\n` });
  const ok = clean.run();
  assert.equal(ok.status, 0, ok.stdout);
});

test("no-timeout: a test( or it( call with no timeout option is flagged; a timeout option or --test-timeout in the lane's command is not", (t) => {
  const files = { "test/slow.test.js": `test("a", () => {});\nit("b", () => {});\ntest("c", { timeout: 1000 }, () => {});\n` };
  const bad = audit(t, files);
  const out = bad.run();
  assert.equal(out.status, 1, out.stdout);
  assert.ok(flagged(out.stdout, "test/slow.test.js", "no-timeout"), out.stdout);
  const covered = audit(t, files, { command: "node --test --test-timeout=60000" });
  const ok = covered.run();
  assert.equal(ok.status, 0, `a lane-wide --test-timeout covers every file: ${ok.stdout}`);
});

// Story #299: a member call (`/a/.test(x)`, `x.it(1)`) is not a test declaration; a bare test( still counts.
const noTimeouts = (body) => lib("audit", "test-quality.js").countsOf("test/member.test.js", head + body)["no-timeout"] || 0;

test("no-timeout: a member call like /a/.test(x) or x.it(1) is never counted; a bare test( without a timeout still is", { timeout: 5000 }, () => {
  assert.equal(noTimeouts(`test("a", ${T}, () => { /a/.test("a"); x.it(1); });\nit("b", ${T}, () => { obj.test(2); });\n`), 0);
  assert.equal(noTimeouts(`test("c", () => { /a/.test("a"); });\n`), 1);
});

test("baseline: --update-baseline records each ratchet's count per file; at its count the audit passes, one more call site fails", (t) => {
  const { p, run } = audit(t, { "test/delay.test.js": `test("a", ${T}, async () => { await sleep(300); });\n` });
  assert.equal(run().status, 1);
  assert.equal(run("--update-baseline").status, 0);
  assert.deepEqual(lib("audit", "baseline.js").read("testQuality", p.main), { "test/delay.test.js:literal-delay": 1 });
  assert.equal(run().status, 0, "at its baseline");
  fs.appendFileSync(path.join(p.main, "test", "delay.test.js"), `test("b", ${T}, async () => { await sleep(900); });\n`);
  const grown = run();
  assert.equal(grown.status, 1, grown.stdout);
  assert.ok(flagged(grown.stdout, "test/delay.test.js", "literal-delay"), grown.stdout);
});

// Story #64 step 15: a bounded loop inside a test callback is a poll; the bare delay after it still counts.
const delays = (body) => lib("audit", "test-quality.js").countsOf("test/poll.test.js", head + `test("a", ${T}, async () => {\n${body}\n  await sleep(500);\n});\n`)["literal-delay"];

test("literal-delay: a while loop on Date.now() inside a test callback is a poll; a bare sleep(500) is still flagged", { timeout: 5000 }, () => {
  assert.equal(delays("  const deadline = Date.now() + 5000;\n  while (Date.now() < deadline) { if (done()) break; await sleep(200); }"), 1);
});

test("literal-delay: a for loop with a number-literal bound inside a test callback is a poll; a bare sleep(500) is still flagged", { timeout: 5000 }, () => {
  assert.equal(delays("  for (let n = 0; n < 30; n += 1) { if (done()) break; await sleep(100); }"), 1);
});

// ---------- the rule and the agents

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

test("rule test-quality: one line per topic, each citing a source", () => {
  const lines = read("rules", "test-quality.md").split(/\r?\n/).filter((line) => /^- /.test(line));
  assert.ok(lines.length >= 7, `seven lines (isolation, time, processes, cleanup, one behaviour, load, flakes), got ${lines.length}`);
  for (const line of lines) assert.match(line, /https?:\/\/\S+/, `no source: ${line}`);
  const text = lines.join("\n");
  for (const word of [/isolat/i, /timeout/i, /child|process/i, /remov|cleanup/i, /one behaviou?r/i, /parallel|load/i, /flak/i]) assert.match(text, word);
});

test("the test-writer, builder and card-reviewer name the rule test-quality", () => {
  for (const agent of ["test-writer", "builder", "card-reviewer"]) assert.match(read("agents", `${agent}.md`), /test-quality/, agent);
});
