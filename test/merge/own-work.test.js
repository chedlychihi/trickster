// #1512 (docs/specs/merge-own-work.md): a merge touches only the pull request, branch and version a story recorded. Real
// merge over the merge gate's fixtures (fake gh, a bare remote). Journeys own, made, theirs and queue of the Test plan.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { read, put } = require("../helpers/ship");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { hosted } = require("../helpers/ci-hosted");
const { reviewing } = require("../helpers/review-hook");
const { holdLock, drain, queued, launch } = require("../helpers/own-start");
const { cli } = require("../helpers/switch");

const T = { timeout: 600000 };
const templates = templateSet();
test.after(() => { templates.check(); templates.dispose(); });
const say = (run) => `${run.stdout}\n${run.stderr}`;
const ONE = { prGate: { profiles: { standard: { review: "one" } } } };
const stories = (p) => require("../../scripts/story/store").openStore(p.main).read().items;
const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const shared = { base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } };
const onMain = lines("line").replace("line 20\n", "line 20 by main\n");
const tip = (p, ref) => gitIn(p.dir, "--git-dir", p.remote, "rev-parse", ref).trim();
const shownAs = (p, over) => put(p.dir, "github.json", JSON.stringify(read(p.file).map((one) => ({ ...one, ...over }))));
const link = (p, branch) => assert.equal(p.run("story", ["add", "A change", "--kind", "other", "--branch", branch], { cwd: p.main }).status, 0);
const approved = (p, sha) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "approved", by: "reviewer", data: { sha } })}\n`);
const mergedIn = (p, branch, head) => assert.equal(tip(p, `refs/heads/${branch}^1`), head, `main was not merged into ${branch}`);
/** a GitHub-route PR of feature/x that main has moved past, changing the same file */
function behind(t, { story = true } = {}) {
  const p = hosted(t, { config: { template: templates }, ...shared });
  if (story) link(p, "feature/x");
  p.onBase("A/shared.txt", onMain);
  return p;
}

/** PR #7 that no story records; `fork`: its branch is not here and GitHub has it only as refs/pull/7/head */
function unrecorded(t, { fork = false, title = "fix the cart", extra = ONE } = {}) {
  const p = gating(t, { ...extra, template: templates });
  const branch = fork ? "cart-fix" : "claude/x";
  if (!fork) gitIn(p.wt, "checkout", "-q", "-b", branch);
  p.commit("A/input.txt", "two");
  p.sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/pull/7/head", ...(fork ? [] : [`HEAD:refs/heads/${branch}`]));
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title, body: fs.readFileSync(p.body, "utf8"), headRefName: branch, headRefOid: p.sha,
    baseRefName: "main", url: "https://example.test/pr/7", isCrossRepository: fork, fork, ...(fork ? { author: { login: "contrib" } } : {}) }]));
  put(p.dir, "github.json.statuses", JSON.stringify({ [p.sha]: [{ context: "local checks", state: "success" }] }));
  p.merge = (...more) => p.run("merge", ["7", ...more]);
  return p;
}
function refused(p, run, text) {
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes(text), say(run));
  assert.equal(p.merged(), false, "pr merge never called");
}
function merges(p, run) {
  assert.equal(run.status, 0, say(run));
  assert.equal(p.merged(), true);
}

test("own: a story's approved PR merges, behind cleanly or with a shared file (guard)", T, async (t) => {
  await t.test("cleanly", T, (t) => {
    const p = hosted(t, { config: { template: templates } });
    link(p, "feature/x");
    approved(p, p.sha);
    p.onBase("B/base.txt", "moved");
    merges(p, p.merge());
  });
  await t.test("with a shared file", T, (t) => {
    const p = behind(t);
    approved(p, p.sha);
    let run = p.merge({ FAKE_GH_FOLLOW: "1" });
    assert.match(say(run), /behind main: merged it in/);
    if (run.status !== 0) { approved(p, tip(p, "refs/heads/feature/x")); run = p.merge({ FAKE_GH_FOLLOW: "1" }); } // the shared file is reviewed again
    merges(p, run);
  });
});

test("own: the user's own claude/ PR behind with a shared file gets the base merged in", T, (t) => {
  const p = behind(t, { story: false });
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/heads/claude/x", p.sha);
  gitIn(p.wt, "branch", "-m", "claude/x");
  link(p, "claude/x");
  shownAs(p, { headRefName: "claude/x" });
  const run = p.merge({ FAKE_GH_FOLLOW: "1" });
  assert.match(say(run), /behind main: merged it in/);
  mergedIn(p, "claude/x", p.sha);
});

for (const [who, fork] of [["the user's claude/x", false], ["a fork's", true]]) {
  test(`made: ${who} PR without a story gets one, waits only for the review, then merges`, T, (t) => {
    const p = reviewing(unrecorded(t, { fork }));
    const short = p.sha.slice(0, 7), author = fork ? "contrib" : "me", branch = fork ? "pull/7/head" : "claude/x";
    const first = p.merge();
    refused(p, first, `PR #7: #1 needs the card-reviewer's APPROVED at ${short}: trickster next 1`);
    assert.ok(say(first).includes("PR #7 had no story: made #1 for it (kind other)"), say(first));
    assert.doesNotMatch(say(first), /needs a story|nobody reviewed|; /);
    const [story] = stories(p);
    assert.deepEqual([story.kind, story.title, story.link.pr, story.link.branch], ["other", `PR #7 by ${author}: fix the cart`, 7, branch]);
    if (!fork) assert.equal(tip(p, "refs/heads/claude/x"), p.sha, "nothing pushed");
    const next = p.run("next", ["1"], { cwd: p.main });
    assert.ok(next.stdout.split(/\r?\n/).some((line) => line.includes("card-reviewer") && line.includes(short)), say(next));
    p.review("card-reviewer", { branch, verdict: "APPROVED", sha: p.sha });
    const done = p.merge();
    merges(p, done);
    assert.equal(stories(p).length, 1);
    if (fork) assert.doesNotMatch(say(done) + say(p.run("cleanup", [], { cwd: p.main })), /Kept #|Cleaned up|pull\/7/, "a pull/<n>/head story has nothing to clean");
  });
}

test("made: a new PR on the branch of an unfinished story that records another PR is refused, naming the way on", T, (t) => {
  const p = unrecorded(t, { extra: {} });
  link(p, "claude/x");
  assert.equal(p.run("story", ["set", "1", "--pr", "3"], { cwd: p.main }).status, 0);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "card-reviewer", data: { role: "card-reviewer", verdict: "CHANGES", sha: p.sha } })}\n`);
  refused(p, p.merge(), "PR #7 names #1, which does not record it: trickster story watch --once, then trickster story set 1 --pr 7, or fix the title");
  assert.deepEqual(stories(p).map((one) => [one.link.pr, one.stage === "done"]), [[3, false]], "no story made, #1 stays open");
  put(p.dir, "github.json", JSON.stringify([...read(p.file), { number: 3, state: "CLOSED", headRefName: "claude/x", baseRefName: "main", closedAt: new Date().toISOString() }]));
  for (const args of [["watch", "--once"], ["set", "1", "--pr", "7"]]) assert.equal(p.run("story", args, { cwd: p.main }).status, 0, args.join(" "));
  refused(p, p.merge(), "open CHANGES");
});

test("own: the base pushed into a PR with no local branch moves its pull/<n>/head ref too", T, (t) => {
  const p = behind(t, { story: false });
  gitIn(p.wt, "branch", "-m", "elsewhere");
  const run = p.merge({ FAKE_GH_FOLLOW: "1" });
  assert.match(say(run), /behind main: merged it in/);
  assert.equal(gitIn(p.main, "rev-parse", "refs/remotes/origin/pull/1/head").trim(), tip(p, "refs/heads/feature/x"), say(run));
});

test("queue: only a plain ask moves a plain entry's head", T, (t) => {
  const p = gating(t, { template: templates }), Queue = require("../../scripts/ship/merge-queue");
  const add = (pr, head, ...more) => Queue.add(p.main, [pr, ...more], null, null, null, head);
  add("7", "a1");
  assert.match(add("7", "b2", "--auto"), /your ask changed nothing/);
  add("8", "a1"); add("8", "b2");
  assert.deepEqual([Queue.take(p.main).head, Queue.take(p.main).head], ["a1", "b2"]);
});

test("made: under review none the story is made, --auto refuses it and the plain merge merges it", T, (t) => {
  const p = unrecorded(t, { extra: {} });
  assert.equal(cli(["switch", "autoMerge", "on"], p.wt, { ...p.env, TRICKSTER_AGENT: "" }).status, 0);
  refused(p, p.merge("--auto"), "PR #7: #1 has no approved fact");
  merges(p, p.merge());
  assert.equal(stories(p).length, 1);
});

test("made: two merges at once make one story", T, async (t) => {
  const p = unrecorded(t);
  await Promise.all([p.start("merge", ["7"]).done, p.start("merge", ["7"]).done]);
  assert.deepEqual(stories(p).map((one) => one.link?.pr), [7]);
});

test("made: a title that names a story which does not record the PR is refused, and no story is made", T, (t) => {
  const p = unrecorded(t, { title: "a-1: x", extra: {} });
  assert.equal(p.run("story", ["clone", "a"], { cwd: p.main }).status, 0);
  link(p, "feature/elsewhere");
  const run = p.merge();
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /PR #7 names #(a-)?1, which does not record it: trickster story set (a-)?1 --pr 7, or fix the title/);
  assert.equal(p.merged(), false, "pr merge never called");
  assert.equal(stories(p).length, 1);
});

test("theirs: a teammate's linked PR behind with a shared file is refused naming them, also with the login unread", T, (t) => {
  const p = behind(t);
  shownAs(p, { author: { login: "alice" } });
  refused(p, p.merge({ FAKE_GH_FOLLOW: "1" }), "PR #1 is behind main (main also changes A/shared.txt) and feature/x is alice's: alice updates it, then trickster merge 1");
  refused(p, p.merge({ FAKE_GH_FOLLOW: "1", FAKE_GH_LOGIN_DOWN: "1" }), "PR #1: your GitHub login cannot be read (gh: Bad credentials (HTTP 401)), so nothing is pushed into feature/x");
  assert.equal(tip(p, "refs/heads/feature/x"), p.sha, "nothing pushed");
});

for (const linked of [true, false]) {
  test(`theirs: the dev channel pushes no Version commit on a teammate's PR${linked ? "" : " and makes no story for it"}`, T, (t) => {
    const p = train(t, [{}], { dev: true, template: templates });
    if (!linked) put(p.state, "stories.json", JSON.stringify({ ...read(path.join(p.state, "stories.json")), items: [] }));
    shownAs(p, { author: { login: "alice" } });
    refused(p, p.run("merge", ["1"]), "PR #1: channel \"dev\" commits the version on feature/pr1, which is alice's: merge it on GitHub");
    assert.equal(tip(p, "refs/heads/feature/pr1"), p.heads[0], "no Version commit pushed");
    if (!linked) assert.deepEqual(stories(p), []);
  });
}

/** PR #1 of story #1, the merge lock held, so each ask queues */
async function held(t) {
  const p = gating(t, { template: templates });
  p.commit("A/input.txt", "two");
  link(p, "feature/x");
  p.sha = p.publish();
  const release = await holdLock(t, p);
  const ask = (env = {}) => launch(t, p, ["merge", "1"], env).done;
  const push = () => { p.commit("A/input.txt", "three"); return p.publish(); };
  return { p, ask, release, push };
}
const builder = { TRICKSTER_AGENT: "builder" };
const entryFile = (p) => {
  const dir = path.join(p.main, ".git", "trickster", "merge-queue");
  return path.join(dir, fs.readdirSync(dir)[0]);
};

test("queue: a queued merge whose branch changed merges nothing and says to ask again", T, async (t) => {
  const { p, ask, release, push } = await held(t);
  const first = await ask();
  assert.match(first.output, /queued behind/);
  const [entry] = queued(p);
  const now = push();
  release();
  const said = await drain(t, p);
  assert.equal(p.merged(), false, said);
  assert.ok(said.includes(`PR #1 changed since this merge was asked (${p.sha.slice(0, 7)}, now ${now.slice(0, 7)}): nothing merged; run trickster merge 1 again`), said);
  assert.equal(entry.head, p.sha);
});

test("queue: a queued merge at the same head merges (guard)", T, async (t) => {
  const { p, ask, release } = await held(t);
  await ask();
  release();
  const said = await drain(t, p);
  assert.equal(p.merged(), true, said);
});

test("queue: an entry with no head is refused", T, async (t) => {
  const { p, ask, release } = await held(t);
  await ask();
  fs.writeFileSync(entryFile(p), JSON.stringify({ args: ["1"], by: null }));
  release();
  const said = await drain(t, p);
  assert.equal(p.merged(), false, said);
  assert.match(said, /run trickster merge 1 again/);
});

test("queue: the same caller asking again at the new head merges it", T, async (t) => {
  const { p, ask, release, push } = await held(t);
  await ask(builder);
  const now = push();
  await ask(builder);
  assert.deepEqual(queued(p).map((one) => one.head), [now]);
  release();
  const said = await drain(t, p);
  assert.equal(p.merged(), true, said);
});

test("queue: another caller is told who holds the entry, which stays", T, async (t) => {
  const { p, ask } = await held(t);
  await ask(builder);
  const before = queued(p);
  const other = await ask({ TRICKSTER_AGENT: "pr-shipper" });
  assert.ok(other.output.includes(`PR #1 is already queued by builder at ${p.sha.slice(0, 7)}: your ask changed nothing`), other.output);
  assert.deepEqual(queued(p), before);
});

test("queue: a PR whose head cannot be read is not queued and the error is shown", T, async (t) => {
  const { p, ask } = await held(t);
  const run = await ask({ FAKE_GH_DOWN: "1" });
  assert.notEqual(run.code, 0, run.output);
  assert.match(run.output, /could not connect/);
  assert.deepEqual(queued(p), []);
});
