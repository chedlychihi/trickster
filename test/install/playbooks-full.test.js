// #1298 (docs/features/how-trickster-learns.md, Test plan, journey full and the fullPlaybooks rules): a playbook over its size limit is
// named at session start and by doctor. The rules are driven through doctor: the spec leaves fullPlaybooks' return shape open.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT } = require("../helpers/project");

const TEAM = "docs/rules/team-playbook.md";
const OWNER = "docs/rules/owner-playbook.md";
const T = { timeout: 300000 };
const node = (cwd, script, args, extra = {}) => spawnSync(process.execPath, [path.join(ROOT, script), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, ...extra });
const doctor = (p) => node(p.main, "bin/trickster.js", ["doctor"]).stdout;
function start(p, input = {}) {
  const run = node(p.main, "scripts/hooks/welcome.js", [], { input: JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
}
const setup = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, ...extra }) });
const work = (docs) => ({ work: { profiles: { normal: { docs } } } });
const write = (p, file, text) => {
  fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true });
  fs.writeFileSync(path.join(p.main, file), text);
};
/** exactly `bytes` ASCII bytes with Unix line ends; `head` is counted */
const sized = (bytes, head = "# Playbook\n") => {
  const body = `- ${"x".repeat(17)}\n`.repeat(Math.ceil((bytes - head.length) / 20));
  return head + body.slice(0, bytes - head.length - 1) + "\n";
};
const sorted = (bytes) => sized(bytes, "# Playbook\n<!-- sorted 2026-12-24: 8.0 KB -->\n");
const full = (who, file) => new RegExp(`${who} playbook is full \\([\\d.]+ KB, limit \\d+ KB\\): ${file.replace(/\./g, "\\.")}`);
const TEAM_FULL = full("Team", TEAM);

test("session start and doctor name a full team and owner playbook with both sizes and change neither file", T, (t) => {
  const p = setup(t);
  write(p, TEAM, sized(8192));
  write(p, OWNER, sized(8192));
  const before = [TEAM, OWNER].map((file) => fs.readFileSync(path.join(p.main, file)));
  const session = start(p), report = doctor(p);
  for (const text of [session, report]) {
    assert.match(text, /Team playbook is full \(8(\.0)? KB, limit 6 KB\): docs\/rules\/team-playbook\.md: offer the clean-up.*rule:playbook-homes.*nothing moves without a yes/);
    assert.match(text, full("Owner", OWNER));
  }
  assert.match(report, /^note: Team playbook is full/m);
  assert.deepEqual([TEAM, OWNER].map((file) => fs.readFileSync(path.join(p.main, file))), before);
});

test("a clone that is not the owner's is told of the team playbook only", T, (t) => {
  const p = setup(t, { project: { name: "x", owner: "nobody-é-1298" } });
  write(p, TEAM, sized(8192));
  write(p, OWNER, sized(8192));
  for (const text of [start(p), doctor(p)]) {
    assert.match(text, TEAM_FULL);
    assert.doesNotMatch(text, /Owner playbook is full/);
  }
});

test("full means over the limit, and over the recorded size plus 1 KB once sorted", T, (t) => {
  const p = setup(t);
  const says = (content) => { write(p, TEAM, content); return TEAM_FULL.test(doctor(p)); };
  assert.equal(says(sized(6145)), true, "one byte over the limit");
  assert.equal(says(sized(6144)), false, "at the limit");
  assert.equal(says(sized(6100).replace(/\n/g, "\r\n")), false, "CRLF is counted as LF");
  assert.equal(says(sorted(9216)), false, "sorted, 1 KB over its recorded size");
  assert.equal(says(sorted(9217)), true, "sorted, more than 1 KB over its recorded size");
});

test("a missing or refused playbook is never called full and hides no other playbook's line", T, (t) => {
  const p = setup(t, { playbook: { team: "../outside é/team.md", owner: OWNER } });
  write(p, OWNER, sized(8192));
  const report = doctor(p);
  assert.match(report, full("Owner", OWNER));
  assert.doesNotMatch(report, /Team playbook is full/);
  assert.match(report, /Playbook path refused/);
  fs.rmSync(path.join(p.main, OWNER));
  assert.doesNotMatch(doctor(p), /playbook is full/);
});

test("the limit is docs.sizes.rule, and docs.growth off says nothing", T, (t) => {
  const p = setup(t, work({ sizes: { rule: 10 } }));
  write(p, TEAM, sized(8192));
  assert.doesNotMatch(doctor(p), /playbook is full/);
  write(p, TEAM, sized(11000));
  assert.match(doctor(p), /Team playbook is full \([\d.]+ KB, limit 10 KB\)/);
  write(p, "trickster.config.json", minimalConfig({ project: { name: "x", owner: "t" }, ...work({ growth: "off" }) }));
  for (const text of [start(p), doctor(p)]) assert.doesNotMatch(text, /playbook is full/);
});

test("session start says nothing of a full playbook after a compact, in Away or in a night run", T, (t) => {
  const p = setup(t);
  write(p, TEAM, sized(8192));
  assert.match(start(p), TEAM_FULL);
  assert.doesNotMatch(start(p, { source: "compact" }), /playbook is full/);
  p.git("config", "trickster.mode", "away"); // the throwaway project's own clone settings
  assert.doesNotMatch(start(p), /playbook is full/, "Away");
  p.git("config", "--unset", "trickster.mode");
  const end = new Date(Date.now() + 2 * 3600 * 1000);
  const value = `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
  write(p, ".git/trickster/switches.json", JSON.stringify({ nightRun: { value, at: new Date().toISOString(), by: "owner" } }));
  assert.doesNotMatch(start(p), /playbook is full/, "night run");
});
