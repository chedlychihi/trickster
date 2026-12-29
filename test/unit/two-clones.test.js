// Journey two clones (docs/specs/trickster.md, Test plan; Flow 5): two temp clones of one fake remote, each with its
// own story list in its own .trickster/; ids carry the clone's letter outside the clone (a-7), the watcher reads the
// merged PRs of the (faked) GitHub and records the merged fact in each clone, a PR for a story the clone lacks becomes
// a foreign story, and a clone offline for a week catches up once.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, minimalConfig, gitIn } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const DAY = 86400000;

/** One fake remote (a bare repository) and two clones of it, a and b; GitHub's PRs in prs.json */
function clones(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster clones é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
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
    const stories = () => require("../../scripts/story/store").openStore(main).read(); // derived stage and closedBy, as the commands read it
    run("clone", letter);
    return { main, run, state, facts, stories };
  };
  const setPrs = (list) => fs.writeFileSync(prs, JSON.stringify(list));
  const calls = () => fs.readFileSync(`${prs}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { dir, a: clone("a"), b: clone("b"), setPrs, calls, env };
}

const merged = (number, title, branch, mergedAt = new Date().toISOString()) => ({ number, state: "MERGED", title, headRefName: branch, baseRefName: "main", mergedAt, mergeCommit: { oid: String(number).repeat(40).slice(0, 40) } });

const Watcher = require("../../scripts/story/watcher");
const View = require("../../scripts/story/view");
const Facts = require("../../scripts/story/facts");
const MERGED_AT = "2026-01-02T12:00:00.000Z";
function missed(t, rows = [{}], { branch = "fix/a-99-old", at = MERGED_AT } = {}) {
  const p = clones(t), store = require("../../scripts/story/store").openStore(p.a.main);
  const pr = merged(90, "Merged work", branch, at);
  const saved = store.change((list) => ({ status: 200, list: { ...list, inboxRepaired: true,
    items: rows.map((row, i) => ({ id: i + 1, title: `Work ${i + 1}`, link: { pr: 90, branch }, ...row })) } }));
  assert.equal(saved.error, undefined);
  fs.writeFileSync(p.a.state("sync.json"), JSON.stringify({ lastSync: new Date().toISOString() }));
  p.setPrs([pr]);
  return { ...p, store, pr, tick: () => Watcher.tick(store, { env: { ...process.env, ...p.env } }) };
}

test("a matching non-Inbox PR and branch link wins over the branch's other story ref", { timeout: 120000 }, () => {
  const pr = merged(90, "Merged work", "fix/a-1-old");
  const items = [{ id: 1 }, { id: 2, link: { pr: 90, branch: pr.headRefName } }];
  const found = Watcher.factsOf({ items }, [pr], [], "a");
  assert.deepEqual(found.facts.map((fact) => [fact.story, fact.data.pr]), [["a-2", 90]]);
  assert.deepEqual(found.foreign, []);
});

test("factsOf leaves a story open when a fork's PR only carries its branch name", () => {
  const pr = { ...merged(90, "Fix the cart", "fix/cart"), isCrossRepository: true };
  const found = Watcher.factsOf({ items: [{ id: 1, link: { branch: "fix/cart" } }] }, [pr], [], null);
  assert.deepEqual(found.facts, []);
});

test("factsOf leaves a story that records another PR open, and marks the one that records this PR", () => {
  const mine = merged(7, "Fix the cart", "fix/cart"), old = { id: 1, link: { branch: "fix/cart", pr: 3 } };
  assert.deepEqual(Watcher.factsOf({ items: [old] }, [mine], [], null).facts, [], "a branch story that records another PR");
  assert.deepEqual(Watcher.factsOf({ items: [old, { id: 2, link: { branch: "fix/cart", pr: 7 } }] }, [mine], [], null).facts.map((one) => one.story), ["2"]);
});

test("a full fresh tick repairs an old missed merge under the lock, dated by mergedAt, once", { timeout: 120000 }, (t) => {
  const p = missed(t), append = Facts.appendFact;
  t.mock.method(Facts, "appendFact", (file, fact, now) => {
    if (fact.kind === "merged") assert.ok(fs.existsSync(`${p.store.file}.lock`), "merge append holds the store lock");
    return append(file, fact, now);
  });
  assert.equal(p.tick().recorded, 1);
  const fact = p.a.facts().find((one) => one.kind === "merged"), item = p.a.stories().items[0];
  assert.deepEqual([fact.story, fact.data.pr, fact.data.at, fact.data.base], ["a-1", 90, MERGED_AT, "main"]);
  assert.deepEqual([item.stage, item.doneAt, item.resolution.at], ["done", MERGED_AT, MERGED_AT]);
  const view = View.readView(p.store.dir);
  assert.deepEqual([view.prs[90].mergedAt, view.prs[90].baseRefName], [MERGED_AT, "main"]);
  const fields = p.calls().find((call) => call.includes("all"));
  assert.match(fields[fields.indexOf("--json") + 1], /mergedAt/);
  assert.match(fields[fields.indexOf("--json") + 1], /baseRefName/);
  assert.equal(p.tick().recorded, 0);
  assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 1);
});

for (const [label, row] of Object.entries({ Inbox: { inbox: true }, held: { hold: { reason: "wait" } },
  "reopened on this PR": { reopenedPr: 90 },
  resolved: { resolution: { kind: "wont-do", by: "you", at: MERGED_AT } }, "linked on another branch": { link: { pr: 90, branch: "fix/other" } } })) {
  test(`old-merge recovery skips a story that is ${label}`, { timeout: 120000 }, (t) => {
    const p = missed(t, [row]);
    assert.equal(p.tick().status, 200);
    assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 0);
    assert.deepEqual(p.a.stories().items[0].resolution, row.resolution);
    if (row.reopenedPr) assert.notEqual(p.a.stories().items[0].stage, "done");
  });
}

test("a saved merged view cannot repair a story when observation fails or now says OPEN", { timeout: 120000 }, (t) => {
  const p = missed(t), view = { at: MERGED_AT, prs: { 90: { state: "MERGED", mergedAt: MERGED_AT } } };
  View.writeView(p.store.dir, view);
  const observe = t.mock.method(View, "observe", () => null);
  assert.equal(p.tick().status, 200);
  assert.deepEqual(View.readView(p.store.dir), view);
  assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 0);
  observe.mock.restore();
  p.setPrs([{ ...p.pr, state: "OPEN", mergedAt: null }]);
  assert.equal(p.tick().status, 200);
  assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 0);
  assert.equal(p.a.stories().items[0].resolution, undefined);
});

for (const [label, at] of [["incremental", new Date().toISOString()], ["historical", MERGED_AT]]) {
  test(`two open stories linking one ${label} PR get no merged fact`, { timeout: 120000 }, (t) => {
    const p = missed(t, [{}, {}], { branch: "fix/a-1-old", at });
    assert.equal(p.tick().status, 200);
    assert.deepEqual(p.a.facts().filter((one) => one.kind === "merged"), []);
    assert.ok(p.a.stories().items.every((item) => !item.resolution));
  });
}

test("a tick interrupted after the merge append resumes without duplicating that fact", { timeout: 120000 }, (t) => {
  const p = missed(t), append = Facts.appendFact;
  const fault = t.mock.method(Facts, "appendFact", (...args) => {
    append(...args);
    if (args[1].kind === "merged") throw new Error("interrupted after append");
  });
  assert.throws(p.tick, /interrupted after append/);
  fault.mock.restore();
  assert.equal(p.tick().status, 200);
  assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 1);
  assert.equal(p.a.stories().items[0].stage, "done");
});

test("two simultaneous ticks recover a missed merge only once", { timeout: 120000 }, async (t) => {
  const p = missed(t);
  const run = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, "story", "watch", "--once"], { cwd: p.a.main, windowsHide: true,
      env: { ...process.env, ...p.env }, stdio: "ignore" });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`watch exited ${code}`)));
  });
  await Promise.all([run(), run()]);
  assert.equal(p.a.facts().filter((one) => one.kind === "merged").length, 1);
  assert.equal(p.a.stories().items[0].stage, "done");
});

test("1. both clones add a story offline: no collision; clone a's PR title, branch and facts carry a-<n>; the config holds no clone id", (t) => {
  const { a, b } = clones(t);
  assert.match(a.run("add", "Add the cart page", "--kind", "feature"), /Added .* \(#1\)/);
  assert.match(b.run("add", "Fix the login"), /Added .* \(#1\)/);
  assert.deepEqual(a.run("pr-name", "1").trim().split("\n"), ["feature/a-1-add-the-cart-page", "a-1: Add the cart page"]);
  assert.deepEqual(b.run("pr-name", "1").trim().split("\n"), ["fix/b-1-fix-the-login", "b-1: Fix the login"]);
  a.run("fact", "1", "agent-started", "--force", "test setup: no tool wrote it", "--data", '{"role":"builder","branch":"feature/a-1-add-the-cart-page"}');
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
  const before = Date.now(); // the catch-up run starts after this: an order, never a time limit (#64)
  b.run("watch", "--once");
  assert.match(calls().map((call) => call.join(" ")).filter((call) => /--state closed/.test(call)).at(-1), new RegExp(`--search closed:>=${ago(9).slice(0, 10)}`), "asks GitHub from a day before the last sync");
  const factsAfter = b.facts().filter((fact) => fact.kind === "merged");
  assert.deepEqual(factsAfter.map((fact) => fact.data.pr).sort((x, y) => x - y), [10, 11, 12]);
  assert.deepEqual(b.stories().foreign.map((one) => one.ref).sort(), ["a-2", "a-3"]);
  assert.equal(b.stories().items[0].stage, "done");
  b.run("watch", "--once");
  assert.equal(b.facts().filter((fact) => fact.kind === "merged").length, 3, "a second run records nothing again");
  assert.equal(b.stories().foreign.length, 2);
  assert.ok(Date.parse(JSON.parse(fs.readFileSync(b.state("sync.json"), "utf8")).lastSync) >= before, "the last sync moved to the catch-up run");
});

test("2. GitHub unreachable: the watcher says so, records nothing, keeps its last sync", (t) => {
  const { a } = clones(t);
  a.run("add", "x");
  const run = spawnSync(process.execPath, [CLI, "story", "watch", "--once"], { cwd: a.main, encoding: "utf8", windowsHide: true, env: { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: path.join(a.main, "..", "prs.json"), FAKE_GH_DOWN: "1" } });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /GitHub not read/);
  assert.equal(fs.existsSync(a.state("sync.json")), false);
});

test("4. a changed command needs clone b's approval once; refusal names it without running it", (t) => {
  const { a, b } = clones(t);
  const { record, isApproved } = require("../../scripts/lanes/approval");
  const command = `"${process.execPath}" "lane.js"`;
  const changed = `${command} --new`;
  const trust = (clone) => path.join(clone.main, ".git", "trickster");
  record(trust(a), changed);
  assert.equal(isApproved(trust(b), changed), false);
  record(trust(b), command);
  const config = { lanes: [{ name: "unit", command: changed, files: ["**"] }] };
  fs.writeFileSync(path.join(b.main, "trickster.config.json"), minimalConfig(config));
  fs.writeFileSync(path.join(b.main, "lane.js"), "require('node:fs').writeFileSync('ran', 'yes')");
  const run = spawnSync(process.execPath, [CLI, "check", "--all"], { cwd: b.main, encoding: "utf8", shell: false, windowsHide: true });
  assert.equal(run.status, 1); assert.match(run.stderr, /Unapproved lanes/);
  assert.ok(run.stderr.includes(changed));
  assert.match(run.stderr, /approve unit\b/);
  assert.equal(fs.existsSync(path.join(b.main, "ran")), false);
  record(trust(b), changed);
  assert.equal(isApproved(trust(b), changed), true);
});
