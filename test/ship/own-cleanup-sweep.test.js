// #877 part 2 (docs/specs/own-cleanup.md, values 4 and 9; journeys own-cleanup 4): the sweep `trickster cleanup [--dry-run]`,
// by hand and when the line is reached (#1191: "Batch done" is gone). Interface chosen by these tests (the spec leaves the wording;
// the builder follows it): new scripts/story/cleanup.js with main(args) behind `trickster cleanup`; `trickster story orchestrate`, when it says
// "Line reached", calls the same sweep with `auto`. Printed, one line per kind, in this form: `<kind>: <n> removed, <n> kept` for the kinds `worktrees`,
// `branches`, `GitHub branches`, `saved versions`, `agents` and `runs`; then at most 5 lines `  kept <what>: <reason>` and,
// for the rest, `  +<n> more`. `--dry-run` prints the same lines (after `Dry run: nothing removed`) and removes nothing.
// The first sweep in a clone (line reached, also unattended) removes nothing and prints `First sweep in this clone: nothing
// removed. Run: trickster cleanup` above the same list; once `trickster cleanup` (not --dry-run) ran there, the line reached
// sweeps by itself. A second sweep while one runs: `Another sweep is running (pid <n>)`, nothing removed (the lock file is
// <state>/cleanup.lock, as withLock writes it). Fixture: test/helpers/own-sweep.js (temp repositories, bare remote, fake gh).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { sweeping } = require("../helpers/own-sweep");

const NORMAL = (cleanup) => ({ work: { profiles: { normal: { cleanup } } } });
const ready = (p, opts) => { p.mergedOn(1, opts); p.age(); }; // PR #1 merged on GitHub; its folder quiet for 5 hours
const FIRST = /^First sweep in this clone: nothing removed\. Run: trickster cleanup$/m;

test("line reached, first sweep in the clone: prints the list and the command, removes nothing", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  const run = p.lineReached();
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^Line reached: /m, "orchestrate itself still ran");
  assert.match(run.stdout, FIRST);
  assert.match(run.stdout, /^worktrees: 1 removed, \d+ kept$/m, "the list says what would go");
  assert.match(run.stdout, /^  would remove branch feature\/pr1$/m, "and names it");
  p.stays();
});

// #1191: the line reached sweeps only for the main conversation with the user there; an agent or Away sweeps nothing
test("line reached, unattended (Away): no sweep at all", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  p.away();
  const run = p.lineReached();
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(run.stdout, /First sweep|^worktrees:/m);
  p.stays();
});

test("a line that is not reached sweeps nothing", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { prs: 2 });
  ready(p);
  assert.equal(p.sweep("--dry-run").status, 0);
  assert.equal(p.run("story", ["line", "after", "2"]).status, 0);
  const run = p.run("story", ["orchestrate"]);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(run.stdout, /First sweep|^worktrees:/m);
  p.stays();
});

test("`trickster cleanup` by hand removes a PR merged on GitHub: the folder and both branches, one line per kind", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.gone();
  assert.match(run.stdout, /^worktrees: 1 removed, \d+ kept$/m);
  assert.match(run.stdout, /^branches: 1 removed, \d+ kept$/m);
  assert.match(run.stdout, /^GitHub branches: 1 removed, \d+ kept$/m);
  assert.doesNotMatch(run.stdout, FIRST, "by hand it is not a first sweep");
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n", "never through a link");
});

test("after `trickster cleanup` ran in the clone, the line reached sweeps by itself", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { prs: 2 });
  ready(p);
  assert.equal(p.sweep().status, 0);
  p.gone(1);
  p.mergedOn(2);
  p.age(p.treeOf(2));
  const run = p.lineReached(1, 2);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(run.stdout, FIRST);
  assert.match(run.stdout, /^worktrees: 1 removed, \d+ kept$/m);
  p.gone(2);
});

test("`--dry-run` prints the same lines and removes nothing; it does not count as the first real sweep", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  const run = p.sweep("--dry-run");
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^Dry run: nothing removed$/m);
  assert.match(run.stdout, /^worktrees: 1 removed, \d+ kept$/m);
  assert.match(run.stdout, /^GitHub branches: 1 removed, \d+ kept$/m);
  p.stays();
  assert.match(p.lineReached().stdout, FIRST, "the line reached afterwards is still the first sweep");
  p.stays();
});

// journey tidy-names (docs/specs/tidy-once.md)
test("`--dry-run` names every folder and branch that would go, more than 5 too, and removes nothing", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  const loose = ["a", "b", "c"].map((name) => path.join(p.dir, `loose ${name} é`));
  for (const folder of loose) { p.git("worktree", "add", "-q", "--detach", folder, p.base); p.age(folder); }
  const run = p.sweep("--dry-run");
  assert.equal(run.status, 0, p.say(run));
  const real = (name) => (/^(GitHub )?branch /.test(name) ? name : fs.existsSync(name) ? fs.realpathSync.native(name) : name);
  const named = [...run.stdout.matchAll(/^  would remove (.+?)\r?$/gm)].map((one) => real(one[1]));
  const wanted = [p.tree, ...loose, "branch feature/pr1", "GitHub branch feature/pr1"].map(real);
  assert.deepEqual(wanted.filter((one) => !named.includes(one)), [], p.say(run));
  p.stays();
  for (const folder of loose) assert.ok(fs.existsSync(folder), folder);
});

// value 4: a tip in the base is not enough on its own
for (const [name, file, why] of [["an uncommitted change", "A/pr1.txt", "a changed file in it"], ["an untracked file", "new é.txt", "an untracked file in it"]]) {
  test(`sweep: a local tip in the base with ${name} stays`, { timeout: 120000 }, (t) => {
    const p = sweeping(t);
    p.mergedOn(1);
    const sha = p.teammate(1); // the local branch is one commit behind the merged head
    const prs = JSON.parse(fs.readFileSync(p.file, "utf8"));
    fs.writeFileSync(p.file, JSON.stringify([{ ...prs[0], headRefOid: sha }]));
    p.remoteGit("update-ref", "refs/heads/main", sha);
    fs.writeFileSync(path.join(p.tree, file), "unsaved\n");
    p.age();
    const run = p.sweep();
    assert.equal(run.status, 0, p.say(run));
    // the folder and local branch hold the work; the GitHub branch is at the merged head and goes, as before
    assert.equal(fs.readFileSync(path.join(p.tree, file), "utf8"), "unsaved\n", p.say(run));
    assert.ok(p.branches().includes("feature/pr1"), p.say(run));
    assert.ok(run.stdout.includes(why), p.say(run));
  });
}

test("sweep: a story without a merged PR stays, though its local tip is in the base", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  p.remoteGit("update-ref", "refs/heads/main", p.heads[0]);
  p.age();
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.match(run.stdout, /PR #1 is not merged on GitHub/);
});

test("a squash merge is named, not removed: `merged as a new commit, remove by hand`", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p, { move: false });
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.match(run.stdout, /^worktrees: 0 removed, [1-9]\d* kept$/m);
  assert.match(run.stdout, /^  kept [^\n]*: merged as a new commit, remove by hand$/m);
});

test("knob local: the folder and the local branch go, GitHub branches stay and the list says why", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { config: NORMAL("local") });
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.existsSync(p.tree), false);
  assert.ok(!p.branches().includes("feature/pr1"));
  assert.ok(p.remoteBranches().includes("feature/pr1"), "GitHub branches stay");
  assert.match(run.stdout, /^GitHub branches: 0 removed, [1-9]\d* kept$/m);
  assert.match(run.stdout, /^  kept [^\n]*: [^\n]*cleanup/m);
});

test("knob off: the line reached removes nothing and says nothing of a sweep, not even a first one; the command by hand works", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { config: NORMAL("off") });
  ready(p);
  const done = p.lineReached();
  assert.equal(done.status, 0, p.say(done));
  assert.doesNotMatch(done.stdout, /First sweep|^worktrees:/m);
  p.stays();
  const by = p.sweep();
  assert.equal(by.status, 0, p.say(by));
  p.gone();
});

test("a teammate's merged branch, no story in this clone: not named, not touched", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  p.git("branch", "feature/teammate-work", p.base);
  p.git("push", "-q", "origin", "feature/teammate-work");
  p.addPrs({ number: 9, state: "MERGED", title: "Theirs", body: "", headRefName: "feature/teammate-work", headRefOid: p.base, baseRefName: "main",
    url: "https://example.test/pr/9", isCrossRepository: false, createdAt: "2026-11-01T09:00:00.000Z", mergedAt: "2026-11-02T09:00:00.000Z" });
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(p.branches().includes("feature/teammate-work") && p.remoteBranches().includes("feature/teammate-work"));
  assert.doesNotMatch(p.say(run), /teammate|#9\b/);
});

test("two sweeps never run at the same time: a sweep that finds one running removes nothing and says so; its lock is gone after a sweep", { timeout: 120000 }, async (t) => {
  const p = sweeping(t);
  ready(p);
  const holder = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { windowsHide: true, stdio: "ignore" });
  t.after(() => { if (holder.exitCode === null) holder.kill(); });
  await new Promise((resolve, reject) => { holder.once("spawn", resolve); holder.once("error", reject); });
  const lock = path.join(p.state, "cleanup.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: holder.pid, at: new Date().toISOString() }));
  const refused = p.sweep();
  assert.match(p.say(refused), /Another sweep is running \(pid \d+\)/);
  p.stays();
  assert.ok(fs.existsSync(lock), "the other sweep's lock is not taken over");
  holder.kill();
  await new Promise((resolve) => (holder.exitCode === null && holder.signalCode === null ? holder.once("exit", resolve) : resolve()));
  fs.rmSync(lock, { force: true });
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.gone();
  assert.equal(fs.existsSync(lock), false, "released at the end");
});

test("line reached: an agent's orchestrate sweeps nothing", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ready(p);
  assert.match(p.lineReached().stdout, FIRST, "the main conversation's sweep");
  p.env.TRICKSTER_AGENT = "builder";
  const run = p.run("story", ["orchestrate"]);
  delete p.env.TRICKSTER_AGENT;
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^Line reached: /m);
  assert.doesNotMatch(run.stdout, /First sweep|^worktrees:/m);
});
