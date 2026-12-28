// #1190 (docs/features/how-trickster-learns.md, journey roles-due; docs/features/how-trickster-learns.md "Value 1"): the view's one "Due:"
// line, read from retros/, runs.jsonl, the facts and the running agents' list. Records are written by hand with past dates.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { saveCopy, dashboardStartOff } = require("../helpers/project");
const { simplify, story, ROOT } = require("../helpers/simplify");
const { learnProject, conversation } = require("../helpers/learn");

const HOUR = 3600000;
const DAY = 24 * HOUR;
const OWNER = { project: { name: "x", owner: "t" } }; // the fixture's git user.name is t
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const two = (n) => String(n).padStart(2, "0");
const dayOf = (ms) => { const d = new Date(Date.now() - ms); return `${two(d.getDate())}-${two(d.getMonth() + 1)}`; };
const fileDay = (ms) => { const d = new Date(Date.now() - ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

const RETRO = (report, run) => `Due: retro (last report: ${report}; last run: ${run}): start trickster:retro, skill retro`;
const DOCS = (run) => `Due: docs check (last run: ${run}): start trickster:docs-checker, weekly pass`;
const LEARN = (last) => `Due: learn (last: ${last}): trickster story learn, then trickster:prompt-reader`;

const fact = (age, kind, data = {}) => ({ ts: ago(age), story: kind === "merged" ? "1" : null, kind, by: "claude", data });
const learned = (age) => fact(age, "learned", { pack: "p", windows: 1, counts: {} });

/** The clone's records, whole: first record, retro report, agent runs [role, age], more facts, running agents */
function records(p, { first = 40 * DAY, report = null, runs = [], facts = [learned(HOUR)], running = [] } = {}) {
  const lines = (rows) => rows.map((row) => `${JSON.stringify(row)}\n`).join("");
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), lines([fact(first, "profile-set"), ...facts]));
  fs.writeFileSync(path.join(p.state, "runs.jsonl"), lines(runs.map(([role, age]) => ({ kind: "agent", role, story: null, at: ago(age), outcome: "DONE" }))));
  fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify(running.map((role, n) => ({ role, job: role, since: ago(60000), doingAt: ago(1000), agentId: `a${n}` }))));
  const retros = path.join(p.state, "retros");
  fs.rmSync(retros, { recursive: true, force: true, maxRetries: 5 });
  if (report !== null) {
    fs.mkdirSync(retros, { recursive: true });
    fs.writeFileSync(path.join(retros, `${fileDay(report)}.json`), JSON.stringify({ date: fileDay(report), findings: [], picks: [] }));
  }
}

const view = (p) => p.ok("status", "--no-file");
const due = (p) => view(p).split("\n").filter((line) => line.startsWith("Due:"));

test("the retro line names the last report and the last run, and asks GitHub nothing", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  const marker = path.join(p.dir, "gh called.txt");
  const gh = path.join(p.dir, "gh marker é.js");
  fs.writeFileSync(gh, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "x"); process.exit(1);\n`);
  p.env.TRICKSTER_GH = gh;
  records(p, { runs: [["retro", 8 * DAY]] });
  assert.deepEqual(due(p), [RETRO("never", dayOf(8 * DAY))]);
  records(p);
  assert.deepEqual(due(p), [RETRO("never", "none in 30 days")]);
  assert.ok(!fs.existsSync(marker), "the view called gh");
});

test("the retro line comes after 7 days without a report, on the owner's clone only, never in a young clone", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  records(p, { report: 8 * DAY });
  assert.deepEqual(due(p), [RETRO(dayOf(8 * DAY), "none in 30 days")]);
  records(p, { report: 0 });
  assert.deepEqual(due(p), [], "a report from today");
  records(p, { first: 2 * DAY });
  assert.deepEqual(due(p), [], "the first record is younger than the period");
  records(p);
  p.git("config", "user.name", "someone else");
  assert.deepEqual(due(p), [], "not the owner's clone");
  const anyone = simplify(t, { project: { name: "x" } });
  records(anyone);
  assert.deepEqual(due(anyone), [RETRO("never", "none in 30 days")], "without project.owner every clone counts");
});

test("one try a day: a run or a running role silences its row and the next due row takes its place", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  const facts = [learned(HOUR), fact(2 * DAY, "merged", { pr: 1 })];
  const docs = ["docs-checker", 8 * DAY];
  records(p, { runs: [docs, ["retro", HOUR]], facts });
  assert.deepEqual(due(p), [DOCS(dayOf(8 * DAY))], "the retro ran an hour ago without a report");
  records(p, { runs: [docs], running: ["retro"], facts });
  assert.deepEqual(due(p), [DOCS(dayOf(8 * DAY))], "a running retro counts too");
  records(p, { runs: [docs, ["retro", 25 * HOUR]], facts });
  assert.deepEqual(due(p), [RETRO("never", dayOf(25 * HOUR))], "a day later it is back, with that run's day");
});

test("the docs line needs a merge since its last run", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  const runs = [["docs-checker", 8 * DAY]];
  records(p, { report: 0, runs, facts: [learned(HOUR), fact(2 * DAY, "merged", { pr: 1 })] });
  assert.deepEqual(due(p), [DOCS(dayOf(8 * DAY))]);
  records(p, { report: 0, runs });
  assert.deepEqual(due(p), [], "no merge");
  records(p, { report: 0, runs, facts: [learned(HOUR), fact(10 * DAY, "merged", { pr: 1 })] });
  assert.deepEqual(due(p), [], "the merge is older than the last run");
});

test("one line at most, the longest overdue first, after the status line's own lines", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  p.seed([story(1)], { batch: { name: "Night é", goal: "Ship", ids: [1], at: ago(HOUR) } });
  records(p, { report: 9 * DAY, runs: [["docs-checker", 20 * DAY]], facts: [learned(HOUR), fact(2 * DAY, "merged", { pr: 1 })] });
  const text = view(p);
  assert.deepEqual(text.split("\n").filter((line) => line.startsWith("Due:")), [DOCS(dayOf(20 * DAY))], text);
  assert.ok(text.includes("Line: ") && text.indexOf("Due:") > text.indexOf("Line: "), text);
});

test("the learn line comes after a day without a learned fact, and not with learn off", { timeout: 120000 }, (t) => {
  const facts = [learned(3 * DAY)];
  const p = simplify(t, OWNER);
  records(p, { report: 0, facts });
  assert.deepEqual(due(p), [LEARN(dayOf(3 * DAY))]);
  const off = simplify(t, { ...OWNER, learn: { enabled: false } });
  records(off, { report: 0, facts });
  assert.deepEqual(due(off), []);
});

test("every end of story learn is a try: silent for a day, and unanswered messages are read again", { timeout: 120000 }, (t) => {
  const p = learnProject(t);
  p.ok("add", "Seed é");
  const turns = (start) => conversation(["is it running? KEEPME"], { start }).lines;
  const tried = () => p.facts().filter((one) => one.kind === "learn-tried");
  /** one run of `story learn` in a clone where the line stands; the line is gone after it */
  const attempt = (args, name) => {
    records(p, { report: 0, facts: [learned(3 * DAY)] });
    assert.deepEqual(due(p), [LEARN(dayOf(3 * DAY))], `${name}: the line stands before`);
    const done = p.learn(args);
    assert.equal(done.status, 0, done.stderr);
    assert.deepEqual(tried().map((one) => one.story ?? null), [null], `${name}: one storyless learn-tried`);
    assert.deepEqual(due(p), [], `${name}: silent`);
  };
  attempt([], "no transcript");
  attempt(["--transcript", p.write("old.jsonl", turns(Date.now() - 4 * DAY))], "nothing new");
  const lines = turns(Date.now() - 3 * HOUR);
  const file = p.write("new.jsonl", lines);
  attempt(["--transcript", file], "a pack");
  // the try is a day old: the line is back, and the next run still holds the message nobody answered. A second copy of
  // the try lies between the window's first turn and its prompt: the pack's facts leave it out
  const old = p.facts().map((one) => (one.kind === "learn-tried" ? { ...one, ts: ago(25 * HOUR) } : one));
  const inside = { ...tried()[0], ts: new Date(Date.parse(JSON.parse(lines[0]).timestamp) + 30000).toISOString() };
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), [...old, inside].map((one) => `${JSON.stringify(one)}\n`).join(""));
  const again = p.learn(["--transcript", file]);
  assert.equal(again.status, 0, again.stderr);
  const pack = JSON.parse(fs.readFileSync(again.stdout.trim(), "utf8"));
  assert.match(pack.windows[0].prompt, /KEEPME/);
  assert.ok(pack.windows.every((window) => window.facts.every((one) => one.kind !== "learn-tried")), "learn-tried is no fact of the pack");
});

test("story retro due is gone: the usage line, exit 1", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  const done = p.run("retro", "due");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /Usage: trickster story retro/);
  assert.doesNotMatch(done.stderr, /\bdue\b/);
});

test("the session start shows the line also when the orchestrate probe times out", { timeout: 120000 }, (t) => {
  const p = simplify(t, OWNER);
  saveCopy(p.main);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  records(p);
  const preload = path.join(p.dir, "preload é.js");
  fs.writeFileSync(preload, `if (process.argv.includes("orchestrate")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);\n`);
  const done = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000, input: JSON.stringify({ cwd: p.main, hook_event_name: "SessionStart", source: "startup" }),
    env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, CLAUDE_CONFIG_DIR: path.join(p.dir, "claude home é"), TRICKSTER_LOAD_FACTOR: "1", NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${preload.replace(/\\/g, "/")}"` },
  });
  assert.equal(done.status, 0, done.stderr);
  const context = JSON.parse(done.stdout).hookSpecificOutput.additionalContext;
  assert.ok(context.split("\n").includes(RETRO("never", "none in 30 days")), context);
});
