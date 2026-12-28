// #1282 Part A, journey early-tests: a test file marked `early:` in its first 5
// lines runs on this PC before the push (the builder's end check and ship). A small project of its own: two test files and a
// lane approved to run test files. The marked test appends to .trickster-count-early, so a run is counted, never timed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { count, put, command } = require("../helpers/lanes");
const { gitIn, ROOT, templateSet } = require("../helpers/project");
const { keys } = require("../../scripts/lanes/approval");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const T = { timeout: 240000 };
const FILE = "test/unit/notes.test.js", OK = "test/unit/ok.test.js";
const RUNNER = `node --test --test-timeout=60000 ${OK}`;
const counting = "require('node:fs').appendFileSync('.trickster-count-early', 'run\\n');";
/** red when notes.txt says bad */
const NOTES = (mark = "// early: reads the project's notes\n") => `${mark}const test = require("node:test");
const fs = require("node:fs");
test("the notes stay good", () => {
  ${counting}
  if (fs.existsSync("notes.txt") && fs.readFileSync("notes.txt", "utf8").includes("bad")) throw new Error("bad notes");
});
`;
const HANG = `// early: reads the project
const test = require("node:test");
const HELD = 1e9;
test("never ends", () => new Promise(() => setInterval(() => {}, HELD)));
`;
const STOP = /early: test\/unit\/notes\.test\.js "the notes stay good"/;
const NOTE = /early: not finished here, GitHub runs them/;

/** story #1 on feature/x; `base`: files main has; `approved`: the runner lane is approved in this clone */
function project(t, { base = { [FILE]: NOTES() }, approved = true, on = "pc" } = {}) {
  const lanes = ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`] }));
  lanes.push({ name: "unit", command: RUNNER, files: ["test/**"] });
  const p = parallel(t, { template: templates, lanes, fallbackLane: "B", lint: { maxLines: 40 },
    prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] }, // no lane runs at the end check: only the early tests
    work: { profiles: { normal: { builderCheck: on === "github" ? "touched" : "none", builderCheckOn: on } } } });
  const all = lanes.slice(0, approved ? 3 : 2).flatMap((lane) => keys(lane.command));
  put(p.trust, "approvals.json", JSON.stringify(Object.fromEntries(all.map((key) => [key, true]))));
  delete p.env.NODE_TEST_CONTEXT; // or the project's `node --test` reports to this run and always exits 0
  p.env.TRICKSTER_AGENT = "";
  for (const [file, text] of Object.entries({ [OK]: "require('node:test')('fine', () => {});\n", ...base })) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "base: tests");
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  p.story({ files: ["notes.txt", "B/only.txt", FILE], branch: "feature/x", tree: false });
  p.check = () => { const done = p.run("check", ["--no-post", "--story", "1"]); return { status: done.status, out: p.say(done) }; };
  p.ship = () => { const done = p.run("ship", p.args); return { status: done.status, out: p.say(done) }; };
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "--format=%(objectname)", "refs/heads/feature/x").trim();
  p.ran = () => count(p, "early");
  return p;
}

test("a red marked test stops the end check and the ship, naming the test and its fix; green goes on and the same commit does not run it again", T, (t) => {
  const p = project(t);
  p.commit("notes.txt", "bad\n");
  const red = p.check();
  assert.equal(red.status, 1, red.out);
  assert.match(red.out, STOP);
  assert.match(red.out, /fix: trickster tests run test\/unit\/notes\.test\.js/);
  const stopped = p.ship();
  assert.notEqual(stopped.status, 0, stopped.out);
  assert.match(stopped.out, STOP);
  assert.equal(p.pushed(), "", "nothing red is pushed");
  p.commit("notes.txt", "good\n");
  const green = p.check();
  assert.equal(green.status, 0, green.out);
  const runs = p.ran();
  const shipped = p.ship();
  assert.equal(shipped.status, 0, shipped.out);
  assert.equal(p.ran(), runs, "once per commit");
});

test("a ship with no end check at the head runs the marked test itself", T, (t) => {
  const p = project(t);
  p.commit("notes.txt", "good\n");
  const run = p.ship();
  assert.equal(run.status, 0, run.out);
  assert.equal(p.ran(), 1);
});

test("a mark below the first 5 lines, or taken out, is no mark: the red test is not run and the check goes on", T, (t) => {
  const p = project(t);
  p.commit(FILE, NOTES(`${"//\n".repeat(5)}// early: too far down\n`));
  p.commit("notes.txt", "bad\n");
  const low = p.check();
  assert.equal(low.status, 0, low.out);
  assert.equal(p.ran(), 0);
  assert.doesNotMatch(low.out, /early:/);
  p.commit(FILE, NOTES());
  const marked = p.check();
  assert.equal(marked.status, 1, `the same file with its mark stops: ${marked.out}`);
  p.commit(FILE, NOTES(""));
  const gone = p.check();
  assert.equal(gone.status, 0, gone.out);
});

test("a marked test that is red on the base too is a note and stops nothing", T, (t) => {
  const p = project(t, { base: { [FILE]: NOTES(), "notes.txt": "bad\n" } });
  p.commit("B/only.txt", "changed\n");
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /early:.*base|base.*early:/i);
});

test("on the GitHub check route the marked test still runs here, and red is never pushed", T, (t) => {
  const p = project(t, { on: "github" });
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }) };
  p.commit("notes.txt", "bad\n");
  const run = p.check();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, STOP);
  assert.equal(p.pushed(), "");
});

test("a marked test that does not finish in its minute is a note, not a stop", T, (t) => {
  const p = project(t, { base: { "test/unit/hang.test.js": HANG } });
  // the lane's one-minute limit, shortened in the lane's worker only (it gets a scrubbed environment: the preload is put on its
  // command line by the runner's process), so every other timer keeps its time
  const preload = path.join(p.dir, "short minute.js");
  fs.writeFileSync(preload, `const cp = require("node:child_process"), spawn = cp.spawn;
cp.spawn = (command, args, ...rest) => spawn(command, /worker\\.js$/.test(args?.[0]) ? ["--require", __filename, ...args] : args, ...rest);
if (/worker\\.js$/.test(process.argv[1] || "")) { const timer = global.setTimeout; global.setTimeout = (fn, ms, ...args) => timer(fn, ms === 60000 ? 3000 : ms, ...args); }
`);
  p.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --require ${JSON.stringify(preload.replace(/\\/g, "/"))}`.trim();
  p.commit("B/only.txt", "changed\n");
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, NOTE);
});

test("no approved runner for test files: the note, and the check goes on", T, (t) => {
  const p = project(t, { approved: false });
  p.commit("notes.txt", "bad\n");
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, NOTE);
  assert.equal(p.ran(), 0);
});

test("the thirteen project-wide tests carry a reason in an early comment in their first five lines", { timeout: 120000 }, () => {
  const lanes = {
    unit: ["budgets", "lane-folders", "workflow-map", "docs-neutral", "lanes-fixture-cleanup", "helper-reach", "git-starts-rules"],
    docs: ["phase4b-docs", "phase4b-docs-targets", "phase1-neutral", "fewer-tokens"],
    lib: ["story-outside-writers"],
    install: ["slim-package"],
  };
  for (const [lane, names] of Object.entries(lanes)) for (const name of names) {
    const file = `test/${lane}/${name}.test.js`;
    assert.match(fs.readFileSync(path.join(ROOT, file), "utf8").split(/\r?\n/).slice(0, 5).join("\n"), /^\s*\/\/ early:\s*\S.+/m, file);
  }
});

test("a new commit after bringing in changed base files runs early tests again", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.commit("notes.txt", "good\n");
  assert.equal(p.check().status, 0);
  const before = p.ran();
  p.git("checkout", "main");
  put(p.main, ".github/base-note.txt", "changed base\n"); // a .github file on the base forces the merge-in
  p.git("add", ".github/base-note.txt"); p.git("commit", "-qm", "base changes"); p.git("push", "-q", "origin", "main");
  const shipped = p.ship();
  assert.equal(shipped.status, 0, shipped.out);
  assert.ok(p.ran() > before);
});

test("a base run that did not finish is no answer: the base is run again, and main's own red still stops nothing", { timeout: 120000 }, (t) => {
  const p = project(t, { base: { [FILE]: NOTES(), "notes.txt": "bad\n" } });
  p.commit("B/only.txt", "changed\n");
  const sha = gitIn(p.wt, "rev-parse", "origin/main").trim();
  put(p.state, "runs.jsonl", `${JSON.stringify({ kind: "early-base", sha, status: "stopped", files: [FILE], failures: [], at: new Date().toISOString() })}\n`);
  const run = p.check();
  assert.equal(run.status, 0, run.out);
});

test("a red is not kept for its commit: the next check runs the marked tests again", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.commit("notes.txt", "bad\n");
  assert.equal(p.check().status, 1);
  const runs = p.ran();
  assert.equal(p.check().status, 1);
  assert.ok(p.ran() > runs);
});
