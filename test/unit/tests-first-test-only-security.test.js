// Split of tests-first-test-only.test.js (#634, 260-line limit): tests-first-test-only-security.
const test = require("node:test");
const assert = require("node:assert/strict");
const { withDefaults } = require("../../scripts/lib/config");
const { checkFeatureTests } = require("../../scripts/checks/feature-tests");

const config = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/"], protected: ["core/"] } });
const history = [{ hash: "a", subject: "Spec agreed", files: ["docs/specs/x.md"] }];
const feature = (changes = {}) => ({ story: { id: 1, kind: "feature" }, config, commits: history, fact: null, factCommit: null, ...changes });


// ---------- #353: the tests-written fact is per branch; a docs-only branch is exempt (docs/specs/tests-fact-per-branch.md)
const fact = (branch, commit = "t") => ({ data: { branch, commit } });
const testsFirst = { hash: "t", subject: "Tests first: x (failing)", files: ["test/x.test.js"], added: ["test/x.test.js"] };
const code = { hash: "c", subject: "Build x", files: ["src/x.js"], added: ["src/x.js"] };
const onBranch = (extra = {}) => feature({ branch: "fix/this", commits: [...history, testsFirst, code], ...extra });

// ---------- #353 security round 1
test("feature tests: a docs/ file with a code extension is code even with no runtime config; a test plus docs mix passes (#756 value 5, a spec miss of its Touches); only first-parent commits and at least one own commit count", () => {
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const one = (file) => ({ hash: "g", subject: "Add", files: [file], added: [file] });
  for (const file of ["docs/conf.py", "docs/site/app.js", "docs/x.sh"]) assert.ok(checkFeatureTests(feature({ commits: [docs, one(file)] })).length, file);
  assert.deepEqual(checkFeatureTests(feature({ commits: [testsFirst, docs] })), [], "test files plus docs files pass (#756 value 5)");
  assert.ok(checkFeatureTests(feature({ commits: [{ hash: "m", subject: "Merge main", files: ["docs/base.md"], merge: true, own: [] }] })).length, "a branch of syncs only has no own commit");
  assert.deepEqual(checkFeatureTests(feature({ commits: [docs, one("docs/notes.md")] })), [], "plain docs files pass");
});

test("feature tests: the PR's whole diff (net) must also be docs-only or test-only: a net code file refuses both exemptions", () => {
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const sync = { hash: "m", subject: "Merge main", files: ["README.md"], merge: true, own: [] };
  assert.deepEqual(checkFeatureTests(feature({ commits: [docs, sync], net: ["docs/specs/x.md"] })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: [testsFirst, sync], net: ["test/x.test.js"] })), []);
  assert.ok(checkFeatureTests(feature({ commits: [docs, sync], net: ["docs/specs/x.md", "src/a.js"] })).length, "docs-only");
  assert.ok(checkFeatureTests(feature({ commits: [testsFirst, sync], net: ["test/x.test.js", "src/a.js"] })).length, "test-only");
});

// Real git: a merge whose other parent is an old base commit rolls base code back without showing it in its own files.
test("feature tests: real git, a fake base sync rolling base code back, a symlink or submodule under docs/, a rename into docs/ and the checked branch (#353)", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const { inspectFeatureTests } = require("../../scripts/checks/feature-tests");
  const Facts = require("../../scripts/story/facts");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk net é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  const write = (name, body) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), body); };
  const commit = (message) => { git("add", "."); git("commit", "-q", "-m", message); return git("rev-parse", "HEAD"); };
  const factsFile = path.join(root, "facts.jsonl");
  const store = { config, factsFile, clone: () => "" };
  const story = (branch) => ({ id: 1, kind: "feature", link: { branch } });
  const verdict = (branch, options) => inspectFeatureTests(root, store, story(branch), options);
  /** a merge of the branch tip and the old base commit whose tree puts the old src/a.js back */
  const fakeSync = (name, old) => {
    git("switch", "-q", name);
    git("checkout", old, "--", "src/a.js");
    const merged = git("commit-tree", git("write-tree"), "-p", "HEAD", "-p", old, "-m", "Merge main");
    git("update-ref", `refs/heads/${name}`, merged);
    git("reset", "-q", "--hard", name);
  };
  try {
    git("init", "-q", "-b", "main");
    write("src/a.js", "v1\n");
    const old = commit("first");
    write("src/a.js", "v2\n");
    commit("base moves");
    git("switch", "-q", "-c", "fix/tests", "main");
    write("test/x.test.js", "t\n");
    commit("Test only");
    git("switch", "-q", "-c", "docs/rollback", "main");
    write("docs/specs/x.md", "spec\n");
    commit("Spec x");
    fakeSync("fix/tests", old);
    fakeSync("docs/rollback", old);
    assert.ok(verdict("fix/tests").length, "test-only branch whose sync rolls base code back");
    assert.ok(verdict("docs/rollback").length, "docs-only branch whose sync rolls base code back");
    git("switch", "-q", "-c", "docs/link", "main");
    git("update-index", "--add", "--cacheinfo", `120000,${git("hash-object", "-w", path.join(root, "src", "a.js"))},docs/link`);
    git("commit", "-q", "-m", "A link under docs");
    git("switch", "-q", "-c", "docs/module", "main");
    git("update-index", "--add", "--cacheinfo", `160000,${git("rev-parse", "main")},docs/module`);
    git("commit", "-q", "-m", "A submodule under docs");
    git("switch", "-q", "-c", "docs/moved", "main");
    fs.mkdirSync(path.join(root, "docs"), { recursive: true });
    git("mv", "src/a.js", "docs/a.js");
    git("commit", "-q", "-m", "Move code into docs");
    for (const name of ["docs/link", "docs/module", "docs/moved"]) assert.ok(verdict(name).length, name);
    git("switch", "-q", "-c", "fix/new", "main");
    write("test/new.test.js", "t\n");
    const tests = commit("Tests first: new (failing)");
    write("src/new.js", "code\n");
    commit("Build new");
    Facts.appendFact(factsFile, { story: "1", kind: "tests-written", by: "test-writer", data: { branch: "fix/other", commit: tests, failing: 1 } });
    assert.ok(verdict("HEAD", { factBranch: "fix/new" }).includes("missing tests-written fact"), "trickster check passes HEAD: the fact lookup uses the checked-out branch");
    Facts.appendFact(factsFile, { story: "1", kind: "tests-written", by: "test-writer", data: { branch: "fix/new", commit: tests, failing: 1 } });
    assert.deepEqual(verdict("HEAD", { factBranch: "fix/new" }), []);
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ }
  }
});

// ---------- #353 security round 2: docs are an allow-list (document extension, regular file), everything else is code
test("feature tests: under docs/ only a document extension counts as docs; scripts, data, build files and extensionless files need the fact", () => {
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const one = (file) => ({ hash: "m", subject: "Move", files: [file], added: [file] });
  for (const file of ["docs/build.cmd", "docs/run.bat", "docs/m.psm1", "docs/x.pl", "docs/x.lua", "docs/Makefile", "docs/Dockerfile", "docs/run", "docs/x.json", "docs/x.yml", "docs/x.cmd"])
    assert.ok(checkFeatureTests(feature({ commits: [docs, one(file)] })).length, file);
  for (const file of ["docs/a.md", "docs/a.txt", "docs/a.rst", "docs/a.adoc", "docs/a.png", "docs/a.JPG", "docs/a.jpeg", "docs/a.gif", "docs/a.svg", "docs/a.webp", "docs/a.pdf"])
    assert.deepEqual(checkFeatureTests(feature({ commits: [docs, one(file)] })), [], file);
});

test("feature tests: real git, an executable file (mode 100755) under docs/ is code, even named .md or .txt", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const { inspectFeatureTests } = require("../../scripts/checks/feature-tests");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk mode é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  const store = { config, factsFile: path.join(root, "facts.jsonl"), clone: () => "" };
  const verdict = (branch) => inspectFeatureTests(root, store, { id: 1, kind: "feature", link: { branch } });
  try {
    git("init", "-q", "-b", "main");
    fs.writeFileSync(path.join(root, "a.txt"), "v1\n");
    git("add", "."); git("commit", "-q", "-m", "first");
    for (const [name, mode] of [["docs/plain.md", "100644"], ["docs/run.md", "100755"]]) {
      git("switch", "-q", "-c", `docs/${mode}`, "main");
      git("update-index", "--add", "--cacheinfo", `${mode},${git("hash-object", "-w", path.join(root, "a.txt"))},${name}`);
      git("commit", "-q", "-m", "Docs");
    }
    assert.deepEqual(verdict("docs/100644"), []);
    assert.ok(verdict("docs/100755").length);
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ }
  }
});

test("feature tests: real git, a docs branch synced after main made a file executable keeps its exemption; its own mode change does not (#353)", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const { inspectFeatureTests } = require("../../scripts/checks/feature-tests");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk sync é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  const write = (name, body) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), body); };
  const store = { config, factsFile: path.join(root, "facts.jsonl"), clone: () => "" };
  const verdict = (branch) => inspectFeatureTests(root, store, { id: 1, kind: "feature", link: { branch } });
  // the index's mode and, where git tracks it (core.fileMode, not Windows), the file's own exec bit
  const executable = (name) => { git("update-index", "--chmod=+x", name); if (process.platform !== "win32") fs.chmodSync(path.join(root, name), 0o755); };
  try {
    git("init", "-q", "-b", "main");
    write("bin/t.js", "v1\n");
    git("add", "."); git("commit", "-q", "-m", "first");
    for (const name of ["docs/synced", "docs/modechange"]) {
      git("switch", "-q", "-c", name, "main");
      write("docs/specs/x.md", "spec\n");
      git("add", "."); git("commit", "-q", "-m", "Spec");
    }
    git("switch", "-q", "docs/modechange");
    executable("docs/specs/x.md");
    git("commit", "-q", "-m", "Mode");
    git("switch", "-q", "main");
    executable("bin/t.js");
    git("commit", "-q", "-m", "base makes bin executable");
    for (const name of ["docs/synced", "docs/modechange"]) { git("switch", "-q", name); git("merge", "-q", "--no-edit", "main"); }
    assert.deepEqual(verdict("docs/synced"), [], "main's own mode change in a sync");
    assert.ok(verdict("docs/modechange").length, "the branch's own mode change");
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ }
  }
});
