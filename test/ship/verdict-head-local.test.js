// #858 (docs/features/reviews-and-building.md, Test plan 1-11): at Waiting merge the stop hook reads the PR's head from git first
// (a fetch of +refs/pull/<n>/head into refs/trickster-verdict/<pid>-<n>, deleted after), from GitHub only when that failed, and
// retries once (local, gh, 2 s, local) inside one deadline. Real stop hook, a bare local origin holding the PR refs, a fake gh
// (test/helpers/timed-gh.js) that logs its calls, a git whose fetch hangs (test/helpers/hang-upload-pack.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gating: rounding } = require("../helpers/review-gate");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { both } = require("../helpers/ci-clock");
const { shortTempEnv } = require("../../scripts/lanes/short-temp");
const { appendFact } = require("../../scripts/story/facts");

const { logCall } = require("../helpers/verdict-command");
const sh = (file) => `'${file.replace(/\\/g, "/")}'`;
const report = (sha, verdict = "APPROVED") => `${verdict}: reviewed é\nProcesses left: none\nverdict: ${verdict} sha=${sha}`;
const until = async (check, ms, what) => { for (const end = Date.now() + ms; !check();) { if (Date.now() > end) assert.fail(`timed out waiting for ${what}`); await new Promise((resolve) => setTimeout(resolve, 50)); } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** story #1 at Waiting merge on PR #7 (head `p.pr`), the local branch one commit ahead; origin holds no PR ref yet (`p.pull`) */
function waiting(t) {
  const p = rounding(t);
  p.pr = p.head();
  p.github = (change = {}, other = {}) => put(p.dir, "github.json", JSON.stringify([
    { number: 7, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: p.pr, baseRefName: "main", ...change },
    { number: 8, state: "OPEN", title: "Other", headRefName: "feature/other", headRefOid: "b".repeat(40), baseRefName: "main", ...other }]));
  p.github();
  for (const kind of ["pr", "shipped"]) appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind, by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/x" } }, branches: {} }));
  require("../../scripts/story/store").openStore(p.main).reconcile();
  p.fix();
  assert.notEqual(p.head(), p.pr);
  p.trace = path.join(p.dir, "trace2.jsonl");
  Object.assign(p.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "timed-gh.js"), GIT_TRACE2_EVENT: p.trace, GIT_TRACE2_ENV_VARS: "GIT_TERMINAL_PROMPT,GCM_INTERACTIVE" });
  /** origin's refs/pull/<n>/head at `sha` */
  p.pull = (sha, n = 7) => gitIn(p.wt, "push", "-q", "--force", "origin", `${sha}:refs/pull/${n}/head`);
  const jsonl = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } }) : []);
  p.events = () => jsonl(p.trace); // git's trace2 events: every git start with its full argv, and the env vars asked for
  p.fetches = () => p.events().filter((one) => one.event === "start" && one.argv?.includes("fetch") && one.argv.some((arg) => /refs\/pull\//.test(arg)));
  p.ghCalls = () => jsonl(`${p.file}.timed`); // { t, args } of every gh call, a cut one too
  p.privateRefs = () => gitIn(p.main, "for-each-ref", "--format=%(refname)", "refs/trickster-verdict").trim();
  p.originRefs = () => gitIn(p.main, "for-each-ref", "--format=%(refname) %(objectname)", "refs/remotes/origin").trim();
  p.refused = (label) => { assert.equal(p.factsOf("approved").length, 0, `${label}: no approved fact`); assert.ok(p.findings().length > 0, `${label}: a finding`); };
  p.approved = (label) => assert.equal(p.factsOf("approved").length, 1, `${label}: approved`);
  p.noGh = () => assert.deepEqual(p.ghCalls(), [], "no GitHub call: the head came from git");
  return p;
}

/** origin's upload-pack becomes a process that hangs (or, with `go`, fails once the file exists): `pids()` are the ones started */
function hang(t, p, { go = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hang-"));
  const out = { pids: () => (fs.existsSync(path.join(dir, "pids")) ? fs.readFileSync(path.join(dir, "pids"), "utf8").split(/\s+/).filter(Boolean).map(Number) : []), go: path.join(dir, "go") };
  gitIn(p.wt, "config", "remote.origin.uploadpack", `${sh(process.execPath)} ${sh(path.join(ROOT, "test", "helpers", "hang-upload-pack.js"))}`);
  Object.assign(p.env, { HANG_PIDS: path.join(dir, "pids"), ...(go ? { HANG_GO: out.go } : {}) });
  t.after(() => { for (const pid of out.pids()) if (alive(pid)) { try { process.kill(pid); } catch { /* gone */ } } try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort */ } });
  return out;
}

test("1: local path: origin holds refs/pull/7/head at the PR head: approved with no gh call, the private ref deleted, no origin/* ref written", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  const before = p.originRefs();
  p.pull(p.pr);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.approved("PR head from git");
  p.noGh();
  const fetches = p.fetches();
  assert.equal(fetches.length, 1);
  assert.ok(fetches[0].argv.some((arg) => /^\+refs\/pull\/7\/head:refs\/trickster-verdict\/\d+-7$/.test(arg)), JSON.stringify(fetches[0].argv));
  assert.equal(p.privateRefs(), "");
  assert.equal(p.originRefs(), before);
});

test("2: the fetch fails with an old private ref left over: it is not used; gh is called and decides", { timeout: 240000 }, async (t) => {
  const p = waiting(t);
  const h = hang(t, p, { go: true });
  const stale = p.head(); // the leftover points at a commit that is not the PR head
  assert.equal(p.start("card-reviewer").status, 0);
  // #884: the fetch is the verdict command's now: a child of the test, its pid names the private ref
  logCall(p, "card-reviewer", "card-reviewer-late", ["APPROVED", "--sha", p.pr]);
  const stop = p.later(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "verdict", "APPROVED", "--sha", p.pr]);
  await until(() => h.pids().length > 0, 30000, "the command's fetch to start");
  gitIn(p.main, "update-ref", `refs/trickster-verdict/${stop.child.pid}-7`, stale);
  fs.writeFileSync(h.go, "go");
  const done = await stop.done;
  assert.equal(done.status, 0, done.out);
  assert.ok(p.ghCalls().length >= 1, "gh decided");
  p.approved("gh's head, not the leftover");
  assert.equal(p.privateRefs(), "");
});

test("3: stale: the PR head moved on origin; the reviewer's APPROVED names the old sha: refused; the new head approves", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  const moved = p.head();
  p.pull(moved);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.refused("old sha");
  p.noGh();
  p.verdict("card-reviewer", "APPROVED", { sha: moved });
  p.approved("new head");
});

for (const [name, change] of [["fork PR", { fork: true }], ["renamed branch", { headRefName: "renamed/y" }], ["another PR's branch", { headRefName: "feature/other" }]]) {
  test(`4: ${name}: the PR number picks the head; another PR's sha is refused`, { timeout: 240000 }, (t) => {
    const p = waiting(t);
    const other = p.head(); // PR #8 and the origin branch feature/x sit here
    p.github(change, { headRefName: "feature/x", headRefOid: other });
    p.pull(p.pr, 7); p.pull(other, 8);
    gitIn(p.wt, "push", "-q", "--force", "origin", `${other}:refs/heads/feature/x`);
    p.verdict("card-reviewer", "APPROVED", { sha: other });
    p.refused("the other PR's sha");
    p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
    p.approved("PR #7's head");
    p.noGh();
  });
}

test("5: fetch and gh both fail: the calls are local, gh, a 2 s wait, local; no approval, no verdict fact; the finding names both causes", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  fs.renameSync(p.remote, `${p.remote}.gone`);
  p.env.FAKE_GH_DOWN = "1";
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  const stop = p.verdictRun; // the command's refusal (#884)
  p.refused("both failed");
  assert.equal(p.verdicts().length, 0, "no verdict fact");
  assert.match(p.findings()[0].text, /GitHub could not be read for PR #7 \(fetch: .+; gh: .+, tried twice\): no approval recorded/);
  assert.match(stop.stderr, /fetch: .+gh: /, stop.stderr);
  const calls = [...p.fetches().map((one) => ({ kind: "local", t: Date.parse(one.time) })), ...p.ghCalls().filter((one) => one.args[1] === "view").map((one) => ({ kind: "gh", t: one.t }))].sort((a, b) => a.t - b.t);
  assert.deepEqual(calls.map((one) => one.kind), ["local", "gh", "local"]);
  assert.ok(calls[2].t - calls[1].t >= 1500, `a 2 s wait before the second local read (${calls[2].t - calls[1].t} ms)`);
});

test("6: the head moves between the read and the record: the read head is recorded, settle reads again and holds the approval", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  assert.equal(p.build().status, 0);
  p.baseGate();
  gitIn(p.wt, "push", "-q", "origin", "feature/x"); // #1172 value 25: a reviewer starts on a pushed head
  put(p.dir, "github.json.checks", JSON.stringify({ 7: both() }));
  Object.assign(p.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "slow-gh.js"), SLOW_GH_MOVE_FROM: "1" }); // the PR's head on GitHub is another commit from the first gh read on
  p.pull(p.pr);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.sha]), [["APPROVED", p.pr]]);
  assert.equal(p.approvals().length, 0);
  assert.equal(p.lines(/APPROVED at [0-9a-f]{9} held: /).length, 1, JSON.stringify(p.item().log));
  assert.equal(p.calls().filter((args) => args[1] === "view").length, 1, "only settle read the PR from GitHub");
});

test("7: deadline: both reads slow: the stop returns inside the 38 s window (gh given its 30 s), well inside 60 s; settle never starts", { timeout: 240000 }, async (t) => {
  const p = waiting(t);
  hang(t, p); // the fetch hangs until the 8 s bound cuts it
  p.env.TIMED_GH_SLEEP_MS = "60000"; // gh answers past its 30 s bound
  assert.equal(p.start("card-reviewer").status, 0);
  const began = Date.now();
  const done = await p.stopLater("card-reviewer", report(p.pr)).done;
  const took = Date.now() - began;
  assert.equal(done.status, 0, done.out);
  assert.ok(took >= 36000 && took < 46000, `the stop took ${took} ms: gh bound 30 s after the 8 s fetch, capped at 38 s from the stop's start`);
  p.refused("slow reads");
  assert.match(p.findings()[0].text, /GitHub could not be read for PR #7 \(fetch: .+; gh: .+\)/);
});

test("7b: with no anchor the shared read window stays 32 s and a read gets at most its own bound (injected clock)", { timeout: 240000 }, (t) => {
  let now = 1_000_000;
  t.mock.method(Date, "now", () => now);
  const { budget } = require("../../scripts/hooks/review-reads");
  const left = budget(8000);
  assert.equal(left(), 8000);
  now += 25000;
  assert.equal(left(), 7000);
  now += 7000;
  assert.equal(left(), 1, "spent: a read is cut at once");
});

test("8: null state: a lensed verdict on another branch's PR and on a closed PR is recorded at the PR head with no approval; an empty CHANGES still refuses", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  p.pull(p.pr);
  p.github({ headRefName: "feature/other" });
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr, lens: "performance" });
  p.github({ state: "CLOSED" });
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr, lens: "performance" });
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha]), [["card-reviewer/performance", "APPROVED", p.pr], ["card-reviewer/performance", "APPROVED", p.pr]]);
  assert.equal(p.factsOf("approved").length, 0);
  p.verdict("card-reviewer", "CHANGES", { sha: p.pr });
  assert.ok(p.findings().some((one) => /at least one must-fix finding/.test(one.text)), JSON.stringify(p.item().log));
  p.noGh();
});

test("9a: origin path with spaces and non-ASCII letters, an 8.3 TEMP/TMP: the head still comes from git", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  assert.ok(/ /.test(p.remote) && /[^\x00-\x7f]/.test(p.remote), p.remote);
  p.env = shortTempEnv(p.env); // win32: TEMP and TMP in their 8.3 form; elsewhere unchanged
  p.pull(p.pr);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.approved("odd origin path");
  p.noGh();
  assert.equal(p.privateRefs(), "");
});

test("9b: CRLF after the rev-parse answer is trimmed (a git that prints CR LF)", { timeout: 240000, skip: process.platform === "win32" && "a PATH shim for git is POSIX only" }, (t) => {
  const p = waiting(t);
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gitshim-"));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* best effort */ } });
  fs.writeFileSync(path.join(dir, "git"), `#!/bin/sh\ncase "$*" in *'^{commit}'*) out=$("${real}" "$@") || exit $?; printf '%s\\r\\n' "$out"; : > "${dir}/crlf";; *) exec "${real}" "$@";; esac\n`, { mode: 0o755 });
  p.env.PATH = `${dir}${path.delimiter}${process.env.PATH}`;
  p.pull(p.pr);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.ok(fs.existsSync(path.join(dir, "crlf")), "the hook ran rev-parse <ref>^{commit}");
  p.approved("CRLF trimmed");
  p.noGh();
});

test("9c: a fetch cut by its bound leaves no git child alive (its pids are gone)", { timeout: 240000 }, async (t) => {
  const p = waiting(t);
  const h = hang(t, p);
  Object.assign(p.env, { TRICKSTER_REVIEW_READ_MS: "1000", FAKE_GH_DOWN: "1" });
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.ok(h.pids().length >= 1, "the hook's fetch started and hung");
  await until(() => h.pids().every((pid) => !alive(pid)), 5000, "the cut fetch's children to be gone");
  assert.equal(p.privateRefs(), "");
});

test("10: the fetch child gets the prompt-off env, the lowSpeed flags and gc.auto=0", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  p.pull(p.pr);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  const [fetch] = p.fetches();
  assert.ok(fetch, "a fetch ran");
  const flags = fetch.argv.filter((_, at) => fetch.argv[at - 1] === "-c");
  for (const want of ["http.lowSpeedLimit=1", "http.lowSpeedTime=6", "gc.auto=0", "maintenance.auto=false"]) assert.ok(flags.includes(want), `${want} in ${JSON.stringify(fetch.argv)}`);
  assert.ok(fetch.argv.includes("--quiet") && fetch.argv.includes("--no-tags") && fetch.argv.includes("origin"), JSON.stringify(fetch.argv));
  const env = Object.fromEntries(p.events().filter((one) => one.event === "def_param" && one.sid === fetch.sid).map((one) => [one.param, one.value]));
  assert.deepEqual(env, { GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "Never" });
});

test("11: the gh bound is its own 30 s (ghReadMs), TRICKSTER_REVIEW_READ_MS moves only the git bound; an injected clock caps it by what is left", { timeout: 240000 }, (t) => {
  const reads = require("../../scripts/hooks/review-reads");
  assert.equal(typeof reads.ghReadMs, "function", "review-reads exports ghReadMs");
  assert.equal(reads.ghReadMs, require("../../scripts/hooks/review-gate").ghReadMs, "re-exported by review-gate");
  const saved = process.env.TRICKSTER_REVIEW_READ_MS;
  t.after(() => { if (saved === undefined) delete process.env.TRICKSTER_REVIEW_READ_MS; else process.env.TRICKSTER_REVIEW_READ_MS = saved; });
  delete process.env.TRICKSTER_REVIEW_READ_MS;
  assert.equal(reads.ghReadMs(), 30000);
  process.env.TRICKSTER_REVIEW_READ_MS = "300";
  assert.equal(reads.readMs(), 300);
  assert.equal(reads.ghReadMs(), 30000);
  let now = 5_000_000;
  t.mock.method(Date, "now", () => now);
  const left = reads.budget(reads.ghReadMs());
  assert.equal(left(), 30000);
  now += 10000;
  assert.equal(left(), 22000, "the shared window leaves 22 s of the 32 s");
  now += 40000;
  assert.equal(left(), 1);
});
