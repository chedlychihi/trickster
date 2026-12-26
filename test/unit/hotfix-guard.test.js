// #1314 (docs/specs/hotfix-suggestion.md, value 3): what never is a hotfix beyond the guarded names: files outside a
// project's prGate.hotfixPaths, links and submodules anywhere in the diff.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn } = require("../helpers/project");
const { templates, scene, fits, refused, put, FIX, NEW_TEST } = require("../helpers/hotfix-scene");
const { parseConfig } = require("../../scripts/lib/config");

const T = { timeout: 120000 };
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

// trickster's own list: its config takes the key only once the pinned copy knows it (an unknown key is refused)
const OWN = ["board", "checks", "inbox", "story"].map((folder) => `dashboard-src/${folder}/**`);
const GATES = [
  ...["spec-ready", "overlap", "facts", "fact-check", "fact-lines", "verdict", "verdict-record", "verdict-lows", "stages", "round-cap", "spec-agree", "ready-check", "stale-specs", "brand-new-gate"].map((name) => `scripts/story/${name}.js`),
  ...["config", "config-check", "config-base", "branches", "ci-verdict", "ci-systems", "source", "main-checkout"].map((name) => `scripts/lib/${name}.js`),
  ...["approve-cli", "unapproved", "end-check", "version-proof", "no-lanes", "check-github", "check-record", "base-worktree"].map((name) => `scripts/lanes/${name}.js`),
  "scripts/dashboard/actions.js", "scripts/dashboard/key.js", "dashboard-src/shared/link-key.js", "bin/trickster.js",
];
const notListed = (file) => `${file} is not on this project's hotfix list (prGate.hotfixPaths)`;

/** a project with `hotfixPaths`, one file of each of `files` on its base */
function listed(t, hotfixPaths, files) {
  const p = scene(t, hotfixPaths ? { prGate: { hotfixPaths } } : {});
  for (const file of files) put(p.main, file, "const one = 1;\n");
  p.git("add", "-A"); p.git("commit", "-qm", "files");
  /** the branch is the base plus a fix of `file` */
  p.only = (file) => { gitIn(p.wt, "reset", "-q", "--hard", "main"); p.fix({ [file]: "const two = 2;\n" }); };
  return p;
}

test("trickster's own hotfix list takes no gate file, nor a new file nobody listed", { timeout: 300000 }, (t) => {
  const p = listed(t, OWN, GATES);
  const taken = GATES.filter((file) => { p.only(file); return p.ask().fits; });
  assert.deepEqual(taken, []);
});

test("fits: a file the hotfix list names", T, (t) => {
  const p = listed(t, ["dashboard-src/board/**"], ["dashboard-src/board/a.js"]);
  p.only("dashboard-src/board/a.js");
  fits(p);
});

test("refuses a file outside the hotfix list, naming the key", T, (t) => {
  const p = scene(t, { prGate: { hotfixPaths: ["dashboard-src/**"] } });
  p.fix();
  refused(p, notListed("a.js"));
});

test("an empty hotfix list means no hotfix", T, (t) => {
  const p = scene(t, { prGate: { hotfixPaths: [] } });
  p.fix();
  refused(p, notListed("a.js"));
});

test("without the key a file nobody listed fits as before", T, (t) => {
  const p = listed(t, null, ["scripts/story/brand-new-gate.js"]);
  p.only("scripts/story/brand-new-gate.js");
  fits(p);
});

test("the config refuses a hotfix list that is no list of texts", T, () => {
  const config = (hotfixPaths) => JSON.stringify({ ...JSON.parse(require("../helpers/project").minimalConfig()), prGate: { hotfixPaths } });
  assert.throws(() => parseConfig(config("dashboard-src/**")), /prGate\.hotfixPaths/);
  assert.doesNotThrow(() => parseConfig(config(["dashboard-src/**"])));
});

/** an index entry no working file backs (a link, a submodule) */
const entry = (tree, mode, hash, file) => gitIn(tree, "update-index", "--add", "--cacheinfo", `${mode},${hash},${file}`);

test("refuses a link as the one changed file", T, (t) => {
  const p = scene(t);
  p.commit(NEW_TEST, "Tests first: it (failing)");
  entry(p.wt, "120000", gitIn(p.wt, "rev-parse", "HEAD:b.js").trim(), "a.js");
  gitIn(p.wt, "commit", "-qm", "Fix it");
  refused(p, "a.js is a link or a submodule; a hotfix changes a file");
});

test("refuses a submodule as the one changed file", T, (t) => {
  const p = scene(t);
  const [one, two] = [p.git("rev-parse", "HEAD~1").trim(), p.git("rev-parse", "HEAD").trim()];
  entry(p.main, "160000", one, "dep");
  p.git("commit", "-qm", "a submodule");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  put(p.wt, "test/a.test.js", "// failing\n");
  gitIn(p.wt, "add", "test/a.test.js"); gitIn(p.wt, "commit", "-qm", "Tests first: it (failing)");
  entry(p.wt, "160000", two, "dep");
  gitIn(p.wt, "commit", "-qm", "Fix it");
  refused(p, "dep is a link or a submodule; a hotfix changes a file");
});

test("fits: an executable file", T, (t) => {
  const p = scene(t);
  gitIn(p.main, "update-index", "--chmod=+x", "a.js");
  p.git("commit", "-qm", "executable");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.fix();
  fits(p);
});

for (const [name, mode, file] of [["a link under test/", "120000", "test/link"], ["a link as CHANGELOG.md", "120000", "CHANGELOG.md"]]) {
  test(`refuses ${name} beside the fix`, T, (t) => {
    const p = scene(t);
    p.fix();
    entry(p.wt, mode, gitIn(p.wt, "rev-parse", "HEAD:b.js").trim(), file);
    gitIn(p.wt, "commit", "-qm", "link");
    refused(p, `${file} is a link or a submodule; a hotfix changes a file`);
  });
}
