// Saved causes, the CLI writers (docs/specs/workflow-trust.md value 9, part a): check, ship, merge, update and codex collect each save one
// record `<trust>/causes/<id>.json` for a refusal or a red, with the failing test names and the full output beside it, and end the
// refusal's stderr with `cause: <reason> (<record path>)`. A file in place of `causes/` changes neither the exit code nor the output.
// The store, the hooks and the stop: test/cause-records.test.js. Not here: `merge --train` (its refusals are the gate's, tested through
// merge) and `codex run` (no refusal path of its own in part a).
// Choices of this test (the spec leaves them open): the cause line is the last line of stderr; record.command names the command
// (check, ship, merge, update, codex); record.failing holds the lane's failing test names.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, DEV_CHANNEL, PIN } = require("./helpers/project");
const { fixture, seed, check, put } = require("./helpers/lanes");
const { gating } = require("./helpers/merge-gate");
const { fixture: codexFixture } = require("./helpers/codex");
const { sourceRepo } = require("./helpers/source");

const CAUSE_LANE = path.join(ROOT, "test", "helpers", "cause-lane.js");
const SECRETS = ["SECRET", "SECRET2", "Bearer"];
const causeLane = (name, dir, files) => ({ name, command: `"${process.execPath}" "${CAUSE_LANE}" ${name} ${dir}`, files });
const lanesOf = () => [causeLane("docs", "docs", ["docs/**", "*.md"]), causeLane("A", "A", ["A/**"]), causeLane("B", "B", ["B/**"])];

const records = (trust) => (fs.existsSync(path.join(trust, "causes")) ? fs.readdirSync(path.join(trust, "causes")).filter((name) => name.endsWith(".json")) : []);
const readRecord = (trust, name) => JSON.parse(fs.readFileSync(path.join(trust, "causes", name), "utf8"));
const lastLine = (text) => String(text).trimEnd().split(/\r?\n/).pop();
const everything = (trust) => fs.readdirSync(path.join(trust, "causes")).map((name) => fs.readFileSync(path.join(trust, "causes", name), "latin1")).join("\n");
const NAMES = ["cart total é", "cart refund"];

/** One record, its names and log, and the cause line closing the run's stderr; the secret shapes and ANSI nowhere */
function assertCause(run, trust, command, { names = false } = {}) {
  const found = records(trust);
  assert.equal(found.length, 1, `one record in ${trust}: ${run.stdout}${run.stderr}`);
  const record = readRecord(trust, found[0]);
  assert.match(record.command, new RegExp(command));
  assert.ok(record.reason, "a reason");
  assert.match(record.output, /^[\w-]+\.log$/);
  assert.ok(fs.existsSync(path.join(trust, "causes", record.output)), "the full output beside it");
  if (names) assert.deepEqual(record.failing, NAMES);
  const line = lastLine(run.stderr);
  assert.match(line, /^cause: .+ \(.+\)$/);
  assert.equal(line.slice(line.lastIndexOf("(") + 1, -1), path.join(trust, "causes", found[0]));
  const all = `${everything(trust)}\n${line}`;
  for (const word of SECRETS) assert.ok(!all.includes(word), `${word} saved`);
  assert.ok(!/\u001b/.test(all), "ANSI stored clean");
  return record;
}

test("a red check saves one record with the failing names and its output; stderr ends with the cause line", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", `console.log(${JSON.stringify("✖ cart total é (12.5ms)\n✖ cart refund (3ms)\nfetch https://u:SECRET@h/x\nAuthorization: Bearer SECRET2\n\u001b[2Jcleared")}); process.exitCode = 1;`);
  put(p.wt, "A/input.txt", "two");
  require("./helpers/project").gitIn(p.wt, "add", "-A");
  require("./helpers/project").gitIn(p.wt, "commit", "-qm", "red A");
  const run = check(p);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assertCause(run, p.trust, "check", { names: true });
});

test("check: a file in place of causes/ changes neither the exit code nor the output", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", "console.log('plain failure'); process.exitCode = 1;");
  put(p.wt, "A/input.txt", "two");
  require("./helpers/project").gitIn(p.wt, "add", "-A");
  require("./helpers/project").gitIn(p.wt, "commit", "-qm", "red A");
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(path.join(p.trust, "causes"), "a file");
  const failed = check(p);
  fs.rmSync(path.join(p.trust, "causes"));
  const normal = check(p);
  assert.equal(failed.status, normal.status);
  // the red lane A's lines only: the green lane B is cached on the second run
  const strip = (text) => text.split(/\r?\n/).filter((line) => /^(A:|Check)/.test(line)).join("\n").replace(/\d+(\.\d+)?m?s\b/g, "T");
  assert.equal(strip(failed.stdout), strip(normal.stdout));
  const extra = failed.stderr.trim().split("\n").length - normal.stderr.replace(/^cause: .*$/m, "").trim().split("\n").length;
  assert.ok(extra <= 1, "at most one stderr line for the failed write");
  assert.equal(records(p.trust).length, 1, "the normal run saved its record");
});

test("a red lane refuses the ship: one ship record, the cause line last", (t) => {
  const p = gating(t, { lanes: lanesOf() });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.commit("B/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4, p.say(run));
  assertCause(run, p.trust, "ship");
});

test("a red lane refuses the merge: one merge record, the cause line last", (t) => {
  const p = gating(t, { lanes: lanesOf() });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.equal(p.merged(), false);
  const record = assertCause(run, p.trust, "merge", { names: true });
  assert.equal(record.pr, 1);
});

test("a refused merge with a file in place of causes/: same exit code, nothing merged", (t) => {
  const p = gating(t, { lanes: lanesOf() });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(path.join(p.trust, "causes"), "a file");
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /Merge gate red: lane docs failed on [0-9a-f]{7}/);
  assert.equal(p.merged(), false);
});

test("update refused (a config newer than the package) saves one update record", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  const update = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(update().status, 0);
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), JSON.stringify({ version: 99, trickster: PIN, ...DEV_CHANNEL }));
  const run = update();
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /format 99/);
  assertCause(run, path.join(p.main, ".git", "trickster"), "update");
});

test("codex collect refused without --yes saves one codex record", (t) => {
  const p = codexFixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const run = p.run(["collect", "1"]);
  assert.equal(run.status, 1, run.stderr);
  assertCause(run, p.trust, "codex");
});
