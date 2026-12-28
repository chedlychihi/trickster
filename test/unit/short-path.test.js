// #973 (docs/features/reviews-and-building.md, value 1): one rule reads the diff and names the path. Interface chosen by these tests:
// scripts/checks/short-path.js exports pathOf(root, store, branch) → { path: "short"|"normal"|"risky", why }.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, minimalConfig, gitIn, ROOT } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 120000 };
const valid = (extra = {}) => ({ version: require("../../scripts/lib/config").FORMAT, ...JSON.parse(minimalConfig()), ...extra });
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lines = (count, word = "line") => Array.from({ length: count }, (_, at) => `${word} ${at + 1}\n`).join("");
const skill = (description, body) => `---\ndescription: ${description}\n---\n${body}\n`.replace(/\n/g, "\r\n");
const BASE = {
  "rules/house.md": "# House\n\nkeep it small\n",
  "CLAUDE.md": "# Guide\n\nRead the file @docs/imported.md before you start.\n",
  "docs/imported.md": "# Imported\n",
  "docs/plain.md": "# Plain\n",
  "docs/old-import.md": "See @docs/plain.md\nsecond\n",
  "skills/x/SKILL.md": skill("one", "body one"),
  ".github/pull_request_template.md": "## Changes\n",
};

function put(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

/** A project whose base holds BASE plus `base`; p.commit(files) commits on feature/x (null deletes), p.verdict() asks pathOf */
function scene(t, { base = {}, config = {} } = {}) {
  const p = tpls.copy(t, { config: minimalConfig({ branches: { base: "main" }, ...config }) });
  for (const [file, text] of Object.entries({ ...BASE, ...base })) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "base");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.wtGit = (...args) => gitIn(p.wt, ...args).trim();
  p.commit = (files = {}, message = "change") => {
    for (const [file, text] of Object.entries(files)) {
      if (text === null) fs.rmSync(path.join(p.wt, file));
      else put(p.wt, file, text);
    }
    p.wtGit("add", "-A"); p.wtGit("commit", "-qm", message);
  };
  p.verdict = (branch = "feature/x") => {
    const file = path.join(ROOT, "scripts", "checks", "short-path.js");
    assert.ok(fs.existsSync(file), "scripts/checks/short-path.js (pathOf) is not built");
    return require(file).pathOf(p.main, openStore(p.main), branch);
  };
  return p;
}
function expect(p, wanted, file) {
  const got = p.verdict();
  assert.equal(got.path, wanted, got.why);
  if (file) assert.ok(got.why.includes(file), got.why);
}

for (const [name, files] of [
  ["a rule line", { "rules/house.md": "# House\n\nkeep it very small\n" }],
  ["a document and a picture under docs/", { "docs/notes.txt": "note\n", "docs/pictures/a.png": "picture" }],
  ["a .md outside docs/", { "README.md": "# Read me\n" }],
  ["a CRLF skill whose frontmatter stays", { "skills/x/SKILL.md": skill("one", "body two") }],
  ["150 changed lines", { "docs/long.md": lines(150) }],
  ["a deleted document nothing imports", { "docs/plain.md": null }],
]) test(`short: ${name}`, T, (t) => {
  const p = scene(t);
  p.commit(files);
  expect(p, "short");
});

for (const [name, files, named] of [
  ["a code file", { "scripts/x.js": "1;\n" }, "scripts/x.js"],
  ["a config file", { "settings.json": "{}\n" }, "settings.json"],
  ["a picture outside docs/", { "web/a.png": "picture" }, "web/a.png"],
  ["a deleted steering text", { "rules/house.md": null }, "rules/house.md"],
  ["a deleted file imported in the middle of a line", { "docs/imported.md": null }, "docs/imported.md"],
  ["an added @path import", { "rules/house.md": "# House\n\nkeep it small, see @docs/plain.md here\n" }, "rules/house.md"],
  ["a removed @path import", { "docs/old-import.md": "second\n" }, "docs/old-import.md"],
  ["an added !` run", { "rules/house.md": "# House\n\nnow !`git status`\n" }, "rules/house.md"],
  ["a changed CRLF frontmatter", { "skills/x/SKILL.md": skill("two", "body one") }, "skills/x/SKILL.md"],
  ["the PR template", { ".github/pull_request_template.md": "## Changes\n\n## More\n" }, "pull_request_template.md"],
  ["151 added lines", { "docs/long.md": lines(151) }],
]) test(`normal: ${name}`, T, (t) => {
  const p = scene(t);
  p.commit(files);
  expect(p, "normal", named);
});

test("normal: removed lines count with added ones", T, (t) => {
  const p = scene(t, { base: { "docs/long.md": lines(76) } });
  p.commit({ "docs/long.md": lines(75, "new") });
  expect(p, "normal");
});

test("normal: a steering text renamed", T, (t) => {
  const p = scene(t);
  p.wtGit("mv", "rules/house.md", "rules/home.md");
  p.wtGit("commit", "-qm", "rename");
  expect(p, "normal", "rules/house.md");
});

for (const [name, mode] of [["a link", "120000"], ["a submodule", "160000"], ["an executable", "100755"]]) test(`normal: ${name}`, T, (t) => {
  const p = scene(t);
  const object = mode === "160000" ? p.wtGit("rev-parse", "HEAD") : p.wtGit("rev-parse", "HEAD:rules/house.md");
  p.wtGit("update-index", "--add", "--cacheinfo", `${mode},${object},rules/odd.md`);
  p.wtGit("commit", "-qm", "mode");
  expect(p, "normal", "rules/odd.md");
});

test("normal: code added in one commit and removed in a later one", T, (t) => {
  const p = scene(t);
  p.commit({ "scripts/x.js": "1;\n" });
  p.commit({ "scripts/x.js": null, "rules/house.md": "# House\n\nkeep it very small\n" });
  expect(p, "normal", "scripts/x.js");
});

test("short: a base sync that brings in the base's code is not the branch's code", T, (t) => {
  const p = scene(t);
  p.commit({ "rules/house.md": "# House\n\nkeep it very small\n" });
  put(p.main, "scripts/base.js", "1;\n"); p.git("add", "-A"); p.git("commit", "-qm", "base code");
  p.wtGit("merge", "-q", "--no-edit", "main");
  expect(p, "short");
});

test("risky: a path of the risky list, and a protected text", T, (t) => {
  const listed = scene(t);
  listed.commit({ ".github/workflows/ci.yml": "on: push\n" });
  expect(listed, "risky", "ci.yml");
  const guarded = scene(t, { config: { runtime: { protected: ["docs/rules/"] } } });
  guarded.commit({ "docs/rules/gate.md": "# Gate\n" });
  expect(guarded, "risky", "docs/rules/gate.md");
});

for (const file of ["packages/a/.claude/commands/x.md", "commands/x.md", "CLAUDE.local.md"]) test(`steering: ${file}`, T, (t) => {
  const p = scene(t);
  p.commit({ [file]: "# Do it\n" });
  assert.equal(p.verdict().steering, true);
});

test("steering: an imported text, also with the user's grep.lineNumber and grep.column on", T, (t) => {
  const p = scene(t);
  p.git("config", "grep.lineNumber", "true");
  p.git("config", "grep.column", "true");
  p.commit({ "docs/imported.md": "# Imported\n\nmore\n" });
  assert.equal(p.verdict().steering, true);
});

test("a data file over 32 MB full of @ does not stop the diff read", T, (t) => {
  const p = scene(t);
  p.commit({ "data.txt": "a@b.c\n".repeat(6e6) });
  const got = p.verdict();
  assert.match(got.why, /data\.txt runs/);
});

test("merge refuses a diff it cannot read, instead of asking no reader", T, (t) => {
  const p = scene(t);
  const store = openStore(p.main);
  const lines = require("../../scripts/ship/review-refusal").reviews({ root: p.main }, { config: store.config }, store, null,
    { number: 1, headRefOid: "0".repeat(40), headRefName: "feature/x", baseRefName: "main" }, { knobs: {} }, null);
  assert.match(lines.join("\n"), /diff not read.*run merge again/);
});

test("normal: a branch that cannot be read", T, (t) => {
  const p = scene(t);
  assert.equal(p.verdict("feature/gone").path, "normal");
});

// Value 1: a real Version commit (only `version` changes in the version files) is left out; a title proves nothing
const manifest = (version, extra = {}) => JSON.stringify({ name: "x", version, private: true, license: "MIT", description: "base", ...extra }, null, 2) + "\n";
const versions = (version, extra) => ({ "package.json": manifest(version, extra), ".claude-plugin/plugin.json": manifest(version) });
/** The dev merge's Version commit, checked to be one the merge gate's proof accepts */
function release(p) {
  p.commit(versions("1.0.1"), "Version 1.0.1");
  assert.ok(require("../../scripts/ship/merge-gate").versionParent(p.main, p.wtGit("rev-parse", "HEAD")), "fixture: not a Version commit");
}
const RULE = { "rules/house.md": "# House\n\nkeep it very small\n" };

test("short: a real Version commit is left out, its lines too", T, (t) => {
  const p = scene(t, { base: versions("1.0.0") });
  p.commit({ "docs/long.md": lines(150) });
  release(p);
  expect(p, "short");
});

test("short: a real Version commit stays left out after a base sync that also changes the version file", T, (t) => {
  const p = scene(t, { base: versions("1.0.0") });
  p.commit(RULE);
  release(p);
  put(p.main, "scripts/base.js", "1;\n");
  put(p.main, "package.json", manifest("1.0.0", { description: "base moved" })); // merges cleanly: the sync's own file
  p.git("add", "-A"); p.git("commit", "-qm", "base code");
  p.wtGit("merge", "-q", "--no-edit", "main");
  expect(p, "short");
});

for (const [name, files, named] of [
  ["adds code", { ...versions("1.0.1"), "scripts/x.js": "1;\n" }, "scripts/x.js"],
  ["changes another field of a version file", versions("1.0.1", { description: "other" }), "package.json"],
]) test(`normal: a commit titled Version that ${name}`, T, (t) => {
  const p = scene(t, { base: versions("1.0.0") });
  p.commit(RULE);
  p.commit(files, "Version 1.0.1");
  expect(p, "normal", named);
});

// The files and added plus removed lines of PRs 538, 554, 573, 576, 580, 590 and 594, without the dev channel's version files
const MERGED = {
  538: { "docs/rules/dashboard-look.md": 124, "docs/rules/taste.md": 1, "docs/rules/ux-references.md": 2, "docs/specs/dashboard-components.md": 2 },
  554: { "docs/rules/dashboard-look.md": 2, "docs/specs/new-dashboard.md": 1 },
  573: { "docs/specs/board-stages-rest.md": 52, "docs/specs/tracks-tidy.md": 70 },
  576: { "CLAUDE.md": 4, "docs/rules/team-playbook.md": 47 },
  580: { "docs/specs/tracks-tidy.md": 10 },
  590: { "docs/rules/team-playbook.md": 5 },
  594: { "docs/changes/1173-playbook-lines.md": 1, "docs/rules/owner-playbook.md": 1, "docs/rules/team-playbook.md": 15 },
};
test("short: the shapes of the seven merged text PRs", T, (t) => {
  const p = scene(t);
  for (const [pr, files] of Object.entries(MERGED)) {
    p.wtGit("checkout", "-q", "-b", `docs/pr${pr}`, "main");
    for (const [file, count] of Object.entries(files)) {
      const target = path.join(p.wt, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.appendFileSync(target, lines(count, `pr ${pr}`));
    }
    p.commit();
    const got = p.verdict(`docs/pr${pr}`);
    assert.equal(got.path, "short", `${pr}: ${got.why}`);
  }
});

// #973 (docs/features/reviews-and-building.md value 2): the limit of the short path, one knob per profile, off at night
test("config: shortLines is 150 by day and 0 at night, takes whole numbers from 0, and refuses others by key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = require("../../scripts/lib/config");
  const { profiles } = withDefaults(valid()).work;
  assert.deepEqual(["light", "normal", "turbo", "night"].map((name) => profiles[name].shortLines), [150, 150, 150, 0]);
  assert.deepEqual(validateConfig(valid({ work: { profiles: { normal: { shortLines: 0 } } } })), []);
  for (const bad of [-1, 1.5, "150"]) {
    const found = validateConfig(valid({ work: { profiles: { normal: { shortLines: bad } } } }));
    assert.ok(found.some((line) => line.startsWith("work.profiles.normal.shortLines: ") && !/unknown key/.test(line)), `${bad}: ${found}`);
  }
});

test("isShort: a branch whose net diff already runs costs no walk over its commits", T, (t) => {
  const p = scene(t);
  for (let at = 1; at <= 6; at += 1) p.commit({ "src/a.js": lines(at) }, `step ${at}`);
  const trace = path.join(p.dir, "trace.json");
  process.env.GIT_TRACE2_EVENT = trace.replace(/\\/g, "/");
  let short;
  try { short = require("../../scripts/checks/short-path").isShort(p.main, openStore(p.main), "feature/x"); } finally { delete process.env.GIT_TRACE2_EVENT; }
  assert.equal(short, false);
  const started = fs.readFileSync(trace, "utf8").split("\n").filter((line) => line.includes('"event":"start"')).length;
  assert.ok(started <= 8, `${started} git calls`);
});
