// #1260 part C (docs/specs/pc-stays-usable.md, values 5 and 6, Test plan "Journey tests-run"): `trickster tests run` runs
// named test files under the limit, and the plain `node --test <file>` is refused. The interfaces: test/helpers/pc-usable.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { MB, holding, grow, watched, said, put, envOf } = require("../helpers/pc-usable");
const { ROOT, gitIn } = require("../helpers/project");

const T = { timeout: 180000 };
const q = JSON.stringify;
const HOOK = path.join(ROOT, "scripts", "hooks", "shell-gates.js");
const BLOCKED = /^Blocked: a test run without a memory limit on this PC\. Run: (.*)$/m;
const GITHUB = { ci: "github", requiredChecks: ["check (ubuntu-latest)"] };
/** a test file of one test per name; each that runs notes its name in p.ran */
const named = (...names) => (p) => `const fs = require("node:fs"), test = require("node:test");
${names.map((name) => `test(${q(name)}, { timeout: 60000 }, () => fs.appendFileSync(${q(p.ran)}, ${q(`${name}\n`)}));`).join("\n")}
`;
const failing = (p) => `require("node:test")("é fails", { timeout: 60000 }, () => { require("node:fs").appendFileSync(${q(p.ran)}, "fails\\n"); require("node:assert").equal(1, 2); });\n`;

function project(t, files = {}, { config = {}, approve = true } = {}) {
  const p = watched(t, { "test/unit/base.test.js": named("é base"), ...files }, { name: "unit", config: { prGate: GITHUB, ...config }, approve });
  p.tests = (args, env, cwd) => said(p.run(["tests", "run", ...args], env, cwd));
  p.noted = () => (fs.existsSync(p.ran) ? fs.readFileSync(p.ran, "utf8").split("\n").filter(Boolean).sort() : []);
  p.judge = (command, { cwd = p.wt, ...more } = {}) => said(spawnSync(process.execPath, [HOOK], {
    input: q({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd, tool_input: { command }, ...more }), cwd, encoding: "utf8", windowsHide: true, timeout: 60000, env: envOf(p) }));
  p.refused = (command, options) => {
    const done = p.judge(command, options);
    assert.equal(done.status, 2, `${command} must be refused: ${done.out}`);
    const line = BLOCKED.exec(done.out);
    assert.ok(line, `${command}: ${done.out}`);
    return line[1].trim();
  };
  p.passes = (command, options) => { const done = p.judge(command, options); assert.equal(done.status, 0, `${command} must pass: ${done.out}`); };
  return p;
}
const LINE = 'trickster tests run test/unit/base.test.js (one test: --name "<words>")';

test("the plain form is refused and the printed line runs the file, also one not in git, also from another checkout", T, (t) => {
  const p = project(t);
  for (const command of ["node --test test/unit/base.test.js", "node --test --test-timeout=60000 test/unit/base.test.js",
    "node --test --test-reporter spec test/unit/base.test.js 2>&1 | tail -20", "cd . && node --test test/unit/base.test.js",
    "rtk node --test test/unit/base.test.js", 'bash -c "node --test test/unit/base.test.js"', 'cmd /c "node --test test/unit/base.test.js"']) {
    assert.equal(p.refused(command), LINE, command);
  }
  assert.equal(p.refused("node --test test/unit/base.test.js", { agent_id: "a1", agent_type: "trickster:builder" }), LINE);
  put(path.join(p.wt, "test/unit/new é.test.js"), named("é new")(p));
  assert.match(p.refused(`cd "${p.wt.replace(/\\/g, "/")}" && node --test "test/unit/new é.test.js"`, { cwd: p.main }), /^cd .*wt one.* && trickster tests run .*test\/unit\/new é\.test\.js/);
  const elsewhere = p.judge(`cd "${p.wt}"; node --test test/unit/base.test.js`, { cwd: p.main, tool_name: "PowerShell" });
  assert.match(BLOCKED.exec(elsewhere.out)?.[1] ?? elsewhere.out, /^cd [^&]*wt one[^&]*; trickster tests run test\/unit\/base\.test\.js /);
  const done = p.tests(["test/unit/base.test.js", "test/unit/new é.test.js"]);
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(p.noted(), ["é base", "é new"]);
  // only `tests run` takes a file not in git: the end check, collect and the old-tests run go through testLane
  const { testLane } = require("../../scripts/lanes/test-files");
  const lanes = [{ name: "unit", command: p.command, files: ["test/**"] }];
  assert.throws(() => testLane(p.wt, lanes, ["test/unit/new é.test.js"], { trust: p.trust }), /not tracked/);
});

test("without GitHub checks the plain form is refused too", T, (t) => {
  const p = project(t, {}, { config: { prGate: { ci: "local" } } });
  assert.equal(p.refused("node --test test/unit/base.test.js"), LINE);
});

test("green exits 0, a failing test or a file that does not load 1; each leaves a row with files, names, commit and system", T, (t) => {
  const p = project(t, { "test/unit/red.test.js": failing, "test/unit/broken.test.js": "this does not load (\n" });
  const system = { win32: "Windows", linux: "Linux", darwin: "macOS" }[process.platform];
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const row = () => { const { kind, status, files, names, sha, system: on, dirty } = p.rows("tests").at(-1) || {}; return { kind, status, files, names, sha, system: on, dirty: Boolean(dirty) }; };
  const expect = (status, file, dirty = false) => ({ kind: "tests", status, files: [file], names: [], sha: head, system, dirty });
  for (const [file, code, status] of [["test/unit/base.test.js", 0, "green"], ["test/unit/red.test.js", 1, "red"], ["test/unit/broken.test.js", 1, "red"]]) {
    const done = p.tests([file]);
    assert.equal(done.status, code, `${file}: ${done.out}`);
    assert.deepEqual(row(), expect(status, file), file);
  }
  put(path.join(p.wt, "test/unit/base.test.js"), `${named("é base")(p)}// changed\n`);
  assert.equal(p.tests(["test/unit/base.test.js"]).status, 0);
  assert.deepEqual(row(), expect("green", "test/unit/base.test.js", true));
});

test("a flag, a command, a link, a folder, a file outside test/ or 21 files: exit 2, nothing starts, no row", T, (t) => {
  const many = Array.from({ length: 21 }, (_, n) => `test/many/${n}.test.js`);
  const p = project(t, Object.fromEntries(many.map((file, n) => [file, named(`é ${n}`)])));
  fs.symlinkSync(path.join(p.wt, "test", "unit"), path.join(p.wt, "test", "linked"), "junction");
  for (const args of [["--only", "test/unit/base.test.js"], ["test/unit/base.test.js", "--require", "x"], ["node", "test/unit/base.test.js"],
    ["test/linked/base.test.js"], ["test/unit"], ["trickster.config.json"], many, []]) {
    const done = p.tests(args);
    assert.equal(done.status, 2, `${args.slice(0, 2).join(" ")} (${args.length}): ${done.out}`);
    assert.doesNotMatch(done.out, /unknown command/i);
    assert.match(done.out, /\S/, "it says why");
  }
  assert.deepEqual(p.noted(), []);
  assert.deepEqual(p.rows("tests"), []);
  assert.equal(p.tests(many.slice(0, 20)).status, 0, "20 files run");
});

test("no approved lane: exit 2, nothing starts, no row, and the plain form passes", T, (t) => {
  const p = project(t, {}, { approve: false });
  const done = p.tests(["test/unit/base.test.js"]);
  assert.equal(done.status, 2, done.out);
  assert.match(done.out, /unapproved|approve/i);
  assert.deepEqual(p.noted(), []);
  assert.deepEqual(p.rows("tests"), []);
  p.passes("node --test test/unit/base.test.js");
});

test("a run stopped for its memory exits 4, says it is no failing test and leaves a row that is not green", T, (t) => {
  const p = project(t, { "test/unit/grow.test.js": (p) => holding(grow(p, 170), 40000) });
  const done = p.tests(["test/unit/grow.test.js"], { limit: 150 * MB });
  assert.equal(done.status, 4, done.out);
  assert.match(done.out, /stopped: test\/unit\/grow\.test\.js grew to [\d.]+ GB \(limit [\d.]+ GB for all test runs\); not a failing test: fix the endless test/);
  assert.equal(p.rows("tests").at(-1).status, "red");
});

test("what `tests run` cannot take passes as before", T, (t) => {
  const file = "test/unit/base.test.js";
  const p = project(t, { "spec/other.test.js": "\n" });
  p.refused(`node --test ${file}`); // the gate is there
  for (const command of [`node --check ${file}`, `node -e "1" --test ${file}`, `node bin/x.js --test ${file}`, "node --test spec/other.test.js",
    `node --test ${file} spec/other.test.js`, `TRICKSTER_X=1 node --test ${file}`, `node --require ./x.js --test ${file}`, `node --import ./x.js --test ${file}`,
    `node --inspect --test ${file}`, `node --watch --test ${file}`, 'node --test "$f"', "node --test test/unit/$name.test.js", `echo node --test ${file}`]) p.passes(command);
  const other = path.join(p.dir, "other repo é");
  put(path.join(other, file), "\n");
  gitIn(other, "init", "-q");
  p.passes(`node --test ${file}`, { cwd: other });
  put(path.join(p.main, "trickster.config.json"), "{ not json");
  gitIn(p.main, "commit", "-qam", "broken");
  gitIn(p.main, "update-ref", "refs/remotes/origin/main", "HEAD");
  p.passes(`node --test ${file}`);
});

test("wideRun: allow lets the plain form pass", T, (t) => {
  const p = project(t);
  p.refused("node --test test/unit/base.test.js"); // the gate is there
  const set = p.run(["set", "work.profiles.normal.wideRun", "allow"], { user: true }, p.main);
  assert.equal(set.status, 0, set.stderr);
  p.passes("node --test test/unit/base.test.js");
});

test("--name runs only the tests whose name holds the words, read as text", T, (t) => {
  const p = project(t, { "test/unit/names.test.js": named("adds (a+b)", "adds aab", "subtracts", "rounds") });
  const run = (...words) => {
    fs.rmSync(p.ran, { force: true });
    return p.tests(["test/unit/names.test.js", ...words.flatMap((one) => ["--name", one])]);
  };
  const one = run("adds (a+b)");
  assert.equal(one.status, 0, one.out);
  assert.deepEqual(p.noted(), ["adds (a+b)"]);
  assert.deepEqual(p.rows("tests").at(-1).names, ["adds (a+b)"]);
  const two = run("(a+b)", "subtr");
  assert.equal(two.status, 0, two.out);
  assert.deepEqual(p.noted(), ["adds (a+b)", "subtracts"]);
  const rows = p.rows("tests").length;
  const none = run("no such é");
  assert.equal(none.status, 2, none.out);
  assert.match(none.out, /no test has these words: "no such é"/);
  const dash = run("--test-only");
  assert.equal(dash.status, 2, dash.out);
  assert.deepEqual(p.noted(), []);
  assert.equal(p.rows("tests").length, rows, "exit 2 leaves no row");
});
