// Shared by test/lib/test-health*.test.js (#704, docs/specs/test-health.md): lane projects, the history records found in
// the trust folder (whatever the file is called), the punch list story, the check's finding lines.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, seed, check, put, command } = require("./lanes");
const { ROOT, gitIn } = require("./project");

const TITLE = "Punch list: tests";
const REPORT = "reports/t.xml";
const A = "test/a.test.js", B = "test/b.test.js";

// The fake runner: what it reports is in an ignored file, so changing it never changes the content fingerprint
const RUNNER = `const fs = require("node:fs");
const plan = JSON.parse(fs.readFileSync(".trickster-count-plan", "utf8"));
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const attr = (name, value) => (value === undefined ? "" : " " + name + '="' + esc(value) + '"');
const one = (c) => "<testcase" + attr("name", c.name || "works") + attr("classname", c.classname) + attr("file", c.file) + attr("time", c.time ?? 1)
  + (c.fail ? '><failure message="boom">boom</failure></testcase>' : "/>");
let text = plan.raw ?? (plan.cases && '<?xml version="1.0"?>\\n<testsuites><testsuite name="s">' + plan.cases.map(one).join("") + "</testsuite></testsuites>\\n");
if (plan.padMb) text = text.replace("</testsuites>", "<!--" + "x".repeat(plan.padMb * 1024 * 1024) + "--></testsuites>");
if (plan.touch) fs.writeFileSync(plan.touch, String(Date.now()));
if (text) { fs.mkdirSync("reports", { recursive: true }); fs.writeFileSync("reports/t.xml", text); }
process.exitCode = (plan.cases || []).some((c) => c.fail) ? 1 : 0;`;

function commit(p, files, message = "change") {
  for (const [name, text] of Object.entries(files)) put(p.wt, name, text);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", message);
}

function lanesProject(t, lane, files, extra) {
  const p = fixture(t, { lanes: [lane], fallbackLane: lane.name, ...extra });
  commit(p, { ".gitignore": ".trickster/\n.trickster-count-*\nreports\n", ...files }, "test health fixture");
  p.git("reset", "--hard", "feature/x");
  seed(p, [lane.command]);
  p.lane = lane;
  return p;
}

/** A lane "J" whose fake runner writes the JUnit report named by `junit` */
function junitProject(t, { tests, junit = REPORT, cache = false } = {}) {
  const lane = { name: "J", command: command("report.js"), files: ["test/**"], cache, junit };
  return lanesProject(t, lane, { "report.js": RUNNER, [A]: "// a\n", [B]: "// b\n" }, tests ? { tests } : {});
}

/** One check with the fake runner told what to report (`--lane J` unless args say otherwise) */
function report(p, plan, { args = ["--lane", "J"], env } = {}) {
  put(p.wt, ".trickster-count-plan", JSON.stringify(plan));
  return check(p, args, env ? { env: { ...process.env, ...env } } : {});
}

const slow = (file = A, time = 150) => ({ cases: [{ file, time }] });
const fails = (file = A) => ({ cases: [{ file, fail: true }] });
const passes = (file = A) => ({ cases: [{ file }] });

const output = (run) => `${run.stdout}${run.stderr}`;
const green = (run) => { assert.equal(run.status, 0, output(run)); return run; };
const red = (run) => { assert.equal(run.status, 1, output(run)); return run; };
const lines = (run, pattern) => output(run).split(/\r?\n/).filter((line) => pattern.test(line));
/** The check's lines naming `file` as `kind` (flaky or slow; "Slowest:" is neither) */
const finding = (run, file, kind) => lines(run, new RegExp(`\\b${kind}\\b`, "i")).filter((line) => line.includes(file));

/** Every history record ({ ms, ok, fingerprint, system }) of any JSON file in the trust folder, with where it was found */
function history(p) {
  const found = [];
  const walk = (value, keys, file) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.ok === "boolean" && typeof value.fingerprint === "string") found.push({ ...value, keys: [...keys, value.file], source: file });
    for (const [key, one] of Object.entries(value)) walk(one, [...keys, key], file);
  };
  for (const name of fs.readdirSync(p.trust, { recursive: true })) {
    const file = path.join(p.trust, String(name));
    if (!file.endsWith(".json")) continue;
    let data;
    try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch { continue; } // not ours to judge
    walk(data, [], file);
  }
  return found;
}
const records = (p, name) => history(p).filter((one) => one.keys.includes(name));

const items = (p) => require("../../scripts/story/store").openStore(p.main).read().items;
const punchLists = (p) => items(p).filter((item) => item.title === TITLE);
const punch = (p) => { const all = punchLists(p); assert.equal(all.length, 1, `one "${TITLE}": ${JSON.stringify(all)}`); return all[0]; };
const stepsFor = (item, file) => (item.steps || []).filter((step) => `${step.text} ${step.details || ""}`.includes(file));
/** Everything the clone's story files say */
const storyText = (p) => ["stories.json", "facts.jsonl"].map((name) => path.join(p.state, name))
  .filter((file) => fs.existsSync(file)).map((file) => fs.readFileSync(file, "utf8")).join("\n");

const story = (p, ...args) => {
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(run.status, 0, `story ${args.join(" ")}: ${run.stderr}`);
};

/** The story marked done in the store, whatever Done-when lines it has */
function close(p, id) {
  const store = require("../../scripts/story/store").openStore(p.main);
  const resolution = require("../../scripts/story/management").resolution("done", {}, "you", Date.now());
  const done = store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === id ? { ...item, resolution } : item)) } }));
  assert.ok(!done.error, done.error);
  assert.equal(items(p).find((item) => item.id === id).stage, "done");
}

module.exports = { close, TITLE, REPORT, A, B, commit, lanesProject, junitProject, report, slow, fails, passes, output, green, red, lines, finding,
  history, records, items, punchLists, punch, stepsFor, storyText, story };
