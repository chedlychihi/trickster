// #877 part 2 (docs/specs/own-cleanup.md, values 3, 4 and 5; journeys own-cleanup 4 and 5): what the sweep keeps or cannot
// judge, the saved versions, the listed agents and the kept-list limit. The printed lines are described at the top of
// own-cleanup-sweep.test.js (`<kind>: <n> removed, <n> kept`, `  kept <what>: <reason>`, `  +<n> more`). Fixture:
// test/helpers/own-sweep.js. Temp repositories, the fake gh and a bare remote only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { sweeping } = require("../helpers/own-sweep");
const { read } = require("../helpers/ship");

const ready = (p) => { p.mergedOn(1); p.age(); };
const dev = (n) => `0.1.4-dev.${n}`;
const ids = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => dev(from + at));
const KEPT = /^[\w ]+: \d+ removed, (\d+) kept$/gm;
/** the total of kept counts of the kind lines, the `  kept` lines shown and the number after `+<n> more` */
const listed = (run) => ({
  total: [...run.stdout.matchAll(KEPT)].reduce((sum, one) => sum + Number(one[1]), 0),
  shown: (run.stdout.match(/^  kept /gm) || []).length,
  more: Number(/^  \+(\d+) more$/m.exec(run.stdout)?.[1] ?? 0),
});
const pin = (dir, version) => {
  const file = path.join(dir, "trickster.config.json");
  fs.writeFileSync(file, `${JSON.stringify({ ...read(file), pin: version }, null, 2)}\n`);
};

const UNREAD = [
  ["GitHub that cannot be read", /GitHub[^\n]*cannot be read/, { env: { FAKE_GH_DOWN: "1" } }],
  ["a story list that cannot be read", /story list[^\n]*cannot be read/, { setup: (p) => fs.writeFileSync(path.join(p.state, "stories.json"), "{ not json") }],
  ["git that cannot be read (the fetch of the base fails)", /git[^\n]*cannot be read/, { setup: (p) => p.git("remote", "set-url", "origin", path.join(p.dir, "missing é.git")) }],
];
for (const [name, reason, how] of UNREAD) {
  test(`sweep: ${name} removes no worktree and no branch, and says why`, { timeout: 120000 }, (t) => {
    const p = sweeping(t);
    ready(p);
    Object.assign(p.env, how.env);
    how.setup?.(p);
    const run = p.sweep();
    assert.match(p.say(run), reason);
    p.stays();
  });
}

test("the line reached never fails because the sweep cannot read GitHub", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  p.env.FAKE_GH_DOWN = "1";
  const run = p.lineReached();
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^Line reached: /m);
  assert.match(p.say(run), /GitHub[^\n]*cannot be read/, "the sweep said so");
  p.stays();
});

test("an ignored folder with its own git repository and a commit no remote has: the worktree stays and the folder is named, at the sweep", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "nested é/\n");
  const nested = path.join(p.tree, "nested é");
  fs.mkdirSync(nested);
  gitIn(nested, "init", "-q");
  gitIn(nested, "-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "--allow-empty", "-qm", "only here");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(path.join(nested, ".git")), "the nested repository and its commit");
  p.stays();
  assert.match(run.stdout, /^  kept [^\n]*nested é/m);
});

test("the same nested repository, after `trickster merge`: the worktree stays and the Kept line names the folder", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "nested é/\n");
  const nested = path.join(p.tree, "nested é");
  fs.mkdirSync(nested);
  gitIn(nested, "init", "-q");
  gitIn(nested, "-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "--allow-empty", "-qm", "only here");
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(path.join(nested, ".git")));
  assert.match(run.stdout, /^Kept #1: [^\n]*worktree[^\n]*nested é/m);
  assert.doesNotMatch(run.stdout, /^Cleaned up #1:[^\n]*worktree/m);
});

test("a worktree without a branch whose commits are all on a branch, quiet for hours, goes; one that holds a commit no branch has stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { worktree: false });
  const clean = path.join(p.dir, "loose clean é"), holds = path.join(p.dir, "loose holds é");
  p.git("worktree", "add", "-q", "--detach", clean, p.base);
  p.git("worktree", "add", "-q", "--detach", holds, p.base);
  gitIn(holds, "-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "--allow-empty", "-qm", "only this folder has it");
  p.age(clean); p.age(holds);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.existsSync(clean), false, "its commits are on main");
  assert.ok(fs.existsSync(holds), "the only copy of a commit");
  assert.match(run.stdout, /^worktrees: 1 removed, [1-9]\d* kept$/m);
  assert.match(run.stdout, /^  kept [^\n]*loose holds[^\n]*: [^\n]*commit/m);
});

test("a worktree made by hand on a branch no story has is only named, by --dry-run too", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { worktree: false });
  const mine = path.join(p.dir, "by hand é");
  p.git("worktree", "add", "-q", "-b", "feature/by-hand", mine, p.base);
  p.age(mine);
  const dry = p.sweep("--dry-run");
  assert.match(dry.stdout, /^  kept [^\n]*by hand é/m);
  assert.equal(p.sweep().status, 0);
  assert.ok(fs.existsSync(mine) && p.branches().includes("feature/by-hand"));
});

test("a finished agent that stayed listed goes after 12 hours, at once when its story is merged; a young one of an open story stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { prs: 2, worktree: false });
  p.mergedOn(1);
  p.listAgents([
    { role: "builder", job: "#1 PR 1 change", since: p.hoursAgo(1) },
    { role: "builder", job: "#2 PR 2 change", since: p.hoursAgo(13) },
    { role: "reviewer", job: "#2 PR 2 change", since: p.hoursAgo(1) },
  ]);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^agents: 2 removed, 1 kept$/m);
  assert.deepEqual(p.agents().map((one) => one.role), ["reviewer"]);
});

test("`--dry-run` leaves the listed agents as they are", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { prs: 2, worktree: false });
  p.mergedOn(1);
  p.listAgents([{ role: "builder", job: "#1 PR 1 change", since: p.hoursAgo(1) }, { role: "builder", job: "#2 PR 2 change", since: p.hoursAgo(13) }]);
  const run = p.sweep("--dry-run");
  assert.match(run.stdout, /^agents: 2 removed, 0 kept$/m);
  assert.equal(p.agents().length, 2);
});

/** ten saved versions, the clone runs 2 (before it 1); the base's config names 4, a standing worktree's (an old branch's) 3 */
function versions(t) {
  const p = sweeping(t, { worktree: false });
  p.saveVersions(ids(1, 10), { current: dev(2), previous: dev(1) });
  pin(p.main, dev(4));
  const old = path.join(p.dir, "old branch é");
  p.git("worktree", "add", "-q", "-b", "feature/old-pins", old, p.base);
  pin(old, dev(3));
  p.age(old);
  return p;
}

test("saved versions: the newest 5, the current, the one before it and each one a config names stay; the rest go with their sidecar file", { timeout: 120000 }, (t) => {
  const p = versions(t);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.versions(), [1, 2, 3, 4, 6, 7, 8, 9, 10].map(dev).sort(), "dev.5 is the only one nothing keeps");
  assert.equal(fs.existsSync(path.join(p.state, "pkg", `v${dev(5)}.json`)), false, "its record goes with it");
  assert.ok(fs.existsSync(path.join(p.state, "pkg", `v${dev(6)}.json`)));
  assert.match(run.stdout, /^saved versions: 1 removed, 9 kept$/m);
  assert.equal(read(path.join(p.state, "pkg", "current.json")).version, dev(2), "current.json is not touched");
});

test("saved versions: `--dry-run` prints the same count and removes nothing", { timeout: 120000 }, (t) => {
  const p = versions(t);
  const run = p.sweep("--dry-run");
  assert.match(run.stdout, /^saved versions: 1 removed, 9 kept$/m);
  assert.deepEqual(p.versions(), ids(1, 10).sort());
});

test("the kept list shows at most 5 with their reason, then `+<n> more` for the rest", { timeout: 120000 }, (t) => {
  const p = versions(t);
  const run = p.sweep();
  const found = listed(run);
  assert.ok(found.total >= 9, p.say(run));
  assert.equal(found.shown, 5, "five shown");
  assert.equal(found.more, found.total - 5, "the rest counted");
  assert.match(run.stdout, /^  kept [^\n]+: \S/m, "each with its reason");
});

test("`--dry-run` with a list of agents or a current.json that does not parse: both files untouched, the lines say they cannot be read", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { worktree: false });
  p.saveVersions(ids(1, 8), { current: dev(2) });
  const agents = path.join(p.state, "agents-active.json"), current = path.join(p.state, "pkg", "current.json");
  fs.writeFileSync(agents, "{ not json");
  fs.writeFileSync(current, "{ not json");
  const run = p.sweep("--dry-run");
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.readFileSync(agents, "utf8"), "{ not json", "the list stays where it is");
  assert.equal(fs.readFileSync(current, "utf8"), "{ not json");
  assert.deepEqual(fs.readdirSync(p.state).filter((name) => /agents-active/.test(name)), ["agents-active.json"], "nothing set aside");
  assert.deepEqual(fs.readdirSync(path.dirname(current)).filter((name) => /^current/.test(name)), ["current.json"], "nothing set aside");
  assert.match(run.stdout, /^agents: 0 removed, 1 kept$/m);
  assert.match(run.stdout, /^  kept agents: [^\n]*cannot be read/m);
  assert.match(run.stdout, /^  kept saved versions: [^\n]*cannot be read/m);
});
