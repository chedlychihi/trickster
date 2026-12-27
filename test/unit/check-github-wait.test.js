// #956 values 1, 3 and 7: deadlines include GitHub reads, pending runs belong to this commit,
// each failed job has its own output, and the card uses the base's CI route.
const test = require("node:test");
const assert = require("node:assert/strict");
const { project, minimalConfig } = require("../helpers/project");
const GH = require("../../scripts/lib/gh");
const CI = require("../../scripts/ship/pr-checks");
const { both, run, NAMES } = require("../helpers/ci-clock");

const SHA = "a".repeat(40), REPO = "acme/shop";
const LINK = "https://github.com/acme/shop/actions/runs/7/job/";

function fixture(t, checks = both()) {
  let now = 0;
  const lines = [], requests = [];
  t.mock.method(Date, "now", () => now);
  t.mock.method(global, "setTimeout", (fn, ms) => { now += ms; queueMicrotask(fn); });
  t.mock.method(console, "error", (line) => lines.push(String(line)));
  const saved = process.env.TRICKSTER_CHECK_GITHUB_TIMES;
  delete process.env.TRICKSTER_CHECK_GITHUB_TIMES;
  t.after(() => {
    if (saved === undefined) delete process.env.TRICKSTER_CHECK_GITHUB_TIMES;
    else process.env.TRICKSTER_CHECK_GITHUB_TIMES = saved;
  });
  t.mock.method(GH, "ghJson", (args, opts) => {
    requests.push({ args, opts });
    return args[1] === "list" ? [{ number: 1, headRefOid: SHA }] : { mergeable: "MERGEABLE" };
  });
  t.mock.method(CI, "readChecks", () => ({ checks }));
  t.mock.method(CI, "runHead", () => SHA);
  const file = require.resolve("../../scripts/lanes/check-github-wait");
  delete require.cache[file];
  t.after(() => { delete require.cache[file]; });
  return { lines, requests, advance: (ms) => { now += ms; }, elapsed: () => now,
    wait: () => require(file).wait({ root: "/unused" }, { repo: REPO, pr: { number: 1, headRefName: "feature/x" }, sha: SHA, required: NAMES }) };
}

test("a slow metadata read cannot prove green after nine minutes, and no new GitHub read starts after the deadline", { timeout: 120000 }, async (t) => {
  const p = fixture(t);
  t.mock.method(CI, "runHead", () => { p.advance(540001); return SHA; });
  const result = await p.wait();
  assert.equal(result.code, 3);
  assert.match(p.lines.join("\n"), /run the same command again/);
  assert.equal(p.requests.filter(({ args }) => args[1] === "list").length, 2, "no head read after the deadline");
});

test("pending jobs of an earlier commit do not hide that no run started for this commit in two minutes", { timeout: 120000 }, async (t) => {
  const p = fixture(t, both("pending"));
  t.mock.method(CI, "runHead", () => "b".repeat(40));
  const result = await p.wait();
  assert.equal(result.code, 1);
  assert.equal(result.state, "missing");
  assert.equal(p.elapsed(), 120000);
  assert.match(p.lines.join("\n"), /no run started/);
});

test("two failed jobs in one workflow each show their failing names and at most forty lines of their own log", { timeout: 120000 }, async (t) => {
  const p = fixture(t, NAMES.map((name, at) => run(name, "fail", { link: `${LINK}${at + 8}` })));
  const log = t.mock.method(GH, "gh", (args) => {
    const job = args[args.indexOf("--job") + 1];
    return [...Array.from({ length: 60 }, (_, at) => `job ${job} output ${at}`), `not ok 1 - failing test of job ${job}`].join("\n");
  });
  const result = await p.wait();
  assert.equal(result.code, 1);
  for (const id of [8, 9]) {
    assert.ok(p.lines.includes(`Failing test: failing test of job ${id}`), `test name of job ${id}`);
    const shown = p.lines.join("\n").match(new RegExp(`job ${id} output \\d+`, "g")) || [];
    assert.deepEqual(shown, Array.from({ length: 39 }, (_, at) => `job ${id} output ${at + 21}`), "the last forty lines include the failing test");
  }
  assert.equal(log.mock.callCount(), 2);
});

test("the red names are each failed job's own test files, else its job name, never a passed job (#1246)", { timeout: 120000 }, async (t) => {
  const jobs = [run(NAMES[0]), run(NAMES[1], "fail", { link: `${LINK}8` }), run("lint", "fail", { link: `${LINK}9` })];
  const p = fixture(t, jobs);
  t.mock.method(GH, "gh", (args) => (args[args.indexOf("--job") + 1] === "8"
    ? "✖ one (1ms)\n✖ failing tests:\ntest at test/a.test.js:1:1\n✖ one (1ms)" : "too long a line"));
  const result = await p.wait();
  assert.deepEqual(result.names, ["test/a.test.js", "lint"]);
  assert.deepEqual(result.red.map((one) => one.test), ["one"], "the header is no test");
});

test("a skipped job that is not required is not listed as failed", { timeout: 120000 }, async (t) => {
  const p = fixture(t, [run(NAMES[0], "fail"), run("docs (macos-latest)", "skipping")]);
  t.mock.method(GH, "gh", () => "");
  assert.equal((await p.wait()).code, 1);
  assert.doesNotMatch(p.lines.join("\n"), /macos-latest/);
});

test("the builder card uses the base's CI route when the working branch changes prGate.ci", { timeout: 120000 }, (t) => {
  const { withDefaults } = require("../../scripts/lib/config");
  const { builderCheckText } = require("../../scripts/story/builder-check");
  for (const ci of ["local", "github"]) {
    const p = project(t, { config: minimalConfig({ branches: { base: "main" }, prGate: { ci, requiredChecks: NAMES } }) });
    const branchConfig = withDefaults({ prGate: { ci: ci === "github" ? "local" : "github" },
      work: { profiles: { normal: { builderCheck: "touched", builderCheckOn: "github" } } } });
    const text = builderCheckText(p.main, branchConfig);
    assert.match(text, ci === "github" ? /On GitHub.*3 to 8 minutes/ : /On the PC:.*\n|On the PC:/);
    if (ci === "local") assert.match(text, /prGate\.ci/);
  }
});
