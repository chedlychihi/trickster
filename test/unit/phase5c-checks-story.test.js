const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("../helpers/project");
const check = (name) => require(`../../scripts/checks/${name}`);
const cli = (cwd, ...args) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true });
const write = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const commit = (root, message) => { gitIn(root, "add", "-A"); gitIn(root, "commit", "-qm", message); return gitIn(root, "rev-parse", "HEAD").trim(); };

function storyProject(t, cfg = { branches: { base: "main" } }) {
  const p = project(t, { config: minimalConfig(cfg) });
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Feature x", kind: "feature", branch: "feature/x" }));
  const testsFirst = () => {
    write(p.wt, "test/x.test.js", "// failing test\n");
    const hash = commit(p.wt, "Tests first: x");
    store.record({ story: "1", kind: "tests-written", data: { commit: hash, branch: "feature/x", failing: 1 } });
    write(p.wt, "src/x.js", "module.exports = 1;\n");
    commit(p.wt, "Build x");
    return hash;
  };
  return { p, store, testsFirst };
}

test("story check-tests: a base sync merge before Tests first is not first code", (t) => {
  const { p, testsFirst } = storyProject(t);
  write(p.wt, "docs/specs/x.md", "spec\n"); commit(p.wt, "Spec agreed");
  write(p.main, "src/base.js", "module.exports = 0;\n"); commit(p.main, "Base work");
  gitIn(p.wt, "merge", "-q", "--no-ff", "-m", "Merge main", "main");
  testsFirst();
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
});

test("story check-tests: code merged from a side branch before Tests first is first code", (t) => {
  const { p, testsFirst } = storyProject(t);
  write(p.wt, "docs/specs/x.md", "spec\n"); commit(p.wt, "Spec agreed");
  gitIn(p.wt, "switch", "-q", "-c", "side");
  write(p.wt, "src/early.js", "module.exports = 1;\n"); commit(p.wt, "Early code");
  gitIn(p.wt, "switch", "-q", "-");
  gitIn(p.wt, "merge", "-q", "--no-ff", "-m", "Merge side", "side");
  testsFirst();
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
});

test("story check-tests: a fact naming a commit of another branch is refused", (t) => {
  const { p, store, testsFirst } = storyProject(t);
  testsFirst();
  gitIn(p.main, "switch", "-q", "-c", "other");
  write(p.main, "test/o.test.js", "// other\n");
  const other = commit(p.main, "Tests first: other");
  store.record({ story: "1", kind: "tests-written", data: { commit: other, branch: "feature/x", failing: 1 } });
  const ran = cli(p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1); assert.match(ran.stdout + ran.stderr, /not a qualifying/);
});

test("story check-tests: origin/<base> first; a missing base is named, not a git error", (t) => {
  const { p, testsFirst } = storyProject(t);
  testsFirst();
  assert.equal(cli(p.wt, "story", "check-tests", "1").status, 0);
  gitIn(p.wt, "update-ref", "refs/remotes/origin/main", "HEAD");
  assert.equal(cli(p.wt, "story", "check-tests", "1").status, 1, "origin/main already holds the branch: no Tests first left on it");
  const missing = storyProject(t, { branches: { base: "nope" } });
  missing.testsFirst();
  const ran = cli(missing.p.wt, "story", "check-tests", "1");
  assert.equal(ran.status, 1); assert.match(ran.stdout + ran.stderr, /origin\/nope.*nope/); assert.doesNotMatch(ran.stdout + ran.stderr, /git merge-base failed/);
});

test("specs done: only Status counts; done is not necessarily merged", () => {
  const { checkSpecsDone } = check("specs-done");
  const specs = [{ file: "docs/specs/a.md", text: "## Status\nBuilt.\n## Work\nIn progress" }, { file: "docs/specs/b.md", text: "## Status\nIn progress\n## Other\nDone" }];
  const stories = [{ id: 1, stage: "done", details: "Spec: `docs/specs/a.md`", closedBy: { by: "you" } }, { id: 2, details: "docs/specs/b.md", closedBy: { by: "merge" } }];
  const problems = checkSpecsDone(specs, stories);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /a.md.*1.*merged/);
  assert.match(problems[1], /b.md.*2.*progress/);
  assert.deepEqual(checkSpecsDone([{ file: "a.md", text: "## Notes\nDone" }], [{ id: 1, spec: "a.md" }]), []);
});

test("doctor --specs uses the shared story store and spec files", (t) => {
  const p = project(t);
  write(p.wt, "docs/specs/a.md", "## Status\nDone\n");
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Feature a", details: "Spec: docs/specs/a.md" }));
  const ran = cli(p.wt, "doctor", "--specs");
  assert.equal(ran.status, 1);
  assert.match(ran.stdout + ran.stderr, /docs\/specs\/a.md/);
});

test("docs impact: prefix boundaries and same-branch docs changes; notes never refuse", (t) => {
  const { docsImpact } = check("docs-impact");
  const map = { "src/core/": "docs/core.md", "other": "docs/other.md" };
  assert.deepEqual(docsImpact(["src/core/x.js", "docs/core.md", "otherish/a"], map), []);
  assert.equal(docsImpact(["src/core/x.js", "other/a"], map).length, 2);
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, runtime: { docsMap: map } }) });
  write(p.wt, "src/core/x.js", "1\n");
  commit(p.wt, "Build");
  const ran = cli(p.wt, "doctor", "--docs-impact", "--base", "main");
  assert.equal(ran.status, 0);
  assert.match(ran.stdout, /note.*docs\/core.md/i);
  write(p.wt, "docs/core.md", "documented\n");
  commit(p.wt, "Document");
  assert.doesNotMatch(cli(p.wt, "doctor", "--docs-impact").stdout, /note:/i);
  assert.equal(cli(p.wt, "doctor", "--docs-impact", "--base", "missing").status, 1);
});
