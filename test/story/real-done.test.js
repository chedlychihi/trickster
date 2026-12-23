// docs/specs/story-three-things.md, value 1, journey real-done (#1192): Done means built. Real git merges in throwaway
// projects, GitHub faked; the rows are story-model-rules.md, "Done" and "When it goes back".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { ROOT, gitIn } = require("../helpers/project");

const T = { timeout: 300000 };

/** A project on base main; p.prs is what the fake gh answers, p.branch/p.merge make real commits in the main checkout */
function world(t, env = {}) {
  const p = storyProject(t, { branches: { base: "main" } }, env);
  p.gh = path.join(p.dir, "gh prs é.json");
  p.prs = [];
  Object.assign(p.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: p.gh, ...env });
  const git = (...args) => gitIn(p.main, ...args);
  p.commit = (files, text = "work") => {
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true });
      fs.writeFileSync(path.join(p.main, file), `${text} ${file}\n`);
    }
    git("add", "-A");
    git("commit", "-qm", text);
  };
  p.branch = (name, files) => {
    git("switch", "-q", "-c", name, "main");
    if (files.length) p.commit(files);
    git("switch", "-q", "main");
  };
  p.merge = (name, message) => { git("merge", "-q", "--no-ff", "-m", message, name); return git("rev-parse", "HEAD").trim(); };
  /** the PR as GitHub shows it, written to the fake gh's file */
  p.pr = (number, state, branch, { oid, title = `PR ${number}` } = {}) => {
    const at = new Date().toISOString();
    p.prs = [...p.prs.filter((one) => one.number !== number), { number, state, title, headRefName: branch, baseRefName: "main", closedAt: at,
      mergedAt: state === "MERGED" ? at : null, mergeCommit: oid ? { oid } : null }];
    fs.writeFileSync(p.gh, JSON.stringify(p.prs));
  };
  p.story = (title, number, branch, kind = "chore") => p.ok("add", title, "--kind", kind, "--branch", branch, "--pr", String(number));
  p.watch = () => p.ok("watch", "--once");
  p.stage = (id) => p.item(id).stage;
  /** what the user reads about story `id` */
  p.words = (id) => `${p.ok("list")}\n${p.ok("show", String(id))}\n${p.ok("status", "--no-file")}`;
  return p;
}

test("journey real-done: a merged PR with code is Done, one with only specs or only version files is not, a docs story's document is", T, (t) => {
  const p = world(t);
  const cases = [["Code é", ["src/cart.js"], "chore"], ["Specs é", ["docs/specs/cart.md"], "chore"],
    ["Version é", ["package.json", ".claude-plugin/plugin.json"], "chore"], ["Guide é", ["docs/guide.md"], "docs"]];
  cases.forEach(([title, files, kind], at) => {
    const n = at + 1, branch = `feature/s${n}`;
    p.branch(branch, files);
    p.story(title, n, branch, kind);
    p.pr(n, "MERGED", branch, { oid: p.merge(branch, `Merge pull request #${n}`) });
  });
  p.watch();
  p.watch(); // a second tick changes nothing
  assert.deepEqual([1, 2, 3, 4].map((id) => p.stage(id) === "done"), [true, false, false, true], "code, only specs, only version files, a docs document");
  const merged = p.facts().filter((fact) => fact.kind === "merged");
  assert.deepEqual(merged.map((fact) => [fact.data.pr, fact.data.files]).sort(), [[1, "work"], [2, "specs"], [3, "specs"], [4, "work"]]);
});

test("journey real-done: a closed PR and a reverted merge put the story back with their words, and a reopened story's old PR no longer counts", T, (t) => {
  const p = world(t);
  p.branch("feature/s1", ["src/one.js"]);
  p.story("Closed é", 1, "feature/s1");
  p.pr(1, "CLOSED", "feature/s1");
  p.watch();
  assert.notEqual(p.stage(1), "done");
  assert.match(p.words(1), /PR closed/);

  for (const n of [2, 3]) {
    const branch = `feature/s${n}`;
    p.branch(branch, [`src/s${n}.js`]);
    p.story(`Merged ${n} é`, n, branch);
    p.pr(n, "MERGED", branch, { oid: p.merge(branch, `Merge pull request #${n}`) });
  }
  p.watch();
  assert.deepEqual([p.stage(2), p.stage(3)], ["done", "done"]);

  const git = (...args) => gitIn(p.main, ...args);
  const reverted = p.prs.find((one) => one.number === 2).mergeCommit.oid;
  git("switch", "-q", "-c", "revert-2-feature/s2", "main");
  git("revert", "--no-edit", "-m", "1", reverted);
  git("switch", "-q", "main");
  p.pr(9, "MERGED", "revert-2-feature/s2", { oid: p.merge("revert-2-feature/s2", "Merge pull request #9"), title: 'Revert "PR 2"' });
  p.watch();
  assert.notEqual(p.stage(2), "done", "a reverted story is not Done");
  assert.match(p.words(2), /reverted by PR #?9/);

  p.ok("reopen", "3", "it does not work é");
  p.watch();
  assert.notEqual(p.stage(3), "done", "the old PR no longer counts");
});

test("journey real-done: without GitHub, own commits merged are Done, an empty branch is not, and a squashed branch is asked once for the commit", T, (t) => {
  const p = world(t, { FAKE_GH_DOWN: "1" });
  p.branch("feature/empty", []); // made on main before anything is merged
  p.branch("feature/own", ["src/own.js"]);
  p.branch("feature/squash", ["src/squash.js"]);
  [["Own é", "feature/own"], ["Empty é", "feature/empty"], ["Squashed é", "feature/squash"]]
    .forEach(([title, branch]) => p.ok("add", title, "--kind", "chore", "--branch", branch));
  p.run("watch", "--once"); // GitHub is down: what git shows is read before the merges, and after them
  p.merge("feature/own", "Merge branch 'feature/own'");
  gitIn(p.main, "merge", "-q", "--squash", "feature/squash");
  gitIn(p.main, "commit", "-qm", "squashed é");
  p.run("watch", "--once");
  p.run("watch", "--once");
  p.ok("list");
  assert.equal(p.stage(1), "done", "its own commits are on main");
  assert.notEqual(p.stage(2), "done", "an empty branch was never built");
  assert.notEqual(p.stage(3), "done", "a squashed branch waits for the commit");
  const asks = String(p.item(3).needs || "").split("\n").filter((line) => /commit/i.test(line));
  assert.equal(asks.length, 1, `asked once for the commit: ${p.item(3).needs}`);
});

test("journey real-done: a reverted story is on the list again at the top of its track", T, (t) => {
  const p = world(t);
  p.ok("track", "add", "Cart é", "--direction", "Carts work.");
  p.ok("add", "Waiting é", "--kind", "chore", "--track", "Cart é"); // #1
  p.branch("feature/s2", ["src/s2.js"]);
  p.ok("add", "Merged é", "--kind", "chore", "--branch", "feature/s2", "--pr", "2", "--track", "Cart é"); // #2
  const oid = p.merge("feature/s2", "Merge pull request #2");
  p.pr(2, "MERGED", "feature/s2", { oid });
  p.watch();
  const git = (...args) => gitIn(p.main, ...args);
  git("switch", "-q", "-c", "revert-2-feature/s2", "main");
  git("revert", "--no-edit", "-m", "1", oid);
  git("switch", "-q", "main");
  p.pr(9, "MERGED", "revert-2-feature/s2", { oid: p.merge("revert-2-feature/s2", "Merge pull request #9"), title: 'Revert "PR 2"' });
  p.watch();
  assert.ok(p.item(2).order < p.item(1).order, `the reverted story stands first: ${p.item(2).order}, ${p.item(1).order}`);
});

test("a spec-only merge made on the remote and not fetched yet still counts as specs", T, (t) => {
  const os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "merged é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch {} });
  const origin = path.join(dir, "origin"), clone = path.join(dir, "clone");
  fs.mkdirSync(path.join(origin, "docs", "specs"), { recursive: true });
  gitIn(origin, "init", "-q", "-b", "main");
  const commit = (file) => {
    fs.writeFileSync(path.join(origin, file), file);
    gitIn(origin, "add", "-A");
    gitIn(origin, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", file);
  };
  commit("first.txt");
  gitIn(dir, "clone", "-q", origin, clone);
  commit("docs/specs/x.md");
  const sha = gitIn(origin, "rev-parse", "HEAD").trim();
  const fact = require("../../scripts/story/facts").withFiles(clone, { kind: "merged", data: { pr: 1, sha } });
  assert.equal(fact.data.files, "specs");
});

test("journey real-done: a revert merged only on the remote, as GitHub's button makes it, is fetched and takes Done back", T, (t) => {
  const p = world(t);
  const git = (...args) => gitIn(p.main, ...args);
  p.branch("feature/s1", ["src/cart.js"]);
  p.story("Code é", 1, "feature/s1");
  const oid = p.merge("feature/s1", "Merge pull request #1");
  p.pr(1, "MERGED", "feature/s1", { oid });
  p.watch();
  assert.equal(p.stage(1), "done");

  const origin = path.join(p.dir, "origin é.git"), elsewhere = path.join(p.dir, "elsewhere é");
  git("init", "-q", "--bare", origin);
  git("push", "-q", origin, "main");
  git("remote", git("remote").split("\n").includes("origin") ? "set-url" : "add", "origin", origin);
  gitIn(p.dir, "clone", "-q", "-b", "main", origin, elsewhere);
  const there = (...args) => gitIn(elsewhere, "-c", "user.name=t", "-c", "user.email=t@example.test", ...args);
  there("switch", "-q", "-c", "revert-1-feature/s1");
  there("revert", "--no-edit", "-m", "1", oid);
  there("switch", "-q", "main");
  there("merge", "-q", "--no-ff", "-m", "Merge pull request #9", "revert-1-feature/s1");
  there("push", "-q", "origin", "main");
  p.pr(9, "MERGED", "revert-1-feature/s1", { oid: there("rev-parse", "HEAD").trim(), title: 'Revert "PR 1"' });
  p.watch();
  assert.notEqual(p.stage(1), "done", "a reverted story is not Done");
  assert.match(p.words(1), /reverted by PR #?9/);
});
