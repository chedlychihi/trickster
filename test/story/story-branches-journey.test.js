// #408 story branches, part 1 (docs/specs/story-branches.md Test plan, journey 1 "Open"; Behaviour 3): the first
// `trickster story card brief <id>` of a story with the setting on creates `story/<ref>-<slug>` on origin at
// origin/<base>'s sha through GitHub's refs API (the fake gh writes the ref into a bare remote; no local push), stores
// `link.storyBranch`, records `story-branch {branch, sha}` and names the story branch as the part's base; a second brief
// reuses it. A temp project (spaces, non-ASCII letters) with a bare origin read as acme/shop; no real gh.
// Choices of this test (not fixed by the spec): the brief prints `origin/<story branch>` (the worktree base) and still
// opens with the job card line; an existing branch is reused by writing no second ref and no second fact.
// Later parts add journeys 2-7 here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { ROOT, gitIn, bareRemote } = require("../helpers/project");
const { commitSpec } = require("../helpers/probe-spec");

const T = { timeout: 120000 };
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const CARD = require("../helpers/card").smallCard();
const BRANCH = "story/a-1-redesign-cart";

/** A project (base main, clone a) with a bare origin read as acme/shop and story #1 "Redesign cart" with its card */
function setup(t, { kind = "chore", card: text = CARD, config = {} } = {}) {
  const p = storyProject(t, { branches: { base: "main", live: "main" }, ...config }, { TRICKSTER_GH: FAKE_GH });
  p.env.FAKE_GH_FILE = path.join(p.dir, "prs.json"); // read at each run: the project's folder exists only now
  fs.writeFileSync(p.env.FAKE_GH_FILE, "[]");
  p.remote = bareRemote(p);
  p.env.FAKE_GH_REMOTE = p.remote;
  p.git("config", `url.${p.remote}.insteadOf`, "https://github.com/acme/shop.git");
  p.git("remote", "set-url", "origin", "https://github.com/acme/shop.git");
  p.ok("clone", "a");
  p.ok("add", "Redesign cart", "--kind", kind);
  if (kind === "feature") commitSpec(p, 1, { branch: "feature/x" }); // the fact below names feature/x: a feature card needs its spec there (#675)
  if (kind === "feature") p.ok("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 2 }));
  const card = path.join(p.dir, "card.md");
  fs.writeFileSync(card, text);
  p.ok("card", "save", "1", card, "--route", "normal", "--for", "builder");
  p.baseSha = () => p.git("rev-parse", "origin/main").trim(); // origin's base, never the local main
  p.remoteRef = (name) => { try { return gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--verify", "--quiet", `refs/heads/${name}`).trim(); } catch { return null; } };
  p.calls = () => (fs.existsSync(`${p.env.FAKE_GH_FILE}.calls`) ? fs.readFileSync(`${p.env.FAKE_GH_FILE}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  p.refWrites = () => p.calls().filter((args) => args[0] === "api" && /\/git\/refs$/.test(args[1]) && args.some((arg) => arg.startsWith("ref=")));
  p.storyFacts = () => p.facts().filter((fact) => fact.kind === "story-branch");
  return p;
}
const ok = (done) => { assert.equal(done.status, 0, done.stdout + done.stderr); return done.stdout; };

test("open: the first brief of a story with the setting on creates the story branch at the base's sha through the refs API", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  const sha = p.baseSha();
  // an unpushed commit on the local main and one on the worktree's branch: neither is the base
  p.git("commit", "-q", "--allow-empty", "-m", "local main only");
  gitIn(p.wt, "commit", "-q", "--allow-empty", "-m", "worktree only");
  const brief = ok(p.run("card", "brief", "1"));
  assert.equal(p.remoteRef(BRANCH), sha, "origin's story branch sits at origin/main's sha");
  assert.notEqual(sha, p.git("rev-parse", "main").trim());
  assert.notEqual(sha, gitIn(p.wt, "rev-parse", "HEAD").trim());
  const write = p.refWrites();
  assert.equal(write.length, 1, "one refs call");
  assert.equal(write[0][1], "repos/acme/shop/git/refs");
  assert.ok(write[0].includes(`ref=refs/heads/${BRANCH}`) && write[0].includes(`sha=${sha}`), JSON.stringify(write[0]));
  assert.equal(p.git("branch", "--list", "story/*").trim(), "", "no local branch: nothing was pushed from here");
  assert.deepEqual(p.storyFacts().map((fact) => [fact.data.branch, fact.data.sha]), [[BRANCH, sha]]);
  assert.equal(p.item(1).link?.storyBranch, BRANCH);
  assert.match(brief, /^Job card on story #1, branch \S+\./);
  assert.ok(brief.includes(`origin/${BRANCH}`), `the brief names the story branch as the part's base: ${brief}`);
});

test("open: a second brief reuses the branch: no second ref written, no second fact, the same branch named", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  ok(p.run("card", "brief", "1"));
  const second = ok(p.run("card", "brief", "1"));
  assert.equal(p.refWrites().length, 1, "still the one refs call");
  assert.equal(p.storyFacts().length, 1, "still the one story-branch fact");
  assert.ok(second.includes(`origin/${BRANCH}`), second);
});

test("open: an existing branch at a sha the base contains is reused, and linked", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  gitIn(p.wt, "push", "-q", "origin", `main:refs/heads/${BRANCH}`);
  const brief = ok(p.run("card", "brief", "1"));
  assert.equal(p.refWrites().length, 0, "nothing to create");
  assert.equal(p.item(1).link?.storyBranch, BRANCH);
  assert.ok(brief.includes(`origin/${BRANCH}`), brief);
});

test("open: an existing branch with other commits and no link refuses, naming it; nothing recorded", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  fs.writeFileSync(path.join(p.wt, "other.txt"), "someone else's work\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-q", "-m", "other work");
  gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/${BRANCH}`);
  const done = p.run("card", "brief", "1");
  assert.equal(done.status, 1, done.stdout);
  assert.ok(done.stderr.includes(BRANCH), done.stderr);
  assert.doesNotMatch(done.stdout, /Job card/);
  assert.equal(p.storyFacts().length, 0);
  assert.equal(p.item(1).link?.storyBranch, undefined);
});

test("open: GitHub unreachable refuses the brief: no fallback to the base, nothing recorded", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  p.env.FAKE_GH_DOWN = "1";
  const done = p.run("card", "brief", "1");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /story branch/i);
  assert.doesNotMatch(done.stdout, /Job card/, "no brief against the base");
  assert.equal(p.storyFacts().length, 0);
  assert.equal(p.remoteRef(BRANCH), null);
  assert.equal(p.item(1).link?.storyBranch, undefined, "no link before the API answered");
});

test("open: a branch deleted on GitHub after the first brief refuses the next brief, naming it missing; no ref is written", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  ok(p.run("card", "brief", "1"));
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "-d", `refs/heads/${BRANCH}`);
  const done = p.run("card", "brief", "1");
  assert.equal(done.status, 1, done.stdout);
  assert.ok(done.stderr.includes(BRANCH) && /missing|deleted/i.test(done.stderr), done.stderr);
  assert.equal(p.refWrites().length, 1, "never re-created at the base: that would drop the merged parts");
  assert.equal(p.remoteRef(BRANCH), null);
});

test("open: another branch whose name starts with ours (…-old, other commits) neither blocks nor is reused", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  fs.writeFileSync(path.join(p.wt, "old.txt"), "an older story\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-q", "-m", "old work");
  gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/${BRANCH}-old`);
  const old = p.remoteRef(`${BRANCH}-old`);
  const sha = p.baseSha();
  const brief = ok(p.run("card", "brief", "1"));
  assert.equal(p.remoteRef(BRANCH), sha, "our branch is made at the base");
  assert.equal(p.remoteRef(`${BRANCH}-old`), old, "the other branch is untouched");
  assert.equal(p.item(1).link?.storyBranch, BRANCH);
  assert.ok(brief.includes(`origin/${BRANCH}`) && !brief.includes(`${BRANCH}-old`), brief);
});

test("open: a story whose card names a screen file opens its branch by the rule, with no switch typed", T, (t) => {
  const card = require("../helpers/card").smallCard({ files: ["web/index.html"], know: [["Spec", "`docs/specs/words.md`: the words"]] });
  const p = setup(t, { card, config: { ui: { files: ["**/*.html"] } } });
  fs.mkdirSync(path.join(p.wt, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.wt, "docs", "specs", "words.md"), '# Words (story #1)\n\nWords: "Save" → "Store" (owner confirmed)\n'); // a screen card's brief needs a confirmed target
  const sha = p.baseSha();
  const brief = ok(p.run("card", "brief", "1"));
  assert.equal(p.remoteRef(BRANCH), sha);
  assert.ok(brief.includes(`origin/${BRANCH}`), brief);
});

test("open: a story with the setting off makes no branch and its brief is the one line of today", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "off");
  const brief = ok(p.run("card", "brief", "1")).trim();
  assert.match(brief, /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1(\nChain: [\w, -]+)?$/); // the Chain line is #438's
  assert.equal(p.refWrites().length, 0);
  assert.equal(p.storyFacts().length, 0);
});
