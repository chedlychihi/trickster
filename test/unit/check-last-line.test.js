// #1246 (docs/specs/smoother-work.md, value 5), journey check-last-line: the last line of `trickster check` says green, red and
// where, or stopped. stdout and stderr go to one file, so "last" is last of both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { fixture, seed, put, command } = require("../helpers/lanes");
const parallel = require("../helpers/parallel-lanes");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const T = { timeout: 120000 };
const lines = (text) => text.split(/\r?\n/).filter((line) => line.trim());

/** `trickster check --all` → { status, lines } with both streams in the order they were written */
function run(t, p) {
  const file = path.join(p.dir, "check-output.txt");
  const fd = fs.openSync(file, "w");
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // a lane's own `node --test` must report as it does outside a test
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--all"], { cwd: p.wt, env, windowsHide: true, stdio: ["ignore", fd, fd] });
  fs.closeSync(fd);
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const done = new Promise((resolve) => child.on("close", (status) => resolve({ status, lines: lines(fs.readFileSync(file, "utf8")) })));
  return Object.assign(done, { ended: () => child.exitCode !== null });
}

/** A red or stopped run ends: … `cause: …`, then the result line */
function endsAfterCause(done, last) {
  const said = done.lines.join("\n");
  assert.equal(done.status, 1, said);
  assert.match(done.lines.at(-1), last, said);
  assert.match(done.lines.at(-2), /^cause: /, said);
}

test("a green check ends with `Check GREEN`", T, async (t) => {
  const p = fixture(t, { template: templates });
  seed(p);
  const done = await run(t, p);
  assert.equal(done.status, 0, done.lines.join("\n"));
  assert.equal(done.lines.at(-1), "Check GREEN", done.lines.join("\n"));
});

test("a red check ends with the failing test files after the cause line", T, async (t) => {
  const tests = `"${process.execPath}" --test a.test.js b.test.js`;
  const p = fixture(t, { template: templates, lanes: [{ name: "A", command: tests, files: ["**"] }], fallbackLane: "A" });
  for (const name of ["a", "b"]) put(p.wt, `${name}.test.js`, `require("node:test")("${name} holds", () => { throw new Error("no"); });\n`);
  seed(p, [tests]);
  endsAfterCause(await run(t, p),/^Check RED: a\.test\.js,? b\.test\.js$/);
});

test("a red lane that names no file is named itself", T, async (t) => {
  const p = fixture(t, { template: templates });
  put(p.wt, "B.js", "process.exitCode = 1;");
  seed(p);
  endsAfterCause(await run(t, p), /^Check RED: B$/);
});

test("a check stopped from the dashboard ends with `Check stopped:` and why", T, async (t) => {
  const p = parallel.project(t, false, [{ name: "A", command: `${command("hold.js")} A lane.pid`, files: ["A/**"] }]);
  const done = run(t, p);
  const end = Date.now() + 60000;
  while (!done.ended() && !parallel.marks(p).includes("start A")) {
    assert.ok(Date.now() < end, "lane A never started");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const dir = path.join(p.state, "checks");
  const id = fs.readdirSync(dir).find((name) => name.endsWith(".json")).slice(0, -5);
  put(dir, `${id}.stop`, JSON.stringify({ at: new Date().toISOString(), by: "you" }));
  endsAfterCause(await done, /^Check stopped: .*dashboard/i);
});
