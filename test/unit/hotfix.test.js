// #1314 (docs/specs/hotfix-suggestion.md, value 5): one function decides from the diff whether a fix is a hotfix.
// Interface chosen by these tests: scripts/checks/hotfix.js exports hotfixOf(root, store, story, branch)
// → { fits: true } | { fits: false, why: "<the row's sentence>" }. The base's config decides, never the head's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { templates, scene, fits, refused, put, code, rewritten, guarded, TEST_BASE, FIX, NEW_TEST } = require("../helpers/hotfix-scene");

const T = { timeout: 120000 };
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

test("fits: a fix with one changed line and a test committed first", T, (t) => { const p = scene(t); p.fix(); fits(p); });

test("fits: change notes and an appended line in an existing test stand beside the one code file", T, (t) => {
  const p = scene(t);
  p.fix({ ...FIX, "CHANGELOG.md": "- fixed\n", "docs/changes/1-it.md": "fixed\n" }, { "a.test.js": `${TEST_BASE}// failing\n` });
  fits(p);
});

const KIND = (like) => ({ extensions: [{ kind: "kind", name: "screens", like }] });
test("fits: a project kind like fix", T, (t) => {
  const p = scene(t, KIND("fix"));
  p.fix();
  fits(p, { kind: "screens" });
});

test("refuses a feature story", T, (t) => {
  const p = scene(t);
  p.fix();
  refused(p, "this story is a feature; a hotfix is a fix", { kind: "feature" });
});

test("refuses a project kind that is not like fix", T, (t) => {
  const p = scene(t, KIND("feature"));
  p.fix();
  refused(p, null, { kind: "screens" });
});

test("refuses two changed code files, naming both", T, (t) => {
  const p = scene(t);
  p.fix({ ...FIX, "b.js": code(3, "w") });
  refused(p, "2 code files changed (a.js, b.js); a hotfix changes one");
});

test("refuses a code file that did not exist before", T, (t) => {
  const p = scene(t);
  p.fix({ "new.js": code(1) });
  refused(p);
});

test("refuses a second changed document that is no change note", T, (t) => {
  const p = scene(t);
  p.fix({ ...FIX, "README.md": "# more\n" });
  refused(p);
});

test("fits: 20 lines added plus removed", T, (t) => {
  const p = scene(t);
  p.fix({ "a.js": rewritten(10) });
  fits(p);
});

test("refuses 21 lines", T, (t) => {
  const p = scene(t);
  p.fix({ "a.js": code(40) + code(21, "x") });
  refused(p, "21 lines changed in a.js; a hotfix changes at most 20");
});

const NO_TEST = "no failing test was committed before the fix";
for (const [name, build] of [
  ["no test at all", (p) => p.commit(FIX)],
  ["the test committed after the fix", (p) => { p.commit(FIX); p.commit(NEW_TEST, "Tests first: it (failing)"); }],
  ["a test commit without the Tests first line", (p) => { p.commit(NEW_TEST, "add a test"); p.commit(FIX); }],
]) test(`refuses ${name}`, T, (t) => {
  const p = scene(t);
  build(p);
  refused(p, NO_TEST);
});

const LOSES = "a.test.js loses a line; a hotfix changes nothing agreed";
for (const [name, text] of [["rewrites a line of an existing test", "// one\n// other\n// more\n"], ["deletes an existing test", null]]) {
  test(`refuses a fix that ${name}`, T, (t) => {
    const p = scene(t);
    p.fix({ ...FIX, "a.test.js": text }, NEW_TEST);
    refused(p, LOSES);
  });
}

for (const file of ["src/auth/login.js", "src/permissions/check.js", "src/secrets/load.js", "src/auth/login.ts", "src/permissions/check.ts", "src/secrets/load.ts", "scripts/ship/x.js"]) {
  test(`refuses ${file} as guarded`, T, (t) => {
    const p = scene(t);
    p.fix({ [file]: code(3, "w") });
    refused(p, guarded(file));
  });
}

/** an uncommitted config in the branch's worktree: the head's word, which never counts */
const headSays = (p, router) => {
  const file = path.join(p.wt, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, router } }));
};

test("the base's riskyPaths guard a file the head's config no longer lists", T, (t) => {
  const p = scene(t, { prGate: { router: { riskyPaths: ["pay/**"] } } });
  p.fix({ "pay/total.js": code(3, "w") });
  headSays(p, { riskyPaths: [] });
  refused(p, guarded("pay/total.js"), { root: p.wt });
});

test("the base's tinyMaxLines counts when the head raises it", T, (t) => {
  const p = scene(t);
  p.fix({ "a.js": code(40) + code(31, "x") });
  headSays(p, { tinyMaxLines: 100 });
  refused(p, "31 lines changed in a.js; a hotfix changes at most 20", { root: p.wt });
});

test("the base's tinyMaxLines counts when the head lowers it", T, (t) => {
  const p = scene(t, { prGate: { router: { tinyMaxLines: 40 } } });
  p.fix({ "a.js": code(40) + code(31, "x") });
  headSays(p, { tinyMaxLines: 0 });
  fits(p, { root: p.wt });
});

for (const [name, router] of [["prGate.router false", false], ["tinyMaxLines 0", { tinyMaxLines: 0 }]]) {
  test(`there is no hotfix with ${name}`, T, (t) => {
    const p = scene(t, { prGate: { router } });
    p.fix();
    refused(p);
  });
}

const UNREAD = /^the change could not be read: \S/;
test("refuses a branch it cannot read", T, (t) => {
  const p = scene(t);
  const got = p.ask({ branch: "feature/nope" });
  assert.equal(got.fits, false);
  assert.match(got.why, UNREAD);
});

test("refuses when the base's config cannot be read", T, (t) => {
  const p = scene(t);
  const good = fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  put(p.main, "trickster.config.json", "{ not json");
  p.git("add", "-A"); p.git("commit", "-qm", "broken config");
  put(p.main, "trickster.config.json", good); // the checkout's own config stays readable, uncommitted
  p.fix();
  const got = p.ask();
  assert.equal(got.fits, false);
  assert.match(got.why, UNREAD);
});

test("refuses a story on the risky route", T, (t) => {
  const p = scene(t);
  p.fix();
  refused(p, "the story is on the risky route; a hotfix never is", { route: "risky" });
});

for (const [kind, file] of [["rule", "rules/gate.md"], ["skill", "skills/way/SKILL.md"], ["agent", "agents/reader.md"], ["project instruction", "CLAUDE.md"]]) {
  test(`refuses a text as guarded: ${kind}`, T, (t) => {
    const p = scene(t);
    put(p.main, file, "one\n");
    p.git("add", "-A"); p.git("commit", "-qm", "text");
    gitIn(p.wt, "merge", "-q", "--ff-only", "main");
    p.fix({ [file]: "two\n" });
    refused(p, guarded(file));
  });
}
