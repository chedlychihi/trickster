const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { fixture, seed, check, count, put, read } = require("../helpers/lanes");
const lanes = (name) => require(`../../scripts/lanes/${name}`);

test("only A's changed files run A; an uncovered file selects the fallback", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A/input.txt", "two");
  let run = check(p);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(count(p, "A"), 1); assert.equal(count(p, "B"), 0);
  assert.match(run.stdout, /A: green.*\d+\.\d+s/);
  gitIn(p.wt, "restore", "A/input.txt");
  put(p.wt, "uncovered.txt", "new");
  run = check(p);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(count(p, "A"), 1); assert.equal(count(p, "B"), 1);
});

test("a green cache uses content, includes untracked files, and --all bypasses every cache", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A/input.txt", "two");
  assert.equal(check(p).status, 0);
  const cached = check(p);
  assert.equal(cached.status, 0, cached.stderr);
  assert.match(cached.stdout, /A: skipped cached/); assert.equal(count(p, "A"), 1);
  put(p.wt, "A/new.txt", "three");
  assert.equal(check(p).status, 0); assert.equal(count(p, "A"), 2);
  for (let n = 0; n < 2; n += 1) {
    const run = check(p, ["--all"]);
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /A: green/); assert.match(run.stdout, /B: green/);
  }
  assert.equal(count(p, "A"), 4); assert.equal(count(p, "B"), 2);
  assert.ok(fs.existsSync(path.join(p.trust, "lane-cache.json")));
});

test("--lane selects one named lane, refuses unknown names and approval flags", (t) => {
  const p = fixture(t); seed(p);
  assert.equal(check(p, ["--lane", "B"]).status, 0);
  assert.equal(count(p, "A"), 0); assert.equal(count(p, "B"), 1);
  for (const args of [["--lane", "missing"], ["--lane"], ["--approve"], ["--yes"]]) {
    assert.equal(check(p, args).status, 1, args.join(" "));
  }
});

test("a red lane stays red after one run (no retry), with failCount and timings", async (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "flaky.js", `const fs = require('node:fs'); const file = '.trickster-count-flaky';
    const n = fs.existsSync(file) ? +fs.readFileSync(file) : 0; fs.writeFileSync(file, String(n + 1));
    console.log('# fail ' + (n === 0 ? 2 : 0)); process.exit(n === 0 ? 1 : 0);`);
  const { runLane } = lanes("runner");
  const lane = { name: "flaky", command: `"${process.execPath}" "flaky.js"`, retry: 1, failCount: "# fail (\\d+)" };
  seed(p, [lane.command]);
  const green = await runLane(p.wt, lane, { trust: p.trust });
  assert.equal(green.status, "red", "the first run failed: no second attempt turns it green"); assert.equal(green.attempts.length, 1);
  assert.equal(green.failCount, 2); assert.equal(fs.readFileSync(path.join(p.wt, ".trickster-count-flaky"), "utf8"), "1");
  put(p.wt, "flaky.js", "console.log('# fail 3'); process.exit(1);");
  const red = await runLane(p.wt, lane, { trust: p.trust });
  assert.equal(red.status, "red"); assert.equal(red.attempts.length, 1); assert.equal(red.failCount, 3);
  for (const result of [green, red]) {
    assert.ok(result.seconds > 0); assert.ok(Date.parse(result.startedAt));
    assert.ok(result.attempts.every((attempt) => attempt.seconds > 0));
  }
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1, "the original commands are now unapproved");
  const results = fs.readdirSync(path.join(p.state, "checks")).map((name) => read(path.join(p.state, "checks", name)));
  assert.ok(results.some((result) => result.lanes.every((item) => typeof item.seconds === "number")));
});

test("plan includes committed, staged, unstaged, deleted and untracked paths; glob **, * and ?", (t) => {
  const p = fixture(t);
  put(p.wt, "A/committed.txt", "new"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change A");
  put(p.wt, "B/staged.txt", "new"); gitIn(p.wt, "add", "B/staged.txt");
  fs.unlinkSync(path.join(p.wt, "A/input.txt")); put(p.wt, "unknown.txt", "new");
  const { changedFiles, makePlan, matches } = lanes("plan");
  const files = changedFiles(p.wt, "main");
  for (const file of ["A/committed.txt", "B/staged.txt", "A/input.txt", "unknown.txt"]) assert.ok(files.includes(file), file);
  assert.equal(matches("a/b/c.js", ["a/**/*.?s"]), true);
  assert.equal(matches("a/c.js", ["a/**/*.js"]), true);
  assert.equal(matches("a/b/c.js", ["a/*.js"]), false);
  assert.deepEqual(makePlan(p.config, ["A/x"], {}).lanes.map((lane) => lane.name), ["A"]);
  // Windows-style and ./-prefixed patterns mean the same repo-relative path
  assert.equal(matches("A/b/c.js", ["./A/**"]), true);
  assert.equal(matches("A/b/c.js", ["A\\**\\*.js"]), true);
});

test("the plan diffs against origin/<base> first; a missing base is named, not a raw git error", (t) => {
  const p = fixture(t);
  put(p.wt, "A/committed.txt", "new"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change A");
  const { changedFiles } = lanes("plan");
  assert.ok(changedFiles(p.wt, "main").includes("A/committed.txt"), "no origin: the local base");
  gitIn(p.wt, "update-ref", "refs/remotes/origin/main", "HEAD");
  assert.equal(changedFiles(p.wt, "main").includes("A/committed.txt"), false, "origin/main wins over a stale local main");
  assert.throws(() => changedFiles(p.wt, "nope"), (error) => /origin\/nope/.test(error.message) && /nope/.test(error.message) && !/fatal/.test(error.message));
});

test("a lane's output is kept to its last 64 KB", async (t) => {
  const p = fixture(t);
  put(p.wt, "loud.js", "process.stdout.write('x'.repeat(300000)); console.log('\\n# fail 3'); process.exitCode = 1;"); // exit() would drop a pipe's pending write on POSIX
  const lane = { name: "loud", command: `"${process.execPath}" "loud.js"`, failCount: "# fail (\\d+)" }; seed(p, [lane.command]);
  const result = await lanes("runner").runLane(p.wt, lane, { trust: p.trust });
  assert.ok(result.output.length <= 64 * 1024, String(result.output.length));
  assert.match(result.output, /# fail 3\s*$/); assert.equal(result.failCount, 3);
});

test("a cache lookup writes nothing, not even a corrupt file's move", (t) => {
  const p = fixture(t); const { cacheFor } = lanes("cache");
  assert.equal(cacheFor(p.trust, 30).has("A", "x"), false);
  assert.equal(fs.existsSync(p.trust), false);
  put(p.trust, "lane-cache.json", "{ not json");
  assert.equal(cacheFor(p.trust, 30).has("A", "x"), false);
  assert.deepEqual(fs.readdirSync(p.trust), ["lane-cache.json"]);
});

test("cache expires per entry via retention and a red run invalidates previous green", (t) => {
  const p = fixture(t); seed(p); put(p.wt, "A/input.txt", "two");
  assert.equal(check(p).status, 0);
  const file = path.join(p.trust, "lane-cache.json");
  const cache = read(file); cache.A.at = "2000-01-01T00:00:00.000Z"; put(p.trust, "lane-cache.json", JSON.stringify(cache));
  assert.equal(check(p).status, 0); assert.equal(count(p, "A"), 2);
  put(p.wt, "A.js", "process.exit(1)");
  assert.equal(check(p, ["--all"]).status, 1);
  assert.equal(read(file).A, undefined);
});

// Story #379 (docs/specs/switch-part-e.md, value 3): a lane's file times end the check with one "Slowest:" line
const timesLane = (times) => `const fs = require("node:fs"); const path = require("node:path"); const out = process.env.TRICKSTER_FILE_TIMES;
if (out) fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(${JSON.stringify(times)}).map(([file, ms]) => [path.resolve(file), ms]))));
require("node:fs").appendFileSync(".trickster-count-A", "run\\n");`;

test("a file over 20 s ends the check with the 5 slowest files, relative paths, whole seconds", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", timesLane({ "a.test.js": 41000, "test/b.test.js": 25400, "c.test.js": 3000, "d.test.js": 2000, "e.test.js": 1200, "f.test.js": 400 }));
  const run = check(p, ["--lane", "A"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const last = run.stdout.trim().split(/\r?\n/).at(-1);
  assert.equal(last, "Slowest: a.test.js 41 s, test/b.test.js 25 s, c.test.js 3 s, d.test.js 2 s, e.test.js 1 s");
});

test("no file over 20 s: the check prints no Slowest line", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", timesLane({ "a.test.js": 19000, "b.test.js": 3000 }));
  const run = check(p, ["--lane", "A"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(count(p, "A"), 1, "the lane ran");
  assert.doesNotMatch(run.stdout, /Slowest:/);
});

test("the file-times reporter sums each file's top-level test durations", async () => {
  const reporter = lanes("file-times");
  const event = (type, file, nesting, ms) => ({ type, data: { file, nesting, details: { duration_ms: ms } } });
  async function* source() {
    yield event("test:pass", "/p/a.test.js", 0, 100); yield event("test:pass", "/p/a.test.js", 1, 60);
    yield event("test:fail", "/p/a.test.js", 0, 50); yield event("test:pass", "/p/b.test.js", 0, 7);
    yield { type: "test:diagnostic", data: { message: "x", nesting: 0 } };
  }
  let text = "";
  for await (const chunk of reporter(source())) text += chunk;
  assert.deepEqual(JSON.parse(text), { "/p/a.test.js": 150, "/p/b.test.js": 7 });
});
