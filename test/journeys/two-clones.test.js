// Journey two clones (docs/specs/trickster.md, Test plan; Flow 5): two temp clones of one fake remote, each with its
// own story list in its own .trickster/; ids carry the clone's letter outside the clone (a-7), the watcher reads the
// merged PRs of the (faked) GitHub and records the merged fact in each clone, a PR for a story the clone lacks becomes
// a foreign story, and a clone offline for a week catches up once.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig, gitIn } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const DAY = 86400000;

/** One fake remote (a bare repository) and two clones of it, a and b; GitHub's PRs in prs.json */
function clones(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster clones é "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const remote = path.join(dir, "remote.git");
  gitIn(dir, "init", "-q", "--bare", "-b", "main", remote);
  const seed = path.join(dir, "seed");
  fs.mkdirSync(seed);
  gitIn(seed, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(seed, "trickster.config.json"), minimalConfig({ project: { name: "shop-web", owner: "someone" } }));
  fs.writeFileSync(path.join(seed, ".gitignore"), ".trickster/\n");
  gitIn(seed, "add", "-A");
  gitIn(seed, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "start");
  gitIn(seed, "push", "-q", remote, "main");
  const prs = path.join(dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const env = { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: prs };
  const clone = (letter) => {
    const main = path.join(dir, `clone ${letter}`);
    gitIn(dir, "clone", "-q", remote, main);
    const run = (...args) => {
      const done = spawnSync(process.execPath, [CLI, "story", ...args], { cwd: main, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
      assert.equal(done.status, 0, `${letter}: story ${args.join(" ")}: ${done.stderr}`);
      return done.stdout;
    };
    const state = (name) => path.join(main, ".trickster", name);
    const facts = () => (fs.existsSync(state("facts.jsonl")) ? fs.readFileSync(state("facts.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
    const stories = () => JSON.parse(fs.readFileSync(state("stories.json"), "utf8"));
    run("clone", letter);
    return { main, run, state, facts, stories };
  };
  const setPrs = (list) => fs.writeFileSync(prs, JSON.stringify(list));
  const calls = () => fs.readFileSync(`${prs}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { dir, a: clone("a"), b: clone("b"), setPrs, calls };
}

const merged = (number, title, branch, mergedAt = new Date().toISOString()) => ({ number, state: "MERGED", title, headRefName: branch, baseRefName: "main", mergedAt, mergeCommit: { oid: String(number).repeat(40).slice(0, 40) } });

test("1. both clones add a story offline: no collision; clone a's PR title, branch and facts carry a-<n>; the config holds no clone id", (t) => {
  const { a, b } = clones(t);
  assert.match(a.run("add", "Add the cart page", "--kind", "feature"), /Added #1/);
  assert.match(b.run("add", "Fix the login"), /Added #1/);
  assert.deepEqual(a.run("pr-name", "1").trim().split("\n"), ["feature/a-1-add-the-cart-page", "a-1: Add the cart page"]);
  assert.deepEqual(b.run("pr-name", "1").trim().split("\n"), ["fix/b-1-fix-the-login", "b-1: Fix the login"]);
  a.run("fact", "1", "agent-started", "--data", '{"role":"builder","branch":"feature/a-1-add-the-cart-page"}');
  assert.deepEqual(a.facts().map((fact) => fact.story), ["a-1", "a-1"]);
  assert.deepEqual(b.facts().map((fact) => fact.story), ["b-1"]);
  const config = fs.readFileSync(path.join(a.main, "trickster.config.json"), "utf8");
  assert.doesNotMatch(config, /clone/i);
  assert.equal(JSON.parse(fs.readFileSync(a.state("clone.json"), "utf8")).cloneId, "a");
  assert.equal(gitIn(a.main, "status", "--porcelain").trim(), "", "the state folder is gitignored");
});

test("2. a PR merged from clone a: the merged fact in each clone; b shows a's story as a-1, a foreign story; a PR for b's story closes it in b", (t) => {
  const { a, b, setPrs } = clones(t);
  a.run("add", "Add the cart page", "--kind", "feature");
  b.run("add", "Fix the login");
  setPrs([merged(5, "a-1: Add the cart page", "feature/a-1-add-the-cart-page"), merged(6, "b-1: Fix the login", "fix/b-1-fix-the-login"),
    { number: 7, state: "OPEN", title: "a-2: open", headRefName: "feature/a-2-open" }]);
  a.run("watch", "--once");
  b.run("watch", "--once");
  const storyA = a.stories().items.find((item) => item.id === 1);
  assert.deepEqual([storyA.stage, storyA.link.pr, storyA.closedBy.by], ["done", 5, "merge"]);
  assert.deepEqual(a.facts().filter((fact) => fact.kind === "merged").map((fact) => [fact.story, fact.data.pr]).sort(), [["a-1", 5], ["b-1", 6]]);
  assert.deepEqual(a.stories().foreign.map((one) => one.ref), ["b-1"]);
  const storyB = b.stories().items.find((item) => item.id === 1);
  assert.deepEqual([storyB.stage, storyB.link.pr], ["done", 6]);
  assert.deepEqual(b.facts().filter((fact) => fact.kind === "merged").map((fact) => [fact.story, fact.data.pr]).sort(), [["a-1", 5], ["b-1", 6]]);
  const foreign = b.stories().foreign;
  assert.deepEqual(foreign.map(({ ref, title, pr, branch }) => ({ ref, title, pr, branch })), [{ ref: "a-1", title: "Add the cart page", pr: 5, branch: "feature/a-1-add-the-cart-page" }]);
  assert.match(b.run("list"), /Other clone \(1\):\s+a-1 Add the cart page → PR #5/);
});

test("3. clone b offline for a week: its next run catches up every merged PR since its last sync, once", (t) => {
  const { b, setPrs, calls } = clones(t);
  b.run("add", "Fix the login");
  b.run("watch", "--once");
  const sync = JSON.parse(fs.readFileSync(b.state("sync.json"), "utf8"));
  fs.writeFileSync(b.state("sync.json"), JSON.stringify({ ...sync, lastSync: new Date(Date.now() - 8 * DAY).toISOString() }));
  const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
  setPrs([merged(10, "a-2: Cart totals", "feature/a-2-cart-totals", ago(6)), merged(11, "b-1: Fix the login", "fix/b-1-fix-the-login", ago(3)),
    merged(12, "a-3: Docs", "docs/a-3-docs", ago(1)), merged(2, "a-1: Long ago", "feature/a-1-long-ago", ago(30))]);
  b.run("watch", "--once");
  assert.match(calls().at(-1).join(" "), new RegExp(`--search closed:>=${ago(9).slice(0, 10)}`), "asks GitHub from a day before the last sync");
  const factsAfter = b.facts().filter((fact) => fact.kind === "merged");
  assert.deepEqual(factsAfter.map((fact) => fact.data.pr).sort((x, y) => x - y), [10, 11, 12]);
  assert.deepEqual(b.stories().foreign.map((one) => one.ref).sort(), ["a-2", "a-3"]);
  assert.equal(b.stories().items[0].stage, "done");
  b.run("watch", "--once");
  assert.equal(b.facts().filter((fact) => fact.kind === "merged").length, 3, "a second run records nothing again");
  assert.equal(b.stories().foreign.length, 2);
  assert.ok(Date.parse(JSON.parse(fs.readFileSync(b.state("sync.json"), "utf8")).lastSync) > Date.now() - 60000, "the last sync moved to now");
});

test("2. GitHub unreachable: the watcher says so, records nothing, keeps its last sync", (t) => {
  const { a } = clones(t);
  a.run("add", "x");
  const run = spawnSync(process.execPath, [CLI, "story", "watch", "--once"], { cwd: a.main, encoding: "utf8", windowsHide: true, env: { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: path.join(a.main, "..", "prs.json"), FAKE_GH_DOWN: "1" } });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /GitHub not read/);
  assert.equal(fs.existsSync(a.state("sync.json")), false);
});

test("4. a changed command needs clone b's approval once; refusal names it without running it", async (t) => {
  const { a, b } = clones(t);
  const { approve, isApproved } = require("../../scripts/lanes/approval");
  const command = `"${process.execPath}" "lane.js"`;
  const changed = `${command} --new`;
  const tty = { isTTY: true, ask: async () => "yes" };
  const trust = (clone) => path.join(clone.main, ".git", "trickster");
  assert.equal(await approve(trust(a), changed, tty), true);
  assert.equal(isApproved(trust(b), changed), false);
  assert.equal(await approve(trust(b), command, tty), true);
  const config = { lanes: [{ name: "unit", command: changed, files: ["**"] }] };
  fs.writeFileSync(path.join(b.main, "trickster.config.json"), minimalConfig(config));
  fs.writeFileSync(path.join(b.main, "lane.js"), "require('node:fs').writeFileSync('ran', 'yes')");
  const run = spawnSync(process.execPath, [CLI, "check", "--all"], { cwd: b.main, encoding: "utf8", shell: false, windowsHide: true });
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /unit: red unapproved/);
  assert.ok(run.stderr.includes(JSON.stringify(changed)));
  assert.equal(fs.existsSync(path.join(b.main, "ran")), false);
  let asked = 0;
  const accept = { isTTY: true, ask: async () => { asked += 1; return "yes"; } };
  assert.equal(await approve(trust(b), changed, accept), true);
  assert.equal(await approve(trust(b), changed, accept), true);
  assert.equal(asked, 1);
});
