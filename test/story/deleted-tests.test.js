// #1274 part A (docs/specs/moving-project.md values 1 and 2, Test plan "Journey deleted-tests"): a deleted test needs a
// reason unless what it tested is gone too. Asked through the check's cheap gates, which the plan job runs as well.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { loadConfig } = require("../../scripts/lib/config");
const { changedFiles } = require("../../scripts/lanes/plan");
const { cheapGates } = require("../../scripts/checks/cheap-gates");

const T = { timeout: 300000 };
const body = (...load) => `const test = require("node:test");\n${load.join("\n")}\ntest("one", () => {});\ntest("two", () => {});\n`;
const own = (module) => `const it = require("../${module}");`;
const HELP = 'const help = require("./helpers/cart-help");';
const BASE = {
  "src/cart.js": "exports.total = () => 1;\nexports.name = 'cart';\n",
  "src/old.js": "exports.old = true;\n",
  "src/price.ts": "export const price = 1;\n",
  "src/cart.py": "def total():\n    return 1\n",
  "bin/tool.js": "console.log(1);\n",
  "test/helpers/cart-help.js": 'module.exports = require("../../src/cart");\n',
  "test/cart.test.js": body(own("src/cart")),
  "test/old.test.js": body(own("src/old"), HELP),
  "test/price.test.js": body('import { price } from "../src/price";'),
  "test/unclear/helper.test.js": body(HELP),
  "test/unclear/gone.test.js": body(own("src/never-there")),
  "test/unclear/computed.test.js": body("const it = require(`../../src/${process.env.NAME}`);"),
  "test/unclear/command.test.js": body('require("node:child_process").spawnSync("node", ["bin/tool.js"]);'),
  "test/unclear/nothing.test.js": body(),
  "test/unclear/test_cart.py": "def test_total():\n    assert True\n",
};
const UNCLEAR = Object.keys(BASE).filter((file) => file.startsWith("test/unclear/"));

/** A project whose base holds the modules and tests above; p.gate(change) resets feature/x to it, commits `change` and
 * runs the cheap gates: { ok, text } */
function scene(t) {
  const p = project(t);
  for (const [file, text] of Object.entries(BASE)) put(p.main, file, text);
  p.git("add", "-A");
  p.git("commit", "-qm", "modules and tests");
  const wt = (...args) => gitIn(p.wt, ...args);
  p.change = ({ remove = [], move = [], files = {}, message = "change", after = [] }) => {
    wt("reset", "-q", "--hard", "main");
    if (remove.length) wt("rm", "-q", "--", ...remove);
    for (const [from, to] of move) { fs.mkdirSync(path.dirname(path.join(p.wt, to)), { recursive: true }); wt("mv", from, to); }
    for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
    wt("add", "-A");
    wt("commit", "-q", "--allow-empty", "-m", message);
    for (const line of after) wt("commit", "-q", "--allow-empty", "-m", line);
  };
  p.gate = (change) => {
    p.change(change);
    const lines = [], real = { log: console.log, error: console.error };
    console.log = console.error = (...args) => { lines.push(args.join(" ")); };
    let ok;
    try { ok = cheapGates({ root: p.wt, config: loadConfig(p.wt), branch: "feature/x" }, changedFiles(p.wt, "main"), { base: "main" }); } finally { Object.assign(console, real); }
    return { ok, text: lines.join("\n") };
  };
  return p;
}
const red = (got, ...named) => { assert.equal(got.ok, false, `red expected:\n${got.text}`); for (const one of named) assert.match(got.text, one); };
const green = (got) => assert.equal(got.ok, true, got.text);
const said = (file) => new RegExp(file.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));

test("a test of code that stays is red and names both; gone code or a moved test is green; a renamed module is still there", T, (t) => {
  const p = scene(t);
  red(p.gate({ remove: ["test/cart.test.js"] }), /test\/cart\.test\.js: src\/cart\.js is still there/, /Test dropped:/);
  green(p.gate({ remove: ["test/cart.test.js", "src/cart.js", "test/helpers/cart-help.js"] }));
  green(p.gate({ move: [["test/cart.test.js", "test/shop/cart.test.js"]] }));
  red(p.gate({ remove: ["test/cart.test.js"], move: [["src/cart.js", "src/basket.js"]] }), /test\/cart\.test\.js: src\/basket\.js is still there/);
});

test("the test's own imports decide before a helper's, a .ts module is found, every unclear case needs a reason", T, (t) => {
  const p = scene(t);
  red(p.gate({ remove: ["test/price.test.js"] }), /test\/price\.test\.js: src\/price\.ts is still there/);
  green(p.gate({ remove: ["test/old.test.js", "src/old.js"] })); // its own import is gone; the helper's module stays
  const all = p.gate({ remove: UNCLEAR });
  red(all, /not clear what it tested/);
  for (const file of UNCLEAR) assert.match(all.text, said(file));
});

test("a reason in a commit or a spec row is green; a short one, another file's, or folder/** over living code is not", T, (t) => {
  const p = scene(t), gone = { remove: ["test/cart.test.js"] };
  const dropped = (line) => p.gate({ ...gone, after: [line] });
  red(dropped("Test dropped: test/cart.test.js: too short here"), /test\/cart\.test\.js/);
  red(dropped("Test dropped: test/cart.test.js: <why, 4 words or more>"), /test\/cart\.test\.js/); // the printed example, pasted as it is
  red(dropped("Test dropped: test/price.test.js: the basket journey covers it"), /test\/cart\.test\.js/);
  red(dropped("Test dropped: test/**: the basket journey covers it"), /test\/cart\.test\.js/);
  green(dropped("Test dropped: test/cart.test.js: the basket journey covers it"));
  green(p.gate({ remove: UNCLEAR, after: ["Test dropped: test/unclear/**: the basket journey covers these"] }));
  const spec = (action, what) => ({ "docs/specs/basket.md": `# Basket\n\n| Test file | Do | What, or into which test | Part |\n|---|---|---|---|\n| \`test/cart.test.js\` | ${action} | ${what} | A |\n` });
  green(p.gate({ ...gone, files: spec("drop", "the basket journey covers it") }));
  green(p.gate({ ...gone, files: spec("merge", "now part of `test/old.test.js`") }));
  red(p.gate({ ...gone, files: spec("merge", "now part of `test/no-such.test.js`") }), /test\/cart\.test\.js/);
});

test("card review prints each such file, what is still there, the cleaned reason and what to judge", T, (t) => {
  const p = scene(t);
  p.change({ remove: ["test/cart.test.js"], after: ["Test dropped: test/cart.test.js: the \u001b[31mbasket journey covers it"] });
  const card = path.join(p.dir, "card.md"), stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(card, "| # | Change | File | Test |\n|---|---|---|---|\n| 1 | Drop the cart test | `test/cart.test.js` | `test/cart.test.js` |\n");
  fs.writeFileSync(stat, " test/cart.test.js | 4 ----\n 1 file changed, 4 deletions(-)\n");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "card", "review", card, stat, "--base", "main", "--branch", "feature/x"],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const out = `${run.stdout}${run.stderr}`;
  assert.match(out, /test\/cart\.test\.js[\s\S]*src\/cart\.js[\s\S]*the basket journey covers it/);
  assert.match(out, /Judge each reason against the code; one that is not true is blocking\./);
});

test("a renamed test that lost its module counts as deleted; a regex exec starts no command", T, (t) => {
  const p = scene(t);
  red(p.gate({ remove: ["test/cart.test.js"], files: { "test/stock.test.js": body(own("src/old")) } }), /test\/cart\.test\.js: src\/cart\.js is still there/);
  const wt = (...args) => gitIn(p.wt, ...args);
  put(p.main, "test/exec.test.js", body(own("src/old"), 'const found = /a/.exec("a");'));
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-qm", "a test with a regex");
  wt("reset", "-q", "--hard", "main");
  green(p.gate({ remove: ["test/exec.test.js", "test/old.test.js", "src/old.js"] }));
});

test("card review reads --base origin/main as main", T, (t) => {
  const p = scene(t);
  p.change({ remove: ["test/cart.test.js"] });
  gitIn(p.wt, "update-ref", "refs/remotes/origin/main", "main");
  const card = path.join(p.dir, "card.md"), stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(card, "| # | Change | File | Test |\n|---|---|---|---|\n| 1 | Drop the cart test | `test/cart.test.js` | `test/cart.test.js` |\n");
  fs.writeFileSync(stat, " test/cart.test.js | 4 ----\n 1 file changed, 4 deletions(-)\n");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "card", "review", card, stat, "--base", "origin/main", "--branch", "feature/x"],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.match(`${run.stdout}${run.stderr}`, /src\/cart\.js is still there/);
});
