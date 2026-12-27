// #677 part 1a (docs/specs/gates-read-profile.md, P3 to P6, Test plan rows 3, 5, 7 to 11): `merge` and the train decide
// from the PR's diff: a diff on the router's risky list is strict whatever the story chose, strict asks the security-
// reviewer's APPROVED at the head, and the refusal names the command that fixes it. Fake gh, a bare remote, fake lanes;
// reviewers through the agents-status hook. The profile line and the other commands: test/merge/gates-read-profile-line.test.js.
// Interface chosen by these tests: the "first risky file" is the first in `git diff --name-only` order (byte order).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { reviewing, routeOf } = require("../helpers/review-hook");

const HOOK = "scripts/hooks/x.js", CODE = "module.exports = 1;\n";
const say = (run) => `${run.stdout}\n${run.stderr}`;
const esc = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
/** P6's refusal with a story: the file, the command, the short head */
const needs = (p, file = HOOK, head = p.sha) => `#1 touches ${file} (strict): run the security-reviewer on PR head ${head.slice(0, 7)}, then merge again`;
const choose = (p, profile) => put(p.trust, "profile.json", JSON.stringify({ stories: { 1: { profile, at: new Date().toISOString(), by: "owner" } } }));

/** story #1 on feature/x, routed normal, whose profile is `profile` (the file `trickster profile` writes; the command refuses quick on the local route) */
function story(p, profile = "quick") {
  reviewing(p);
  const added = p.run("story", ["add", "A change", "--kind", "other", "--branch", "feature/x"]);
  assert.equal(added.status, 0, added.stderr);
  routeOf(p, 1, "normal");
  if (profile) choose(p, profile);
  // #1307: strict asks the card-reviewer too; its verdict is a fact, so no hook starts an auto-ship
  p.approve = () => {
    p.review("security-reviewer", { story: 1, branch: "feature/x", verdict: "APPROVED", sha: p.sha });
    fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "hook", data: { role: "card-reviewer", verdict: "APPROVED", sha: p.sha } })}\n`);
  };
  return p;
}
/** PR #1 on the local route; `base`: files on the base first; `files`: the PR's; `change(p)`: more commits */
function local(t, { files = { [HOOK]: CODE }, base = {}, extra, change, profile } = {}) {
  const p = gating(t, extra);
  for (const [file, text] of Object.entries(base)) { p.onBase(file, text); gitIn(p.wt, "merge", "-q", "--ff-only", "main"); }
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  change?.(p);
  story(p, profile);
  p.sha = p.publish();
  return p;
}
function refusedWith(p, text) {
  const run = p.merge();
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes(text), say(run));
  assert.equal(p.merged(), false, "pr merge never called");
}
function mergesOnceApproved(p) {
  p.approve();
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.merged(), true);
}
const editConfig = (p, change) => {
  const raw = read(path.join(p.wt, "trickster.config.json"));
  change(raw);
  p.commit("trickster.config.json", JSON.stringify(raw, null, 2));
};

test("merge, local route: a story routed normal, a hook in the diff, quick chosen: refused with P6's text; merges once approved", { timeout: 300000 }, (t) => {
  const p = local(t);
  refusedWith(p, needs(p));
  mergesOnceApproved(p);
});

test("merge, local route, prGate.router false: a hook in the diff is still strict, refused (D2)", { timeout: 300000 }, (t) => {
  const p = local(t, { extra: { prGate: { router: false } } });
  refusedWith(p, needs(p));
});

test("merge, github route: a hook in the diff, quick chosen: refused with P6's text; merges once approved", { timeout: 300000 }, (t) => {
  const p = story(hosted(t, { files: { [HOOK]: CODE } }));
  refused(p, p.merge(), esc(needs(p)));
  p.approve();
  merged(p, p.merge());
});

test("merge, github fallback PR (it edits trickster.config.json): refused with P6's text; merges once approved", { timeout: 300000 }, (t) => {
  const p = hosted(t);
  editConfig(p, (raw) => { raw.project = { name: "renamed" }; });
  p.sha = p.open();
  story(p);
  refused(p, p.merge(), esc(needs(p, "trickster.config.json")));
  p.approve();
  merged(p, p.merge());
});

test("train: a story routed normal with a hook in its diff is not ready, with P6's text; the other PR merges", { timeout: 300000 }, (t) => {
  const p = reviewing(train(t, [{ files: { [HOOK]: CODE } }, {}]));
  routeOf(p, 1, "normal");
  choose(p, "quick");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.ok(run.stdout.includes(`PR #1 not ready: ${needs(p, HOOK, p.heads[0])}`), say(run));
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" });
});

test("no story and a risky file: refused with the text that names story add, story set and the reviewer", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit(HOOK, CODE);
  p.sha = p.publish();
  refusedWith(p, `PR #1 touches ${HOOK} (strict): its security review needs a story. Run trickster story add "<title>", then trickster story set <id> --branch feature/x, then the security-reviewer`);
});

test("no story and no risky file merges as today under review none (guard)", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two");
  p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.merged(), true);
});

test("a risky file renamed out to a plain path is still strict: both names of a rename count", { timeout: 300000 }, (t) => {
  const p = local(t, { files: {}, base: { [HOOK]: CODE }, change: (q) => { gitIn(q.wt, "mv", HOOK, "A/plain.txt"); gitIn(q.wt, "commit", "-qm", "rename out"); } });
  refusedWith(p, needs(p));
});

test("a plain file renamed to a risky path is strict", { timeout: 300000 }, (t) => {
  const p = local(t, { files: {}, base: { "A/plain.txt": "text\n" }, change: (q) => {
    fs.mkdirSync(path.join(q.wt, "scripts", "hooks"), { recursive: true });
    gitIn(q.wt, "mv", "A/plain.txt", HOOK); gitIn(q.wt, "commit", "-qm", "rename in");
  } });
  refusedWith(p, needs(p));
});

test("the risky list is the base's: a branch that drops its project's riskyPaths from its own config is still judged by them", { timeout: 300000 }, (t) => {
  const p = local(t, { files: { "A/zone/x.txt": "z\n" }, extra: { prGate: { router: { riskyPaths: ["A/zone/**"] } } },
    change: (q) => editConfig(q, (raw) => { delete raw.prGate.router; }) });
  refusedWith(p, needs(p, "A/zone/x.txt"));
});

test("the profile definitions are the base's: a branch that sets strict's review to none in its own config is still asked for the review", { timeout: 300000 }, (t) => {
  const p = local(t, { change: (q) => editConfig(q, (raw) => { raw.prGate = { ...raw.prGate, profiles: { strict: { review: "none" } } }; }) });
  refusedWith(p, needs(p, HOOK));
});

test("an unread diff is strict, forced, 'diff not read', refused without the security APPROVED (the head fetch fails, or fetches another head)", { timeout: 300000 }, async (t) => {
  const remote = (p, ...args) => gitIn(p.dir, "--git-dir", p.remote, ...args).trim();
  const cases = {
    "the PR head ref is gone": (p) => remote(p, "update-ref", "-d", "refs/pull/1/head"),
    "the fetched head differs from headRefOid": (p) => remote(p, "update-ref", "refs/pull/1/head", remote(p, "rev-parse", "refs/heads/main")),
  };
  for (const [name, unread] of Object.entries(cases)) await t.test(name, { timeout: 300000 }, (t) => {
    const p = local(t, { files: { "A/input.txt": "two" } });
    unread(p);
    const run = p.merge();
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), /profile: strict \(forced: diff not read\)/);
    // the refusal keeps the cause and says to retry first
    assert.match(say(run), /#1 diff not read \(.+\): run merge again; if it stays unread, run the security-reviewer on PR head [0-9a-f]{7}/);
    assert.match(say(run), name === "the PR head ref is gone" ? /diff not read \(.*refs\/pull\/1\/head/ : /diff not read \(PR head moved/);
    assert.equal(p.merged(), false);
  });
});

test("the diff read gives the head fetch, a network call, 60 seconds and each local git call 5 seconds", { timeout: 60000 }, (t) => {
  const calls = [], head = "a".repeat(40);
  const files = ["../../scripts/ship/context", "../../scripts/ship/ci-merge"].map((one) => require.resolve(one));
  const drop = () => { for (const file of files) delete require.cache[file]; };
  t.mock.method(require("node:child_process"), "execFileSync", (command, args, options) => {
    calls.push([args[0], options.timeout]);
    return args[0] === "rev-parse" ? head : "";
  });
  drop(); // a fresh load, so the mocked execFileSync is the one context.js binds
  t.after(drop);
  require("../../scripts/ship/ci-merge").diffOf({ root: "." }, { config: { branches: { base: "main" } } }, { number: 1, headRefOid: head });
  assert.deepEqual(calls, [["fetch", 60000], ["rev-parse", 5000], ["merge-base", 5000], ["diff", 5000], ["update-ref", 5000]]);
});

test("the GitHub train leaves out a PR whose diff was not read, and says that, not that it changes the config", { timeout: 60000 }, (t) => {
  t.mock.method(require("../../scripts/ship/ci-merge"), "route", () => ({ fallback: true, reason: "unread" }));
  const { screen } = require("../../scripts/ship/train-github");
  assert.throws(() => screen({ gate: { config: { branches: { base: "main" } } } }, { headRefName: "feature/x" }),
    { message: "its diff was not read: run the train again; if it stays unread, merge it alone (trickster merge <pr>)" });
});
