const test = require("node:test");
const assert = require("node:assert/strict");
const { withDefaults } = require("../scripts/lib/config");
const { checkFeatureTests } = require("../scripts/checks/feature-tests");

const config = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/"], protected: ["core/"] } });
const history = [{ hash: "a", subject: "Spec agreed", files: ["docs/specs/x.md"] }];
const feature = (changes = {}) => ({ story: { id: 1, kind: "feature" }, config, commits: history, fact: null, factCommit: null, ...changes });

test("feature tests: a test-only branch (no code commit) needs no Tests first commit and no fact, even a stale one", () => {
  const testOnly = [{ hash: "t", subject: "#390 priority test", files: ["test/x.test.js", "test/helpers/h.js"], added: ["test/x.test.js"] }, { hash: "d", subject: "More", files: ["pkg/x.test.ts", "pkg/x_test.go"] }];
  assert.deepEqual(checkFeatureTests(feature({ commits: testOnly })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: testOnly, fact: { data: { commit: "gone" } } })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: [{ hash: "m", subject: "Merge main", files: ["src/base.js"], merge: true }, ...testOnly] })), []);
});

test("feature tests: code still needs Tests first, whether added, deleted or carried by a side-branch merge", () => {
  for (const code of [
    { hash: "c", subject: "Build x", files: ["src/x.js"], added: ["src/x.js"] },
    { hash: "c", subject: "Remove x", files: ["src/old.js"], added: [] },
    { hash: "c", subject: "Merge side", files: ["src/side.js"], added: ["src/side.js"], merge: false },
  ]) assert.ok(checkFeatureTests(feature({ commits: [...history, code] })).length, code.subject);
});

// `own`: the files a base-sync merge brings of its own (git diff-tree --cc --name-only), as inspectFeatureTests lists them
test("feature tests: only test files make a branch test-only; lane patterns, a merge's own code and config or docs do not", () => {
  const laned = withDefaults({ branches: { base: "main" }, lanes: [{ name: "ship", files: ["scripts/ship/**", "*.md"], command: "node --test" }] });
  const testCommit = { hash: "t", subject: "Test", files: ["test/x.test.js"], added: ["test/x.test.js"] };
  const refused = {
    "lane-pattern path only": { config: laned, commits: [{ hash: "r", subject: "Rework ship", files: ["scripts/ship/run.js"], added: ["scripts/ship/run.js"] }] },
    "base sync adding src/evil.js": { commits: [testCommit, { hash: "m", subject: "Merge main", files: ["README.md", "src/evil.js"], merge: true, own: ["src/evil.js"] }] },
    "config only": { commits: [{ hash: "c", subject: "Gate keys", files: ["trickster.config.json"] }] },
    "root markdown only": { config: laned, commits: [{ hash: "d", subject: "Docs", files: ["README.md"] }] },
    "test plus config": { commits: [testCommit, { hash: "c", subject: "Gate keys", files: ["trickster.config.json"] }] },
  };
  for (const [name, change] of Object.entries(refused)) assert.ok(checkFeatureTests(feature(change)).length, name);
  const sync = { hash: "m", subject: "Merge main", files: ["README.md"], merge: true, own: [] };
  assert.deepEqual(checkFeatureTests(feature({ config: laned, commits: [testCommit, sync] })), []);
  assert.deepEqual(checkFeatureTests(feature({ config: laned, commits: [testCommit, { hash: "u", subject: "Helper", files: ["test/helpers/h.js"] }] })), []);
});

// Real git: a sync that keeps the branch's old code over a base code change shows no `--cc` files, yet reverts the base's fix.
test("feature tests: a base sync that reverts base code is refused, a clean sync passes (real git)", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const { branchCommits } = require("../scripts/checks/feature-tests");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk sync é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, stdio: "pipe" });
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  const store = { config: { branches: { base: "main" } } };
  const verdict = (branch) => checkFeatureTests(feature({ commits: branchCommits(root, store, branch) }));
  try {
    git("init", "-q", "-b", "main");
    write("src/a.js", "v1\n");
    git("add", "."); git("commit", "-q", "-m", "first");
    for (const name of ["ours", "clean"]) {
      git("switch", "-q", "-c", name, "main");
      write(`test/${name}.test.js`, "t\n");
      git("add", "."); git("commit", "-q", "-m", "test only");
    }
    git("switch", "-q", "main");
    write("src/a.js", "v2\n");
    git("commit", "-q", "-am", "fix a");
    git("switch", "-q", "ours");
    git("merge", "-q", "-s", "ours", "-m", "Merge main", "main");
    git("switch", "-q", "clean");
    git("merge", "-q", "-m", "Merge main", "main");
    assert.ok(verdict("ours").length, "ours-sync over a base code change");
    assert.deepEqual(verdict("clean"), []);
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ }
  }
});

test("feature tests: only a top-level test/ or tests/ folder and test-named files count as test-only; nested test folders, .claude and runtime paths do not", () => {
  const laned = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/"] } });
  const one = (file) => ({ config: laned, commits: [{ hash: "r", subject: "Change", files: [file], added: [file] }] });
  for (const file of ["src/test/gate.js", ".claude/skills/test/SKILL.md", "scripts/lib/tests/x.js", ".claude/test/x.test.js"]) assert.ok(checkFeatureTests(feature(one(file))).length, file);
  for (const file of ["test/x.test.js", "tests/helpers/h.js", "pkg/x.spec.ts"]) assert.deepEqual(checkFeatureTests(feature(one(file))), [], file);
});

test("feature tests: .claude and runtime paths are code whatever the letter case (a case-insensitive checkout writes them there)", () => {
  const laned = withDefaults({ branches: { base: "main" }, runtime: { paths: ["scripts/"] } });
  const one = (file) => ({ config: laned, commits: [{ hash: "r", subject: "Change", files: [file], added: [file] }] });
  for (const file of [".CLAUDE/agents/e.test.md", ".Claude/commands/e.test.md", "Scripts/e.test.js"]) assert.ok(checkFeatureTests(feature(one(file))).length, file);
});

// ---------- #353: the tests-written fact is per branch; a docs-only branch is exempt (docs/specs/tests-fact-per-branch.md)
const fact = (branch, commit = "t") => ({ data: { branch, commit } });
const testsFirst = { hash: "t", subject: "Tests first: x (failing)", files: ["test/x.test.js"], added: ["test/x.test.js"] };
const code = { hash: "c", subject: "Build x", files: ["src/x.js"], added: ["src/x.js"] };
const onBranch = (extra = {}) => feature({ branch: "fix/this", commits: [...history, testsFirst, code], ...extra });

test("feature tests: a fact of another branch is a missing fact for this branch; this branch's own fact passes", () => {
  assert.deepEqual(checkFeatureTests(onBranch({ fact: fact("fix/this"), factCommit: "t" })), []);
  const other = checkFeatureTests(onBranch({ fact: fact("fix/older"), factCommit: "t" }));
  assert.ok(other.includes("missing tests-written fact"), other.join("; "));
});

test("feature tests: a fact naming this branch whose commit is not on this branch does not qualify", () => {
  const problems = checkFeatureTests(onBranch({ fact: fact("fix/this", "elsewhere"), factCommit: "elsewhere" }));
  assert.ok(problems.includes("tests-written commit is not a qualifying Tests first: commit on this branch"), problems.join("; "));
});

test("feature tests: a docs-only branch (docs/specs files, a base sync) needs no Tests first and no fact", () => {
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const sync = { hash: "m", subject: "Merge main", files: ["src/base.js"], merge: true, own: [] };
  assert.deepEqual(checkFeatureTests(feature({ commits: [docs] })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: [docs, sync] })), [], "main's code arriving by a sync is not this branch's code");
  assert.deepEqual(checkFeatureTests(feature({ commits: [docs], fact: fact("fix/older", "gone") })), [], "even a stale fact");
});

test("feature tests: no docs-only exemption when any commit holds code: a revert, a sync's own code, a runtime path under docs/, another letter case", () => {
  const rt = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/", "docs/gen/"] } });
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const revert = { hash: "r", subject: "Revert x", files: ["src/x.js"], added: [] };
  const attacks = {
    "code then its revert (net zero)": [code, revert, docs],
    "a sync bringing its own code": [docs, { hash: "m", subject: "Merge main", files: ["src/evil.js"], merge: true, own: ["src/evil.js"] }],
    "code renamed under a runtime docs/ folder": [docs, { hash: "g", subject: "Move", files: ["docs/gen/load.js"], added: ["docs/gen/load.js"] }],
    "the same folder in another letter case": [docs, { hash: "g", subject: "Move", files: ["DOCS/gen/load.js"], added: ["DOCS/gen/load.js"] }],
    "config beside docs": [docs, { hash: "c", subject: "Keys", files: ["trickster.config.json"] }],
  };
  assert.deepEqual(checkFeatureTests(feature({ config: rt, commits: [docs] })), [], "the same config exempts plain docs");
  for (const [name, commits] of Object.entries(attacks)) assert.ok(checkFeatureTests(feature({ config: rt, commits })).length, name);
});

// Real git: inspectFeatureTests reads the fact of the story's own branch and judges docs-only over every commit.
test("feature tests: real git, the fact is read per branch and a docs-only branch with a base sync passes, a revert does not (#353)", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const { inspectFeatureTests } = require("../scripts/checks/feature-tests");
  const Facts = require("../scripts/story/facts");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk fact é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" });
  const write = (name, body) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), body); };
  const commit = (message) => { git("add", "."); git("commit", "-q", "-m", message); return git("rev-parse", "HEAD").trim(); };
  const factsFile = path.join(root, "facts.jsonl");
  const store = { config, factsFile, clone: () => "" };
  const record = (branch, commitSha) => Facts.appendFact(factsFile, { story: "1", kind: "tests-written", by: "test-writer", data: { branch, commit: commitSha, failing: 1 } });
  const verdict = (branch) => inspectFeatureTests(root, store, { id: 1, kind: "feature", link: { branch } });
  // the index's mode and, where git tracks it (core.fileMode, not Windows), the file's own exec bit
  const executable = (name) => { git("update-index", "--chmod=+x", name); if (process.platform !== "win32") fs.chmodSync(path.join(root, name), 0o755); };
  try {
    git("init", "-q", "-b", "main");
    write("src/a.js", "v1\n");
    commit("first");
    git("switch", "-q", "-c", "fix/old", "main");
    write("test/old.test.js", "t\n");
    const oldTests = commit("Tests first: old (failing)");
    git("switch", "-q", "-c", "fix/new", "main");
    write("test/new.test.js", "t\n");
    const newTests = commit("Tests first: new (failing)");
    write("src/new.js", "code\n");
    commit("Build new");
    git("switch", "-q", "-c", "docs/only", "main");
    write("docs/specs/x.md", "spec\n");
    commit("Spec x");
    git("switch", "-q", "-c", "fix/revert", "main");
    write("src/gone.js", "x\n");
    commit("Add gone");
    git("revert", "--no-edit", "HEAD");
    write("docs/specs/y.md", "spec\n");
    commit("Spec y");
    git("switch", "-q", "main");
    write("src/a.js", "v2\n");
    commit("base moves");
    for (const name of ["docs/only", "fix/revert"]) { git("switch", "-q", name); git("merge", "-q", "--no-edit", "main"); }
    record("fix/old", oldTests);
    assert.ok(verdict("fix/new").includes("missing tests-written fact"), "a fact only of fix/old");
    record("fix/new", newTests);
    assert.deepEqual(verdict("fix/new"), [], "its own fact");
    record("fix/old", oldTests);
    assert.deepEqual(verdict("fix/new"), [], "a newer fact of another branch changes nothing");
    assert.deepEqual(verdict("docs/only"), [], "docs plus a sync of main's code");
    assert.ok(verdict("fix/revert").length, "code added then reverted still counts");
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ }
  }
});

// ---------- #353 security round 1
test("feature tests: a docs/ file with a code extension is code even with no runtime config; a test plus docs mix is refused; only first-parent commits and at least one own commit count", () => {
  const docs = { hash: "d", subject: "Spec", files: ["docs/specs/x.md"], added: ["docs/specs/x.md"] };
  const one = (file) => ({ hash: "g", subject: "Add", files: [file], added: [file] });
  for (const file of ["docs/conf.py", "docs/site/app.js", "docs/x.sh"]) assert.ok(checkFeatureTests(feature({ commits: [docs, one(file)] })).length, file);
  assert.ok(checkFeatureTests(feature({ commits: [testsFirst, docs] })).length, "test files plus docs files: neither rule alone covers it");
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
  const { inspectFeatureTests } = require("../scripts/checks/feature-tests");
  const Facts = require("../scripts/story/facts");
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
  const { inspectFeatureTests } = require("../scripts/checks/feature-tests");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk mode é "));
  const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  const store = { config, factsFile: path.join(root, "facts.jsonl"), clone: () => "" };
  const verdict = (branch) => inspectFeatureTests(root, store, { id: 1, kind: "feature", link: { branch } });
  // the index's mode and, where git tracks it (core.fileMode, not Windows), the file's own exec bit
  const executable = (name) => { git("update-index", "--chmod=+x", name); if (process.platform !== "win32") fs.chmodSync(path.join(root, name), 0o755); };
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
  const { inspectFeatureTests } = require("../scripts/checks/feature-tests");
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
