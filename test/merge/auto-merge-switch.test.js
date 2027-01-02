// #978 (spec auto-merge-setting), #1491 (docs/specs/one-away.md value 8): auto merge is one owner switch, `autoMerge`
// (on|off, default off), a risky PR included, and `trickster merge <pr> --auto` checks the switch and the approved fact.
// Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR); switches by the real CLI. A refusal of
// --auto exits 1, leaves the PR open and names `autoMerge` when the switch is off.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("../helpers/merge-train");
const { templateSet, minimalConfig, DEV_CHANNEL, ROOT, gitIn } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { spawnSync } = require("node:child_process");
const { cli, seedState, entry, autoMergeOn, setAway } = require("../helpers/switch");
const { read } = require("../helpers/ship");
const { trustDir } = require("../../scripts/lib/main-checkout");

const RISKY = { "scripts/hooks/guard.js": "// changed\n" };
const tpls = templateSet(); // the git fixture built once per file
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** `trickster switch <args>` as the owner (a plain terminal) in the project's worktree */
const sw = (p, ...args) => cli(["switch", ...args], p.wt, { ...p.env, TRICKSTER_AGENT: "" });
const auto = (p, n = 1, env = {}) => {
  if (!("TRICKSTER_AGENT" in env)) p.asked(`${n} --auto`);
  return p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
};
const saved = (p) => { const file = path.join(trustDir(p.main), "switches.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}; };
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const open = (p, n = 1) => assert.equal(read(p.file).find((pr) => pr.number === n).state, "OPEN", "the PR stays open");
const holds = (p, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); open(p); };
const merges = (p, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[1], "MERGED"); };

test("the switch: autoMerge is set by the owner alone; riskyMerge and nightRun are no switches", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(sw(p, "autoMerge", "on").status, 0);
  assert.equal(saved(p).autoMerge.value, "on");
  for (const args of [["riskyMerge", "on"], ["nightRun", "06:30"]]) assert.equal(sw(p, ...args).status, 1, args.join(" "));
  assert.doesNotMatch(sw(p).stdout, /riskyMerge|nightRun/);
  const agent = cli(["switch", "autoMerge", "off"], p.wt, { ...p.env, TRICKSTER_AGENT: "builder" });
  assert.equal(agent.status, 1, say(agent));
  assert.equal(saved(p).autoMerge.value, "on");
});

test("off (the default): --auto merges nothing and names the switch; a plain merge is as today", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  holds(p, auto(p, 1), /autoMerge/);
  const plain = p.run("merge", ["2"]);
  assert.equal(plain.status, 0, say(plain));
  assert.equal(p.states()[2], "MERGED");
  assert.equal(p.states()[1], "OPEN");
});

test("on: --auto merges a green approved normal PR; the PR's own other gates still hold (no approved fact: refused)", { timeout: 300000 }, (t) => {
  const p = train(t, [{ story: { approved: false } }], { template: tpls });
  sw(p, "autoMerge", "on");
  assert.notEqual(auto(p).status, 0, "no approved fact at the head");
  open(p);
  p.fact(1, "approved", "reviewer", { sha: p.heads[0] });
  merges(p, auto(p));
});

test("on: --auto merges a risky PR, green and approved, at the PC", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  sw(p, "autoMerge", "on");
  merges(p, auto(p));
});

test("auto merge never weakens a gate: a red check, a missing approval or a missing security review is not merged", { timeout: 300000 }, (t) => {
  for (const [what, pr] of [["no green check", { status: false }], ["no approved fact", { story: { approved: false } }], ["no security review", { files: RISKY }]]) {
    const p = train(t, [pr], { template: tpls });
    autoMergeOn(p);
    assert.notEqual(auto(p).status, 0, what);
    open(p);
  }
});

test("another clone has its own switches: on in one, off in the other", { timeout: 300000 }, (t) => {
  const a = train(t, [{}], { template: tpls }), b = train(t, [{}], { template: tpls });
  sw(a, "autoMerge", "on");
  holds(b, auto(b), /autoMerge/);
  merges(a, auto(a));
});

for (const [name, files] of [["config", { "trickster.config.json": "{}\n" }], ["workflow", { ".github/workflows/x.yml": "a: 1\n" }], ["CODEOWNERS", { ".github/CODEOWNERS": "* @x\n" }]]) {
  test(`a ${name} PR is never merged by --auto, at the PC or while away`, { timeout: 300000 }, (t) => {
    const p = train(t, [{ files }], { template: tpls });
    secure(p, 1);
    sw(p, "autoMerge", "on");
    holds(p, auto(p), /--auto never merges a config or workflow change/);
    setAway(p);
    holds(p, auto(p), /while away only the owner merges a config or workflow change/);
  });
}

test("an unread diff is refused by --auto: nothing is known about its files", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(sw(p, "autoMerge", "on").status, 0);
  const CI = require("../../scripts/ship/ci-merge");
  const real = CI.diffOf;
  CI.diffOf = () => { throw new Error("fetch failed"); };
  t.after(() => { CI.diffOf = real; });
  assert.throws(() => require("../../scripts/ship/auto-merge").mayMerge({ root: p.wt, state: p.state }, {}, { number: 7 }, {}), /PR #7: its diff was not read, so --auto leaves it for the owner/);
});

test("update prints the switch line while the old git key is true, and not otherwise", { timeout: 240000 }, (t) => {
  const p = tpls.copy(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  const update = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const plain = update();
  assert.equal(plain.status, 0, plain.stdout + plain.stderr);
  assert.doesNotMatch(plain.stdout, /no longer read/);
  gitIn(p.wt, "config", "--local", "trickster.autoMerge", "true");
  const again = update();
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /trickster\.autoMerge is no longer read: run `trickster switch autoMerge on`/);
});

// #1491 value 8
test("auto merge on says that risky PRs merge by themselves too", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const said = sw(p, "autoMerge", "on").stdout;
  assert.match(said, /Risky PRs merge by themselves too\./);
  assert.doesNotMatch(said, /risky merge on/);
});

// #1256 S1: the switch is asked again right before the merge, not only at the start
test("autoMerge turned off while --auto waits in its gate: nothing is merged", { timeout: 300000 }, async (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "one\n", hold: "1\n" } }], { template: tpls });
  seedState(trustDir(p.main), { autoMerge: entry("on") });
  p.asked("1 --auto");
  const running = p.start("merge", ["1", "--auto"]);
  const common = path.join(p.main, ".git");
  await require("../helpers/ship").until(() => fs.existsSync(path.join(common, "lane-held")));
  seedState(trustDir(p.main), { autoMerge: entry("off") });
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const ended = await running.done;
  assert.equal(ended.code, 1, ended.output);
  assert.match(ended.output, /autoMerge is off/);
  open(p);
});
