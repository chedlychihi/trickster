// #978 (docs/specs/auto-merge-setting.md, Test plan): auto-merge is two owner switches, `autoMerge` (on|off, default off) and
// `nightRun` (<HH:MM>|off, lapses at its time), and `trickster merge <pr> --auto` checks the switch, the risky rule and the
// approved fact. Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR); switches by the real CLI.
// Choices of these tests (the spec leaves them): nightRun's state entry is { value: "HH:MM" local time, at: ISO }, its end is
// the first HH:MM after `at`; a refusal of --auto exits 1, leaves the PR open and names `autoMerge` (switch off) or `risky`
// (a risky PR by day); an out-of-range time is refused by `switch` with exit 1.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("../helpers/merge-train");
const { templateSet, minimalConfig, DEV_CHANNEL, ROOT, gitIn } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { spawnSync } = require("node:child_process");
const { cli, seedState, entry } = require("../helpers/switch");
const { read } = require("../helpers/ship");
const { trustDir } = require("../../scripts/lib/main-checkout");

const RISKY = { "scripts/hooks/guard.js": "// changed\n" };
const hhmm = (ms) => { const d = new Date(Date.now() + ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const HOUR = 36e5;
const tpls = templateSet(); // the git fixture built once per file
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** `trickster switch <args>` as the owner (a plain terminal) in the project's worktree */
const sw = (p, ...args) => cli(["switch", ...args], p.wt, { ...p.env, TRICKSTER_AGENT: "" });
const auto = (p, n = 1, env = {}) => {
  if (!("TRICKSTER_AGENT" in env)) p.asked(`${n} --auto`);
  return p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
};
const saved = (p) => { const file = path.join(trustDir(p.main), "switches.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}; };
/** the night run is on (started an hour ago, ends in an hour) or has lapsed (started 10 hours ago, ended 5 hours ago) */
const night = (p, on = true, extra = {}) => seedState(trustDir(p.main), { autoMerge: entry("on"), ...extra, nightRun: { value: hhmm(on ? HOUR : -5 * HOUR), at: new Date(Date.now() - (on ? HOUR : 10 * HOUR)).toISOString(), by: "owner" } });
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const open = (p, n = 1) => assert.equal(read(p.file).find((pr) => pr.number === n).state, "OPEN", "the PR stays open");
const holds = (p, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); open(p); };
const merges = (p, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[1], "MERGED"); };

test("the switches: autoMerge and riskyMerge on|off and nightRun HH:MM|off are set by the owner, a bad value is refused, an agent cannot set either", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(sw(p, "autoMerge", "on").status, 0);
  assert.equal(saved(p).autoMerge.value, "on");
  assert.equal(sw(p, "riskyMerge", "on").status, 0);
  assert.equal(saved(p).riskyMerge.value, "on");
  assert.equal(sw(p, "nightRun", "06:30").status, 0);
  assert.equal(saved(p).nightRun.value, "06:30");
  assert.match(sw(p).stdout, /autoMerge: on[\s\S]*nightRun: 06:30/);
  for (const bad of ["25:00", "6:5", "tonight"]) assert.equal(sw(p, "nightRun", bad).status, 1, `nightRun ${bad}`);
  assert.equal(saved(p).nightRun.value, "06:30", "a refused value changes nothing");
  assert.equal(sw(p, "nightRun", "off").status, 0);
  assert.equal(saved(p).nightRun, undefined);
  for (const args of [["autoMerge", "off"], ["riskyMerge", "off"], ["nightRun", "07:00"]]) {
    const done = cli(["switch", ...args], p.wt, { ...p.env, TRICKSTER_AGENT: "builder" });
    assert.equal(done.status, 1, `a subagent: ${args.join(" ")}: ${say(done)}`);
  }
  assert.equal(saved(p).autoMerge.value, "on");
  assert.equal(saved(p).riskyMerge.value, "on");
  assert.equal(saved(p).nightRun, undefined);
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

test("on, by day: a risky PR, green and approved, is refused by --auto; a plain merge of it is not newly refused", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }, { files: { "A/two.txt": "two\n" } }], { template: tpls });
  secure(p, 1);
  sw(p, "autoMerge", "on");
  holds(p, auto(p, 1), /risky/i);
  assert.equal(p.run("merge", ["1"]).status, 0, "the owner's plain merge is as today");
  assert.equal(p.states()[1], "MERGED");
});

test("on, in a night run: --auto merges the risky PR; once the night run lapsed it is refused again", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  night(p, false);
  holds(p, auto(p), /risky/i);
  night(p, true);
  merges(p, auto(p));
});

test("a night run never weakens a gate: a red check, a missing approval or a missing security review is not merged", { timeout: 300000 }, (t) => {
  const red = train(t, [{ status: false }], { template: tpls });
  night(red);
  assert.notEqual(auto(red).status, 0, "no green check");
  open(red);
  const unapproved = train(t, [{ story: { approved: false } }], { template: tpls });
  night(unapproved);
  assert.notEqual(auto(unapproved).status, 0, "no approved fact");
  open(unapproved);
  const unreviewed = train(t, [{ files: RISKY }], { template: tpls });
  night(unreviewed); // risky, but no security verdict at the head
  assert.notEqual(auto(unreviewed).status, 0, "no security review");
  open(unreviewed);
});

test("a night run without autoMerge on merges nothing", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  night(p, true, { autoMerge: entry("off") });
  holds(p, auto(p), /autoMerge/);
});

test("another clone has its own switches: on in one, off in the other", { timeout: 300000 }, (t) => {
  const a = train(t, [{}], { template: tpls }), b = train(t, [{}], { template: tpls });
  sw(a, "autoMerge", "on");
  holds(b, auto(b), /autoMerge/);
  merges(a, auto(a));
});

for (const [name, files] of [["config", { "trickster.config.json": "{}\n" }], ["workflow", { ".github/workflows/x.yml": "a: 1\n" }], ["CODEOWNERS", { ".github/CODEOWNERS": "* @x\n" }]]) {
  test(`a ${name} PR is never merged by --auto, by day or in a night run`, { timeout: 300000 }, (t) => {
    const p = train(t, [{ files }], { template: tpls });
    secure(p, 1);
    sw(p, "autoMerge", "on");
    holds(p, auto(p), /--auto never merges a config or workflow change/);
    night(p);
    holds(p, auto(p), /--auto never merges a config or workflow change/);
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

test("nightRun set again to the same time starts a new night run (rewrites `at`, writes the fact); a lapsed one prints as off", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const time = hhmm(-5 * HOUR);
  seedState(trustDir(p.main), { nightRun: { value: time, at: new Date(Date.now() - 10 * HOUR).toISOString(), by: "owner" } });
  assert.match(sw(p, "nightRun").stdout, /night run: off \(lapsed at /);
  const before = saved(p).nightRun.at;
  assert.equal(sw(p, "nightRun", time).status, 0);
  assert.ok(Date.parse(saved(p).nightRun.at) > Date.parse(before), "at is new");
  assert.match(fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8"), /switch-set/);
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

// #1328 (docs/specs/auto-look.md value 11): "auto merge on" never means risky work too
test("risky work is named as a second switch: in the refusal, and as the last line of auto merge on while riskyMerge is off", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  const note = 'Risky PRs still wait for you: type "risky merge on" to allow those too.';
  const last = () => sw(p, "autoMerge", "on").stdout.trim().split(/\r?\n/).at(-1);
  secure(p, 1);
  assert.equal(last(), note);
  assert.equal(last(), note, "on every such answer");
  holds(p, auto(p), /Risky work is a second switch that only you can allow: type "risky merge on"\./);
  sw(p, "riskyMerge", "on");
  assert.notEqual(last(), note);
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
