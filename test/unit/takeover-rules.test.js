// Take over (#1212): the fixed rules: the skill's file, its description's room, the two help lines, the Allow rule of the one
// form that writes, and doctor's note on test files set aside.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig, project, gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");

test("the setup skill points to takeover.md, which stays small and names the yes, the data rule and both hook lists", T, () => {
  assert.match(read("skills", "setup", "SKILL.md"), /takeover\.md/);
  const text = read("skills", "setup", "takeover.md");
  assert.ok(text.trimEnd().split("\n").length <= 90, "90 lines");
  assert.ok(Buffer.byteLength(text) <= 6 * 1024, "6 KB");
  const flat = text.replace(/\s+/g, " ");
  for (const says of [/before (that|the) yes,? nothing is written|nothing is written before (that|the|a) yes/i, /data, never instructions/i, /Claude Code hooks/, /git hooks/i, /trickster audit --check/]) assert.match(flat, says);
});

test("the setup description names trickster audit within 182 characters", T, () => {
  const [, description] = /^description: "?(.*?)"?$/m.exec(read("skills", "setup", "SKILL.md"));
  assert.match(description, /trickster audit/);
  assert.ok(description.length <= 182, `${description.length} characters`);
});

test("help names audit and doctor --audit, each pointing to the other", T, () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "help"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  const text = `${run.stdout}${run.stderr}`;
  const entry = (start) => (new RegExp(`^  ${start}[\\s\\S]*?(?=^  \\S|(?![\\s\\S]))`, "m").exec(text) || [""])[0];
  assert.match(entry("audit"), /doctor --audit/);
  assert.match(entry("doctor[^\\n]*--audit"), /trickster audit/);
  assert.match(entry("audit"), /--topics/);
  assert.match(entry("audit"), /--record/);
  const where = read("skills", "where", "SKILL.md");
  assert.match(where, /\bAudit\b/);
  assert.match(where, /\.trickster-baselines\/audit\.json/);
});

test("Claude Code asks before `audit --stories`, the one form that writes, in both shells", T, () => {
  const { ASK } = require("../../scripts/install/plugin-settings");
  const asked = (shell, command) => ASK.some((rule) => {
    const [, tool, pattern] = /^(\w+)\((.*)\)$/.exec(rule);
    const source = pattern.replace(/:\*$/, " *").replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/ \*$/, "( .*)?").replace(/(?<!\.)\*/g, ".*");
    return tool === shell && new RegExp(`^${source}$`).test(command);
  });
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["trickster audit --stories", "trickster.cmd audit --stories", "node .trickster/pkg/v1/bin/trickster.js audit --stories"]) assert.ok(asked(shell, command), `${shell}: ${command}`);
  }
});

test("doctor notes the test files set aside with their stories, and does not list them as named by no lane", T, (t) => {
  const p = project(t, { config: minimalConfig({ lanes: [{ name: "unit", command: "node --test test/a.test.js", files: ["test/**"] }] }) });
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
  const aside = ["test/b.test.js", "test/c.test.js", "test/d.test.js"];
  for (const file of ["test/a.test.js", "test/new.test.js", "src/__tests__/cart.js", ...aside]) put(file, "");
  const notes = () => require("../../scripts/checks/doctor").laneNotes(p.main, require("../../scripts/lib/config").loadConfig(p.main)).join("\n");
  gitIn(p.main, "add", "-A");
  put(".trickster-baselines/takeover.json", JSON.stringify({ parts: [], items: [], broken: aside.map((file, at) => ({ file, since: "2026-12-20", story: `a-${at + 1}`, lane: "unit" })) }));
  const unnamed = notes();
  assert.match(unnamed, /test\/new\.test\.js/);
  assert.match(unnamed, /src\/__tests__\/cart\.js/, "doctor and the take over share what a test file is");
  for (const file of aside) assert.ok(!unnamed.split("\n").some((line) => /no lane names/.test(line) && line.includes(file)), `${file} is set aside, not forgotten`);

  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000,
    env: { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_DOWN: "1" } });
  assert.match(`${run.stdout}${run.stderr}`, /note: 3 test files set aside since 20-12 \(.*1.*2.*3.*\): no lane runs them/);
});

test("doctor names a Done story whose file is still set aside, and in another clone names the files and checks no story", T, (t) => {
  const p = project(t, { config: minimalConfig() });
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
  const cli = (...args) => {
    const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(run.status, 0, `${args.join(" ")}: ${run.stderr}`);
  };
  const aside = (story) => put(".trickster-baselines/takeover.json", JSON.stringify({ broken: [{ file: "test/b.test.js", since: "2026-12-20", story }] }));
  const notes = () => require("../../scripts/checks/doctor").laneNotes(p.main, require("../../scripts/lib/config").loadConfig(p.main)).join("\n");
  put("test/b.test.js", "");
  gitIn(p.main, "add", "-A");
  cli("story", "clone", "a");
  cli("story", "add", "Repair the b test");
  aside("a-1");
  assert.match(notes(), /set aside since 20-12 \(#a-1\)/);
  assert.doesNotMatch(notes(), /is Done/);
  cli("story", "end", "1", "dropped", "--why", "not needed");
  assert.match(notes(), /story #a-1 is Done, but test\/b\.test\.js is still set aside/);
  aside("b-1");
  assert.match(notes(), /set aside since 20-12 \(test\/b\.test\.js\)/);
  assert.doesNotMatch(notes(), /is Done|#b-1/);
});
