// #668 changelog fragments, the rules around the join (docs/features/install-and-update.md, Test plan 5-8): statusOnly with
// the folder, the config key, two branches merging clean, the folder entries the join refuses. Interfaces: see
// test/story/changelog-fragments.test.js and docs' interfaces note; statusOnly(file, folder) is exported by scripts/story/cloud.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { mod, cfg, g, repo, snap } = require("../helpers/changelog-repo");

const statusOnly = (...args) => mod("scripts", "story", "cloud.js").statusOnly(...args);
const FOLDER = "docs/changes";

test("5. statusOnly: a fragments-only push and a fragments-plus-CHANGELOG push count; a fragment plus code does not", () => {
  assert.equal(["docs/changes/1-a.md", "docs/changes/pr-b.md"].every((file) => statusOnly(file, FOLDER)), true);
  assert.equal(["docs/changes/1-a.md", "CHANGELOG.md"].every((file) => statusOnly(file, FOLDER)), true);
  assert.equal(["docs/changes/1-a.md", "scripts/x.js"].every((file) => statusOnly(file, FOLDER)), false);
  assert.equal(statusOnly("docs/changes/1-a.md", "docs\\changes"), true, "the folder's slashes are normalised");
  assert.equal(statusOnly("docs/changes/sub/1-a.md", FOLDER), false, "only files directly in the folder");
});

test("6. changelog.fragments false: the join refuses naming the key and statusOnly matches no folder", (t) => {
  const r = repo(t);
  r.add({ [r.d("1-a.md")]: "x\n" }, "a");
  const before = snap(r.root);
  const done = r.run(cfg(false));
  assert.notEqual(done.code, 0);
  assert.match(done.text, /changelog\.fragments/);
  assert.equal(snap(r.root), before);
  assert.equal(statusOnly("docs/changes/1-a.md", false), false);
  assert.equal(statusOnly("CHANGELOG.md", false), true, "the other status files still count");
});

test("6b. the default folder is docs/changes; a custom folder is used by the join and statusOnly", (t) => {
  assert.equal(cfg().changelog.fragments, FOLDER);
  const r = repo(t, { folder: "notes ü/log" });
  r.add({ [r.d("1-a.md")]: "Custom folder.\n" }, "a");
  const done = r.run(cfg("notes ü/log"));
  assert.equal(done.code, 0, done.text);
  assert.match(r.read(), /## 0\.1\.0\n\nCustom folder\.\n\nEarlier entry\./);
  assert.equal(statusOnly("notes ü/log/1-a.md", "notes ü/log"), true);
  assert.equal(statusOnly("docs/changes/1-a.md", "notes ü/log"), false);
});

test("7. two branches from one base, each adding a fragment, merge without a conflict and both join", (t) => {
  const r = repo(t);
  g(r.root, "checkout", "-q", "-b", "one");
  r.add({ [r.d("1-one.md")]: "From one.\n" }, "one");
  g(r.root, "checkout", "-q", "main");
  g(r.root, "checkout", "-q", "-b", "two");
  r.add({ [r.d("2-two.md")]: "From two.\n" }, "two");
  g(r.root, "merge", "-q", "--no-ff", "-m", "merge one", "one"); // throws on a conflict
  const done = r.run(cfg());
  assert.equal(done.code, 0, done.text);
  const text = r.read();
  assert.ok(text.includes("From one.") && text.includes("From two."), text);
});

test("8. a folder entry that is not a fragment name, or a sub-folder, makes the join refuse naming it", (t) => {
  for (const [entry, files] of [["a b.md", { "a b.md": "x\n" }], ["Upper.md", { "Upper.md": "x\n" }], ["sub", { "sub/1-a.md": "x\n" }]]) {
    const r = repo(t);
    r.add(Object.fromEntries(Object.entries(files).map(([name, text]) => [r.d(name), text])), "entry");
    const before = snap(r.root);
    const done = r.run(cfg());
    assert.notEqual(done.code, 0, entry);
    assert.ok(done.text.includes(entry), `${entry}: named in "${done.text}"`);
    assert.equal(snap(r.root), before, `${entry}: tree unchanged`);
  }
});

test("8b. the config key refuses a folder outside the repository and a wrong type, naming the key", (t) => {
  const { loadConfig, ConfigError, validateConfig } = mod("scripts", "lib", "config.js");
  assert.deepEqual(validateConfig({ version: 1, trickster: require(path.join(ROOT, "package.json")).version, changelog: { fragments: false } }), []);
  assert.match(validateConfig({ version: 1, trickster: require(path.join(ROOT, "package.json")).version, changelog: { fragments: 3 } }).join(), /^changelog\.fragments: /);
  for (const outside of ["../x", path.join(os.tmpdir(), "elsewhere")]) {
    const p = project(t, { config: minimalConfig({ changelog: { fragments: outside } }) });
    assert.throws(() => loadConfig(p.main), (error) => error instanceof ConfigError && /changelog\.fragments/.test(error.message), outside);
  }
  const ok = project(t, { config: minimalConfig({ changelog: { fragments: "docs/changes" } }) });
  assert.equal(loadConfig(ok.main).changelog.fragments, "docs/changes");
});

// a junction is removed with rmdir on Windows; elsewhere the same call makes a symlink, removed with unlink
const unlink = (link) => { try { fs.rmdirSync(link); } catch { try { fs.unlinkSync(link); } catch { /* already gone */ } } };
test("8c. a folder that is a junction out of the repository, or a missing folder under one, is refused (real path)", (t) => {
  const { loadConfig, ConfigError } = mod("scripts", "lib", "config.js");
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "fragments out é "));
  const links = [];
  t.after(() => { for (const link of links) unlink(link); try { fs.rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const folder of ["linked", "linked/new"]) {
    const p = project(t, { config: minimalConfig({ changelog: { fragments: folder } }) });
    if (!links.length || !fs.existsSync(path.join(p.main, "linked"))) { const link = path.join(p.main, "linked"); fs.symlinkSync(target, link, "junction"); links.push(link); }
    assert.throws(() => loadConfig(p.main), (error) => error instanceof ConfigError && /changelog\.fragments/.test(error.message), folder);
    unlink(path.join(p.main, "linked")); links.pop();
  }
});
