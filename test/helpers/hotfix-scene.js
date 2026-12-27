// The sample repository of the hotfix rule's tests (#1314): test/unit/hotfix.test.js, test/unit/hotfix-guard.test.js.
// Each test file disposes `templates` after its tests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, minimalConfig, gitIn, ROOT } = require("./project");
const { openStore } = require("../../scripts/story/store");

const templates = templateSet();

const code = (count, word = "v") => Array.from({ length: count }, (_, at) => `const ${word}${at + 1} = 1;\n`).join("");
const TEST_BASE = "// one\n// two\n";
const BASE = {
  "a.js": code(40), "b.js": code(3), "a.test.js": TEST_BASE, "pay/total.js": code(3), "scripts/ship/x.js": code(3),
  "src/auth/login.js": code(3), "src/permissions/check.js": code(3), "src/secrets/load.js": code(3),
  "src/auth/login.ts": code(3), "src/permissions/check.ts": code(3), "src/secrets/load.ts": code(3),
};
/** a.js with its first `count` lines rewritten: count removed + count added */
const rewritten = (count) => code(count, "w") + code(40).split("\n").slice(count).join("\n");
const FIX = { "a.js": rewritten(1) };
const NEW_TEST = { "test/a.test.js": "// failing\n" };

function put(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

/** A project whose main holds BASE; p.commit commits on feature/x (null deletes); p.fix: the failing test, then the code */
function scene(t, config = {}) {
  const p = templates.copy(t, { config: minimalConfig({ branches: { base: "main" }, ...config }) });
  for (const [file, text] of Object.entries(BASE)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "base");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.commit = (files, message = "Fix it") => {
    for (const [file, text] of Object.entries(files)) {
      if (text === null) fs.rmSync(path.join(p.wt, file));
      else put(p.wt, file, text);
    }
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", message);
  };
  p.fix = (files = FIX, tests = NEW_TEST) => { p.commit(tests, "Tests first: it (failing)"); p.commit(files); };
  p.ask = ({ kind = "fix", route, branch = "feature/x", root = p.main } = {}) => {
    const file = path.join(ROOT, "scripts", "checks", "hotfix.js");
    assert.ok(fs.existsSync(file), "scripts/checks/hotfix.js (hotfixOf) is not built");
    return require(file).hotfixOf(root, openStore(root), { id: 1, kind, ...(route ? { route: { path: route } } : {}) }, branch);
  };
  return p;
}
const fits = (p, options) => { const got = p.ask(options); assert.equal(got.fits, true, got.why); };
function refused(p, why, options) {
  const got = p.ask(options);
  assert.equal(got.fits, false, "it must not fit");
  if (why) assert.equal(got.why, why);
}

const guarded = (file) => `${file} is guarded; a hotfix never changes it`;

module.exports = { templates, scene, fits, refused, put, code, rewritten, guarded, TEST_BASE, FIX, NEW_TEST };
