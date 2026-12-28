// early: counts installed text and project commands
// Budgets that only go down (#661 step 1, docs/specs/structure.md value 2): counted, never timed. The rules on fixed
// values and a fixed fixture folder; the counts by running judged against the committed ceilings of this system
// (`.trickster-baselines/budgets.json`), which is how GitHub holds them. A system with no ceiling yet prints its numbers
// in one line and stays green. Every run is a child of its own temp project: never this repository's stories, the home
// folder, the installed plugin or a dashboard.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const audit = (...parts) => require(path.join(ROOT, "scripts", "audit", ...parts)); // inside each test: a missing module fails that test only
const COMMANDS = ["story show", "story list", "check", "bash hooks"];
const KINDS = ["programs", "files", "modules"];

const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "budgets é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  put(root, "agents/a.md", "---\nname: a\r\ndescription: bcd\n---\nbody that is not counted\n");
  put(root, "skills/s/SKILL.md", "---\nname: s\ndescription: tuv\n---\nmore body\n");
  put(root, "bin/x.js", "1\r\n2\r\n");
  put(root, "docs/not-installed.md", "x".repeat(500));
  return root;
}

// One pair of runs for the two tests below (each run starts about a dozen programs): the second with another home and an extra
// variable in this process, which the counted children must never see
let pair;
function runsTwice() {
  if (pair) return pair;
  const { measureRuns } = audit("budgets.js");
  const keep = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  const first = measureRuns();
  try {
    process.env.HOME = process.env.USERPROFILE = os.tmpdir();
    process.env.TRICKSTER_BUDGET_PROBE = "1";
    pair = [first, measureRuns()];
  } finally {
    Object.assign(process.env, keep);
    delete process.env.TRICKSTER_BUDGET_PROBE;
  }
  return pair;
}

test("text budgets: the names and descriptions of agents and skills, and the bytes of the installed folders, counted from files", (t) => {
  const root = fixture(t);
  const counts = audit("budgets.js").measureText(root);
  assert.equal(counts["sessionChars.descriptions"], "a".length + "bcd".length + "s".length + "tuv".length);
  const installed = ["---\nname: a\ndescription: bcd\n---\nbody that is not counted\n", "---\nname: s\ndescription: tuv\n---\nmore body\n", "1\n2\n"];
  assert.equal(counts.installedBytes, installed.reduce((sum, text) => sum + Buffer.byteLength(text), 0), "a Windows line end counts as a Unix one; docs/ is not installed");
  assert.deepEqual(audit("budgets.js").measureText(root), counts, "the same twice");
});

test("the installed folders are the ones `update` saves", () => {
  assert.deepEqual(audit("budgets.js").PARTS, audit("..", "install", "source.js").PARTS);
});

test("judge: a higher count is a problem naming both numbers; equal, lower, or no ceiling yet is not", () => {
  const { judge } = audit("budgets.js");
  const problems = judge({ "story list.programs": 7 }, { "story list.programs": 5 });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /story list\.programs/);
  assert.match(problems[0], /\b7\b/);
  assert.match(problems[0], /\b5\b/);
  assert.deepEqual(judge({ a: 5, b: 4, c: 99 }, { a: 5, b: 9 }), []);
});

test("slack: sizes and modules may go 5% over (rounded up); programs and files are exact; the failure text shows the allowed number", () => {
  const { judge, allowed } = audit("budgets.js");
  assert.equal(allowed("installedBytes", 1000), 1050);
  assert.equal(allowed("sessionChars.start", 21), 23, "rounded up");
  assert.equal(allowed("check.modules", 100), 105);
  assert.equal(allowed("check.programs", 45), 45);
  assert.equal(allowed("check.files", 11), 11);
  assert.deepEqual(judge({ "check.modules": 105, installedBytes: 1050 }, { "check.modules": 100, installedBytes: 1000 }), []);
  assert.equal(judge({ "check.programs": 46 }, { "check.programs": 45 }).length, 1, "one more program is red");
  assert.equal(judge({ "check.files": 12 }, { "check.files": 11 }).length, 1, "one more file is red");
  const [problem] = judge({ "check.modules": 106 }, { "check.modules": 100 });
  assert.match(problem, /\b106\b.*\b100\b.*\b105\b/, "the count, the ceiling and the allowed number");
});

test("the printed table shows the allowed number beside the ceiling", () => {
  const rows = audit("budgets.js").rowsOf({ "a.modules": 5, "a.programs": 2 }, { "a.modules": 100, "a.programs": 2 }, { a: 0.5 });
  assert.deepEqual(rows[0], ["budget", "now", "ceiling", "allowed", "seconds (not judged)"]);
  assert.deepEqual(rows[1], ["a.modules", "5", "100", "105", ""]);
  assert.deepEqual(rows[2], ["a.programs", "2", "2", "2", "0.5"]);
});

test("the sample's folder is replaced by a fixed word in both slash forms, so the length is the same on every computer", () => {
  const { scrubFolder } = audit("budget-runs.js");
  assert.equal(scrubFolder("a C:\\Temp\\x y\\p b C:/Temp/x y/p c", "C:\\Temp\\x y\\p"), "a <sample> b <sample> c");
});

test("next: a ceiling only goes down, and a budget without one is added", () => {
  assert.deepEqual(audit("budgets.js").next({ a: 3, b: 9, c: 1 }, { a: 5, b: 7 }), { a: 3, b: 7, c: 1 });
});

test("ceilings of a system: the text ones for every system, the counts by running for that system only", () => {
  const data = { text: { a: 1 }, runs: { win32: { b: 2 }, linux: { c: 3 } } };
  const { ceilingsOf } = audit("budgets.js");
  assert.deepEqual(ceilingsOf(data, "win32"), { a: 1, b: 2 });
  assert.deepEqual(ceilingsOf(data, "linux"), { a: 1, c: 3 });
  assert.deepEqual(ceilingsOf(data, "darwin"), { a: 1 });
});

test("doctor --audit: a project with budgets.json is judged on its text budgets, with both numbers; one without sees nothing", (t) => {
  const { audit: runAudit } = audit("run.js");
  const config = { runtime: { scanRoots: [] }, lanes: [], extensions: [] };
  const root = fixture(t);
  assert.deepEqual(runAudit(root, config).problems.filter((one) => /budget|sessionChars/.test(one)), []);
  put(root, ".trickster-baselines/budgets.json", JSON.stringify({ text: { "sessionChars.descriptions": 3, installedBytes: 1000000 } }));
  const problems = runAudit(root, config).problems.filter((one) => /sessionChars/.test(one));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /\b8\b/);
  assert.match(problems[0], /\b3\b/);
  assert.equal(runAudit(root, config).problems.filter((one) => /installedBytes/.test(one)).length, 0, "under its ceiling");
});

test("doctor --audit --update-baseline: lowers a text ceiling to today's number, never raises one", (t) => {
  const { audit: runAudit } = audit("run.js");
  const root = fixture(t);
  put(root, ".trickster-baselines/budgets.json", JSON.stringify({ text: { "sessionChars.descriptions": 3, installedBytes: 1000000 } }));
  assert.ok(runAudit(root, { runtime: { scanRoots: [] }, lanes: [], extensions: [] }, { update: true }).updated.includes("budgets"));
  const after = JSON.parse(fs.readFileSync(path.join(root, ".trickster-baselines", "budgets.json"), "utf8"));
  assert.equal(after.text["sessionChars.descriptions"], 3, "a higher count never raises it");
  assert.ok(after.text.installedBytes < 1000000, "a lower count lowers it");
});

test("counts by running: each command counted the same twice in a row, whatever this PC's home, environment or stories", () => {
  const [first, second] = runsTwice();
  // #825: a command may start no program at all (the git folder is read from disk); files and modules are never none
  for (const command of COMMANDS) for (const kind of KINDS) assert.ok(first.counts[`${command}.${kind}`] >= (kind === "programs" ? 0 : 1), `${command}.${kind} is counted`);
  assert.deepEqual(second.counts, first.counts);
  assert.ok(first.text["sessionChars.start"] > 0, "the session-start text is counted");
  assert.deepEqual(second.text, first.text);
  for (const command of COMMANDS) assert.equal(typeof first.seconds[command], "number", "seconds are printed beside, never judged");
});

test("the ceilings in git: no count of this system is above its ceiling; a system without one prints its numbers", () => {
  const { measureText, judge, ceilingsOf, SYSTEM } = audit("budgets.js");
  const data = require(path.join(ROOT, "scripts", "audit", "baseline.js")).read("budgets", ROOT);
  const ceilings = ceilingsOf(data, SYSTEM);
  assert.ok(data.text && data.text["sessionChars.descriptions"] > 0 && data.text["sessionChars.start"] > 0, "the text ceilings are committed");
  const counts = { ...measureText(ROOT), ...runsTwice()[0].text, ...runsTwice()[0].counts };
  assert.deepEqual(judge(counts, ceilings), []);
  if (!data.runs?.[SYSTEM]) process.stdout.write(`budgets ${SYSTEM}: ${JSON.stringify({ [SYSTEM]: runsTwice()[0].counts })}\n`);
});

test("the session-start count takes what the session reads, never the setup lines only the user sees", { timeout: 60000 }, () => {
  const { contextOf } = audit("budget-runs.js");
  assert.equal(contextOf(JSON.stringify({ systemMessage: "Missing tool x", hookSpecificOutput: { additionalContext: "# Workflow" } })), "# Workflow");
  assert.equal(contextOf(JSON.stringify({ systemMessage: "Setup: 3 to fix" })), "");
  assert.equal(contextOf("plain text"), "plain text", "a hook that prints no JSON: its text is what the session reads");
  assert.equal(contextOf(""), "");
});
