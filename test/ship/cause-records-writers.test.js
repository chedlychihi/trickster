// Saved causes, the CLI writers (docs/specs/workflow-trust.md value 9, part a): check, ship, merge, update and codex collect each save one
// record `<trust>/causes/<id>.json` for a refusal or a red, with the failing test names and the full output beside it, and end the
// refusal's stderr with `cause: <reason> (<record path>)`. A file in place of `causes/` changes neither the exit code nor the output.
// The store, the hooks and the stop: test/lib/cause-records.test.js. Not here: `merge --train` (its refusals are the gate's, tested through
// merge).
// Choices of this test (the spec leaves them open): the cause line is the last line of stderr; record.command names the command
// (check, ship, merge, update, codex); record.failing holds the lane's failing test names.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet, minimalConfig, DEV_CHANNEL, PIN } = require("../helpers/project");
const { fixture, seed, check, put } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");
const { fixture: codexFixture } = require("../helpers/codex");
const { sourceRepo } = require("../helpers/source");
const { storyProject } = require("../helpers/story-mgmt");
const { viaCommand } = require("../helpers/verdict-command");

// #973: a docs PR with no story; the gate is under test, so the short path is off
const NO_SHORT = { normal: { shortLines: 0 } };

// the git fixture built once per file and copied per test (#711); a test that wrote into a template fails the file
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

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
  const real = (f) => fs.realpathSync.native(f);
  assert.equal(real(line.slice(line.lastIndexOf("(") + 1, -1)), real(path.join(trust, "causes", found[0])));
  const all = `${everything(trust)}\n${line}`;
  for (const word of SECRETS) assert.ok(!all.includes(word), `${word} saved`);
  assert.ok(!/\u001b/.test(all), "ANSI stored clean");
  return record;
}

test("a red check saves one record with the failing names and its output; stderr ends with the cause line", (t) => {
  const p = fixture(t, { template: tpls }); seed(p);
  put(p.wt, "A.js", `console.log(${JSON.stringify("✖ cart total é (12.5ms)\n✖ cart refund (3ms)\nfetch https://u:SECRET@h/x\nAuthorization: Bearer SECRET2\n\u001b[2Jcleared")}); process.exitCode = 1;`);
  put(p.wt, "A/input.txt", "two");
  require("../helpers/project").gitIn(p.wt, "add", "-A");
  require("../helpers/project").gitIn(p.wt, "commit", "-qm", "red A");
  const run = check(p);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assertCause(run, p.trust, "check", { names: true });
});

test("check: a file in place of causes/ changes neither the exit code nor the output", (t) => {
  const p = fixture(t, { template: tpls }); seed(p);
  put(p.wt, "A.js", "console.log('plain failure'); process.exitCode = 1;");
  put(p.wt, "A/input.txt", "two");
  require("../helpers/project").gitIn(p.wt, "add", "-A");
  require("../helpers/project").gitIn(p.wt, "commit", "-qm", "red A");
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
  const p = gating(t, { lanes: lanesOf(), template: tpls, work: { profiles: NO_SHORT } });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.commit("B/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4, p.say(run));
  assertCause(run, p.trust, "ship");
});

test("a red lane refuses the merge: one merge record, the cause line last", (t) => {
  const p = gating(t, { lanes: lanesOf(), template: tpls, work: { profiles: NO_SHORT } });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.equal(p.merged(), false);
  const record = assertCause(run, p.trust, "merge", { names: true });
  assert.equal(record.pr, 1);
});

test("a refused merge with a file in place of causes/: same exit code, nothing merged", (t) => {
  const p = gating(t, { lanes: lanesOf(), template: tpls, work: { profiles: NO_SHORT } });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(path.join(p.trust, "causes"), "a file");
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /Merge gate red: lane docs failed on [0-9a-f]{7}/);
  assert.equal(p.merged(), false);
});

test("update refused (a config newer than the package) saves one update record", (t) => {
  const p = tpls.copy(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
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

test("codex run refused for an existing job saves one codex record using only fake Codex", (t) => {
  const p = codexFixture(t);
  assert.equal(p.run(["run", "1"]).status, 0);
  const run = p.run(["run", "1"]);
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /already has a Codex job/);
  assertCause(run, p.trust, "codex run");
});

test("a CHANGES stop saves a cause; clean builder and APPROVED stops save none", async (t) => {
  for (const role of ["security-reviewer", "builder", "ux-reviewer"]) await t.test(role, (t) => {
    const p = storyProject(t, { template: tpls }); p.ok("add", "Cart é"); p.git("branch", "feature/a-1-cart");
    const head = p.git("rev-parse", "HEAD").trim(), trust = path.join(p.main, ".git", "trickster");
    const report = role === "builder" ? "DONE: built.\nProcesses left: none" : role === "ux-reviewer"
      ? `APPROVED: looks good.\nProcesses left: none\nverdict: APPROVED sha=${head}`
      : `CHANGES: fix this.\nsrc/cart.js:1 wrong total\nProcesses left: none\nverdict: CHANGES sha=${head}`;
    const send = (input) => spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/agents-status.js")], {
      cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true,
      timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
    const start = send({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/a-1-cart." } });
    assert.equal(start.status, 0, start.stderr);
    // #904: a clean builder stop has its green end check at the branch's head
    if (role === "builder") fs.appendFileSync(path.join(p.state, "runs.jsonl"), `${JSON.stringify({ kind: "check", branch: "feature/a-1-cart", sha: head, status: "green", story: "1", at: new Date().toISOString() })}\n`);
    const run = send(viaCommand(p, { hook_event_name: "SubagentStop", agent_type: role, agent_id: role, last_assistant_message: report })); // #884: the verdict line is the reviewer's command first
    assert.equal(run.status, 0, run.stderr);
    assert.equal(p.facts().filter((one) => one.kind === "agent-stopped").length, 1);
    assert.equal(records(trust).length, role === "security-reviewer" ? 1 : 0, "only the CHANGES stop saves a cause");
    if (role === "security-reviewer") assert.match(readRecord(trust, records(trust)[0]).reason, /CHANGES/);
  });
});
