// #1289 part A, the attack list (docs/specs/risky-by-itself.md, Test plan): only a merge trickster itself started is the
// main conversation's; every other way to look like it is an agent's ask. Each test also asks for the own start that does
// merge, so no refusal here passes for lack of the feature. Helper: test/helpers/own-start.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/own-start");
const Queue = require("../../scripts/ship/merge-queue");
const { templateSet } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { put } = require("../helpers/ship");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const { ready, merges, rowOf, logOf, startAs, own, marked, again, holdLock, queued, drain, refusedAsAgent, ownMerges, later, away, until } = H;
const T = { timeout: 600000 };
/** #1512: the head kept in the queued entry of PR #1, for an entry a test adds by hand */
function atHead(p, head = p.head()) {
  const dir = path.join(p.main, ".git", "trickster", "merge-queue");
  const file = path.join(dir, fs.readdirSync(dir).find((name) => name.endsWith("-1.json")));
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), head }));
}
/** story #1 risky and approved (no start), riskyMerge on unless `riskyMerge` is false */
function approved(t, { riskyMerge = true, ...options } = {}) {
  const p = ready(t, { risky: "route", ...options });
  if (riskyMerge) p.owner("riskyMerge", "on");
  p.approved();
  return p;
}

test("a mark by hand, an old row, another PR, an older head or an unread state is an agent's ask", T, async (t) => {
  const p = approved(t);
  const head = p.head();
  const rows = {
    "the mark by hand": () => null,
    "an old row's id (no pr)": (pid) => ({ head, pid }),
    "a row of another PR": (pid) => ({ head, pid, pr: 2 }),
    "a head moved before": (pid) => ({ head: p.git("rev-parse", "main").trim(), pid, pr: 1 }),
    "the state unread": () => "{ not json",
  };
  for (const [what, row] of Object.entries(rows)) await refusedAsAgent(p, startAs(t, p, row), what);
  await ownMerges(t, p);
});

test("a queued own start whose head moved while it waited merges nothing and says to ask again", T, async (t) => {
  const p = approved(t);
  const release = await holdLock(t, p);
  const run = await own(t, p).done;
  assert.match(run.output, /queued behind/, run.output);
  const [entry] = queued(p);
  const asked = p.head().slice(0, 7);
  assert.deepEqual([entry.by, entry.own], ["auto-merge", p.head()], "the entry is the own start's, at its head");
  p.commit("A/input.txt", "moved"); p.shipHead(); p.approved();
  release();
  const said = await drain(t, p);
  assert.ok(said.includes(`PR #1 changed since this merge was asked (${asked}, now ${p.head().slice(0, 7)}): nothing merged; run trickster merge 1 again`), said);
  assert.equal(merges(p).length, 0, said);
});

test("queued-agent-not-own: an own process takes an agent's entry, or a used row is matched again: an agent", T, async (t) => {
  const p = approved(t);
  Queue.add(p.main, ["1", "--auto"], "auto-merge"); // marked by hand, so queued as an agent's
  atHead(p);
  const taker = startAs(t, p, (pid) => ({ head: p.head(), pid, pr: 1 }), { args: ["merge", "9"], agent: "" });
  await refusedAsAgent(p, taker, "an agent's entry in an own process");
  await refusedAsAgent(p, own(t, p, { used: true }), "a used row");
  await ownMerges(t, p);
  assert.equal(rowOf(p).used, true, "the match uses the row up");
});

test("retry-waits: a marked row with an open question or a new CHANGES starts nothing and keeps its mark", T, async (t) => {
  const p = approved(t);
  marked(p);
  p.story("set", "1", "--needs", "a key from the owner é");
  assert.equal(await again(t, p), 0, "an open question");
  p.story("set", "1", "--needs", "");
  p.fact(1, "verdict", { role: "card-reviewer", verdict: "CHANGES", sha: p.head() }, 0, "card-reviewer");
  assert.equal(await again(t, p), 0, "a new CHANGES");
  assert.equal(rowOf(p).held, "risky", "the mark is kept");
  p.fact(1, "verdict", { role: "card-reviewer", verdict: "APPROVED", sha: p.head() }, 0, "card-reviewer");
  assert.equal(await again(t, p), 1, "nothing left to wait for");
  await until(() => merges(p).length > 0);
});

test("retry-waits: an approval carried to the marked head starts one merge", T, async (t) => {
  const p = approved(t, { risky: "files" }); // a build on the risky list: a security approval of anything else is never carried (#1265)
  p.commit("docs/changes/1289-a.md", "what changed\n"); p.shipHead();
  marked(p);
  assert.equal(await again(t, p), 1, logOf(p));
  await until(() => merges(p).length > 0);
  assert.equal(merges(p).length, 1);
});

test("away-during-wait: Away turned on while the own merge waits, in a night run: refused", T, async (t) => {
  const p = approved(t, { riskyMerge: false, also: ["hold"] }); // `hold`: the gate's lane waits for lane-release
  p.owner("nightRun", later());
  const common = path.join(p.main, ".git");
  const run = own(t, p);
  let ended = null;
  run.done.then((done) => { ended = done; });
  await until(() => ended || fs.existsSync(path.join(common, "lane-held")));
  assert.equal(ended, null, `the own start never reached its gate: ${ended?.output}`);
  away(p, true);
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const done = await run.done;
  assert.notEqual(done.code, 0, done.output);
  assert.equal(merges(p).length, 0, done.output);
  away(p, false);
  await ownMerges(t, p);
});

test("mark-own-only: an agent's by-day ask and a retried row get no mark, the own refusal does; two events start one merge", T, async (t) => {
  const p = approved(t, { riskyMerge: false });
  const refused = async (run) => { const done = await run.done; assert.match(done.output, /is risky/, done.output); };
  await refused(startAs(t, p, (pid) => ({ head: p.git("rev-parse", "main").trim(), pid, pr: 1 }))); // another head: an agent's ask
  assert.equal(rowOf(p).held, undefined, "an agent's ask marks nothing");
  await refused(own(t, p, { again: true }));
  assert.equal(rowOf(p).held, undefined, "a row that was retried is never marked");
  await refused(own(t, p));
  assert.deepEqual([rowOf(p).held, rowOf(p).pr, rowOf(p).head], ["risky", 1, p.head()]);
  p.owner("riskyMerge", "on");
  assert.equal(await again(t, p, 2), 1, "two events, one start");
  await until(() => merges(p).length > 0);
  assert.equal(rowOf(p).again, true);
});

test("retry-not-in-away: marked, Away in a night run: no start, the mark kept; Away ends: one start", T, async (t) => {
  const p = approved(t, { riskyMerge: false });
  p.owner("nightRun", later());
  marked(p);
  away(p, true);
  assert.equal(await again(t, p), 0, "Away");
  assert.equal(rowOf(p).held, "risky", "the mark is kept");
  away(p, false);
  assert.equal(await again(t, p), 1, "Away over, night run on");
  await until(() => merges(p).length > 0);
});

test("refused-after-push: refused after the merge's own Version commit, the story's line still shows the reason", T, async (t) => {
  // the dev channel: the merge pushes a Version commit, then its gate's lane waits on `hold`
  const p = train(t, [{ files: { "A/pr1.txt": "one\n", hold: "1\n" } }], { dev: true, template: tpls });
  const trust = trustDir(p.main), head = p.heads[0], common = path.join(p.main, ".git");
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items[0].route = { path: "risky", by: "owner" };
  fs.writeFileSync(file, JSON.stringify(list));
  p.fact(1, "built", "hook", { branch: "feature/pr1", commit: head });
  p.fact(1, "pr", "ship", { pr: 1, branch: "feature/pr1" });
  for (const role of ["security-reviewer", "card-reviewer"]) p.fact(1, "verdict", role, { role, verdict: "APPROVED", sha: head });
  seedState(trust, { autoMerge: entry("on"), riskyMerge: entry("on") });
  const run = startAs(t, p, (pid) => ({ head, pid, pr: 1 }));
  let ended = null;
  run.done.then((done) => { ended = done; });
  await until(() => ended || fs.existsSync(path.join(common, "lane-held")));
  assert.equal(ended, null, `the own start never reached its gate: ${ended?.output}`);
  seedState(trust, { autoMerge: entry("on") }); // riskyMerge off while the merge waits
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const done = await run.done;
  assert.match(done.output, /is risky: ready, waits for the owner/, done.output);
  const pushed = p.remoteGit("rev-parse", "refs/heads/feature/pr1");
  assert.notEqual(pushed, head, "the merge pushed its own commit");
  assert.equal(rowOf(p).head, pushed, "the row follows the merge's own push");
  assert.equal(rowOf(p).from, head, "the head it started at stays"); // #1412
  put(p.state, "auto-merge-1.log", done.output); // where trickster's start writes its output
  const next = p.run("next", []);
  assert.match(next.stdout, /merge refused: risky: waits for you, type "risky merge on".*trickster merge 1 --auto/, `${next.stdout}${next.stderr}`);
});

test("own-keeps-main: the own start takes over an agent's --auto entry, never main's", T, async (t) => {
  const p = approved(t);
  const release = await holdLock(t, p);
  Queue.add(p.main, ["1"], null, "s-main");
  await own(t, p).done;
  assert.deepEqual(queued(p), [{ args: ["1"], by: null, session: "s-main" }], "main's entry stays");
  Queue.take(p.main);
  Queue.add(p.main, ["1", "--auto"], "builder", "s-agent");
  await own(t, p).done;
  assert.deepEqual(queued(p).map((one) => [one.by, one.own]), [["auto-merge", p.head()]], "the agent's entry is replaced");
  release();
  const said = await drain(t, p);
  assert.equal(merges(p).length, 1, said);
});

test("a later main-conversation ask replaces a queued entry; --auto never replaces a plain one, an agent nothing", T, (t) => {
  const p = ready(t, { on: false });
  Queue.add(p.main, ["7", "--auto"], "builder", "s-agent");
  Queue.add(p.main, ["7"], null, "s-main");
  Queue.add(p.main, ["7", "--auto"], null, "s-later");
  Queue.add(p.main, ["7", "--auto"], "other", "s-other");
  assert.deepEqual(queued(p), [{ args: ["7"], by: null, session: "s-main" }]);
});

test("an owner refusal of a hand `merge <pr> --auto` is written on the start's row", T, async (t) => {
  const p = ready(t);
  const head = p.head(), file = path.join(p.state, "merge-state.json");
  put(p.state, "merge-state.json", JSON.stringify({ starts: { 1: { head, pid: 0, pr: 1 } } }));
  const refuse = () => { throw Object.assign(new Error("a config change"), { owner: true }); };
  await assert.rejects(Queue.around(["1", "--auto"], p.main, { head }, refuse, () => 0), /a config change/);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).starts[1].owner, true);
});
