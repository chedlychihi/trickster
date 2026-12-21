// #764: channel "dev" means "this project takes dev versions of trickster", never "this project releases". The release
// step (Version commit, tag, dev pin update) runs only for a project that already publishes dev versions: its base has
// .claude-plugin/plugin.json and origin has a v<x.y.z>-dev.<N> tag. Every other project merges as a release one does.
// The publishing side: test/ship/setup-install-part3.test.js and the dev trains. `ship` never calls the step.
const test = require("node:test");
const assert = require("node:assert/strict");
const { train, say } = require("../helpers/merge-train");
const { gtrain, GITHUB } = require("../helpers/github-train");
const { savedPin, publicEnv, flowFiles } = require("../helpers/ci-flow");
const { both, fastClock } = require("../helpers/ci-clock");
const { claudeHome } = require("../helpers/dev-pin");
const { put, read } = require("../helpers/ship");

const T = { timeout: 240000 };
const json = `${JSON.stringify({ name: "shop", version: "2.0.0" }, null, 2)}\n`;
const NOTHING = { files: {}, tags: [] };
const PLUGIN = { files: { "package.json": json, ".claude-plugin/plugin.json": json }, tags: ["v2.0.0"] };
const OWN_DEV_TAGS = { files: { "package.json": json }, tags: ["v2.0.0", "v2.0.1-dev.1"] };

/** `shape`'s tags on origin's base, the fake claude wired in (never the real one), and what must stay as it was */
function ordinary(t, p, shape) {
  for (const tag of shape.tags) p.git("tag", tag, p.base);
  if (shape.tags.length) p.git("push", "-q", "origin", "--tags");
  const claude = claudeHome(t, { main: p.main, from: "0.1.2", to: "0.1.3-dev.1" });
  Object.assign(p.env, claude.env);
  /** no tag made, no member branch written, no dev pin update */
  p.nothingReleased = () => {
    assert.deepEqual(p.remoteGit("tag", "--list").split("\n").filter(Boolean), shape.tags, "no new tag");
    p.heads.forEach((head, at) => assert.ok([null, head].includes(p.tipOf(`feature/pr${at + 1}`)), `no commit on PR ${at + 1}'s branch (gone with the merge's cleanup, or as it was)`));
    assert.deepEqual([claude.calls(), claude.updates()], [[], []], "the plugin is not moved by this merge");
    assert.doesNotMatch(p.remoteGit("log", "--format=%s", `${p.base}..refs/heads/main`), /^Version /m);
  };
  return p;
}
const local = (t, shape, prs = [{}]) => ordinary(t, train(t, prs, { channel: "dev", base: shape.files }), shape);

/** `merge 1` exited 0, merged PR #1 at its own head, released nothing */
function mergedPlain(p, run) {
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(p.merges()[0].head, p.heads[0], "merged at the PR's own head");
  p.nothingReleased();
}

test("dev channel: a project with no version files merges at the PR's head, no version commit, no tag", T, (t) => {
  const p = local(t, NOTHING);
  mergedPlain(p, p.merge());
});

test("dev channel: a plugin that never made a dev tag gets no unasked version commit", T, (t) => {
  const p = local(t, PLUGIN);
  mergedPlain(p, p.merge());
});

test("dev channel: a project that is no plugin merges though it has -dev tags of its own", T, (t) => {
  const p = local(t, OWN_DEV_TAGS);
  mergedPlain(p, p.merge());
});

test("dev channel: an ordinary project's fork PR is not refused for a version commit it never gets", T, (t) => {
  const p = local(t, NOTHING);
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, isCrossRepository: true }))));
  mergedPlain(p, p.merge());
});

test("dev channel on the GitHub CI route: an ordinary project's merge <pr> merges at the PR's head", T, (t) => {
  const p = ordinary(t, train(t, [{}], { channel: "dev", prGate: GITHUB, base: flowFiles() }), NOTHING);
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  put(p.dir, "github.json.statuses", "{}");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  fastClock(p);
  mergedPlain(p, p.merge());
});

test("dev channel: an ordinary project's merge train merges every PR, no version commit, no tag", T, (t) => {
  const p = local(t, NOTHING, [{}, {}]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.deepEqual(p.merges().map((one) => one.head), p.heads);
  p.nothingReleased();
});

test("dev channel: an ordinary project's GitHub merge train merges every PR, no version commit, no tag", T, (t) => {
  const p = ordinary(t, gtrain(t, [{}, {}], { channel: "dev", base: PLUGIN.files }), PLUGIN);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.merges().length, 1, "the one train PR");
  for (const head of p.heads) assert.ok(p.ancestor(head), `${head} is on the base`);
  p.nothingReleased();
});
