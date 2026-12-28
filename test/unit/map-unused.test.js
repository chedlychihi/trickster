// docs/specs/one-audit.md, journey unused, part A1 (#1303): `trickster map unused [--json]` lists the code files nothing names.
// A row is one output line holding the file's path, with `unsure` and `only its test uses it` on that line.
// early: one test reads this whole repository, its own result.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { projectTemplate, ROOT } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const template = projectTemplate();
test.after(() => template.dispose());

/** A committed project holding `files` plus one file nobody names (src/orphan.js), the control of every "no row" check */
function sample(t, files = {}) {
  const p = template.copy(t);
  p.put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
    const base = { "src/orphan.js": "module.exports = 1;\n" };
  for (const [file, text] of Object.entries({ ...base, ...files })) p.put(file, text);
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "sample");
  p.unused = (...args) => spawnSync(process.execPath, [CLI, "map", "unused", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000 });
  p.out = () => {
    const run = p.unused();
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /src\/orphan\.js/, run.stdout);
    return run.stdout;
  };
  return p;
}
const row = (out, file) => out.split("\n").find((line) => line.includes(file)) || "";
const noRow = (out, ...files) => { for (const file of files) assert.ok(!out.includes(file), `${file} is no row:\n${out}`); };

// Next's app router and knex seeds load by a file's name: the finder cannot tell them from a dead file, so none is sure
test("unused: a page or a seed beside an imported file is unsure like a dead file, and rows with a reason come last", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "app/dashboard/page.tsx": "import C from \"./Chart\";\nexport default C;\n", "app/dashboard/Chart.tsx": "export default 1;\n",
    "db/seeds/01_users.js": "require(\"./helpers\");\n", "db/seeds/helpers.js": "module.exports = 1;\n",
    "aaa/vite.config.js": "module.exports = {};\n",
  }).out();
  for (const file of ["app/dashboard/page.tsx", "db/seeds/01_users.js", "src/orphan.js"]) assert.match(row(out, file), /: nothing imports it, unsure$/, out);
  assert.ok(out.indexOf("src/orphan.js") < out.indexOf("aaa/vite.config.js"), out);
});

// one made-up file for each reason a row may still be used, and the forms that share it; the other files only set it up
const REASONS = [
  ["type file", { "types/shapes.d.mts": "export type Shape = 1;\n" }],
  ["tool config", { "conftest.py": "x = 1\n" }],
  ["route, migration, plugin or command folder", { "db/migrations/001_start.py": "x = 1\n", "app/routes/about.js": "1;\n", "plugins/mailer.js": "1;\n", "shop/management/commands/send_digest.py": "x = 1\n" }],
  ["loaded by its framework", { "middleware.ts": "export function middleware() {}\n" }],
  ["entry point", { "pkg/__main__.py": "print(1)\n" }],
  ["loaded by its folder's name", { "lib/shapes/index.js": "module.exports = 1;\n", "lib/nest/__init__.py": "x = 1\n" }],
  ["shebang: an entry point", { "tools/seed.js": "#!/usr/bin/env node\n" }],
  ["entry point: run by name", {
    "scripts/backfill.py": "def main():\n    pass\n\nif __name__ == \"__main__\":\n    main()\n",
    "scripts/big-load.py": `${"x = 1\n".repeat(5000)}if __name__=='__main__':\n    print(x)\n`,
    "scripts/turned.py": "if '__main__' == __name__:\n    print(1)\n",
    "src/seed-rows.js": "console.log(process.argv[2]);\n",
  }],
  ["published by package.json", { "extra/thing.js": "module.exports = 9;\n" }, { "package.json": JSON.stringify({ name: "shop", version: "1.0.0", exports: { "./extra/*": "./extra/*.js" } }) }],
  ["a computed name may load it", { "jobs/handlers/refund.js": "module.exports = 10;\n" }, { "jobs/pay-run.js": "module.exports = (name) => require(\"./handlers/\" + name);\n" }],
  ["a generic name, found bare", { "lib/one/utils.js": "module.exports = 6;\n" }, { "src/keeper.js": "const utils = {};\nmodule.exports = utils;\n" }],
  ["a joined path names its folder", { "stock/refill.js": "module.exports = 1;\n" }, { "app/load.js": "const path = require('path');\nmodule.exports = path.join(__dirname, '..', 'stock');\n" }],
  ["a document names it", { "ops/rotate-keys.js": "1;\n", "docs/gallery.js": "1;\n" }, { "README.md": "Run `node ops/rotate-keys.js`.\n", "docs/index.html": "<script src=\"gallery.js\"></script>\n" }],
];

for (const [reason, shown, setup] of REASONS) {
  test(`unused: the row says "${reason}"`, { timeout: 120000 }, (t) => {
    const out = sample(t, { ...shown, ...setup }).out();
    for (const file of Object.keys(shown)) assert.ok(row(out, file).endsWith(`, unsure (${reason})`), `${file}:\n${out}`);
  });
}

test("unused: this repository's build config says why it may be used", { timeout: 120000 }, () => {
  const { rows } = require("../../scripts/map/unused").find(ROOT);
  assert.match(rows.find((one) => one.file === "dashboard-src/vite.config.js")?.reason || "", /tool config/);
});

test("unused: --json names the file too", { timeout: 120000 }, (t) => {
  const run = sample(t).unused("--json");
  assert.equal(run.status, 0, run.stderr);
  assert.match(JSON.stringify(JSON.parse(run.stdout)), /src\/orphan\.js/);
});

test("unused: a name in a code or config file outside docs and tests drops the row", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "src/price-text.js": "module.exports = 2;\n", "ci/run.yml": "run: node price-text\n",
    "src/lib/tax.js": "module.exports = 3;\n", "build.sh": "node lib/tax\n",
  }).out();
  noRow(out, "src/price-text.js", "src/lib/tax.js");
});

test("unused: a file only its test uses is listed as such and unsure", { timeout: 120000 }, (t) => {
  const out = sample(t, { "src/csv-export.js": "module.exports = 4;\n", "test/csv-export.test.js": "require(\"../src/csv-export\");\n" }).out();
  assert.match(row(out, "src/csv-export.js"), /: only its test uses it, unsure$/, out);
});

test("unused: an alias import, a monorepo package path and a Python dotted import give no row", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "web/lib/cart.ts": "export const cart = 1;\n", "web/shop.ts": "import { cart } from \"@/lib/cart\";\nexport default cart;\n",
    "packages/ui/button.js": "module.exports = 5;\n", "apps/site/page-one.js": "require(\"@shop/ui/button\");\n",
    "shop/tools/slug.py": "def slug():\n    pass\n", "run_shop.py": "from shop.tools.slug import slug\n",
  }).out();
  noRow(out, "web/lib/cart.ts", "packages/ui/button.js", "shop/tools/slug.py");
});

test("unused: a language it does not cover says so", { timeout: 120000 }, (t) => {
  assert.match(sample(t, { "rb/a.rb": "puts 1\n" }).out(), /not covered/);
});

test("unused: a deleted file is named and skipped, and an untracked file is no candidate", { timeout: 120000 }, (t) => {
  const p = sample(t, { "src/removed-one.js": "module.exports = 11;\n" });
  fs.rmSync(path.join(p.main, "src", "removed-one.js"));
  p.put("src/fresh-draft.js", "module.exports = 12;\n");
  const out = p.out();
  assert.match(row(out, "src/removed-one.js"), /deleted|not read|skipped/i, out);
  noRow(out, "src/fresh-draft.js");
});

test("unused: a link is named and never followed", { timeout: 120000 }, (t) => {
  const p = sample(t, { "src/real-part.js": "module.exports = 13;\n" });
  try { fs.symlinkSync(path.join(p.main, "src", "real-part.js"), path.join(p.main, "src", "linked-part.js"), "file"); } catch (error) { if (error.code === "EPERM") return t.skip("this Windows user may not make links"); throw error; }
  p.git("add", "-A");
  assert.match(row(p.out(), "src/linked-part.js"), /link|not read|skipped/i);
});

test("unused: a name inside a file over 1 MB still counts", { timeout: 120000 }, (t) => {
  const out = sample(t, { "src/big-used.js": "module.exports = 14;\n", "data/list.js": `// big-used\n${"//\n".repeat(400000)}` }).out();
  noRow(out, "src/big-used.js");
});

test("unused: a read past the budget gives no row, only how far it came", { timeout: 120000 }, (t) => {
  const p = sample(t);
  let out = "", err = "", clock = 0;
  const status = require("../../scripts/map/cli").main(["unused"], { cwd: p.main, now: () => (clock += 1000), budgetMs: 1, out: (text) => { out += text; }, err: (text) => { err += text; } });
  assert.equal(status, 0, err);
  assert.match(out, /not finished: \d+ of \d+ read/);
  noRow(out, "src/orphan.js");
});

// part A2: a part row is the one line holding the part's name. The import that keeps the holding file alive names no part.
const partRow = (out, name) => out.split("\n").find((line) => new RegExp(`\\b${name}\\b`).test(line)) || "";

test("unused: an export nothing holds or uses is a part row, unsure", { timeout: 120000 }, (t) => {
  const p = sample(t, {
    "src/cart.js": "function deadTotal() {}\nmodule.exports = { deadTotal };\n",
    "src/price.ts": "export function deadRate() {}\n",
    "shop/slug.py": "def dead_slug():\n    pass\n",
    "web/vite.config.js": "function deadPlugin() {}\nmodule.exports = { deadPlugin };\n",
    "src/app.js": "require(\"./cart\");\nrequire(\"./price\");\nrequire(\"../web/vite.config\");\n", "run_shop.py": "import shop.slug\n",
  });
  const out = p.out();
  for (const [name, file] of [["deadTotal", "src/cart.js"], ["deadRate", "src/price.ts"], ["dead_slug", "shop/slug.py"]]) {
    assert.ok(partRow(out, name).includes(file), `${name} with its file:\n${out}`);
    assert.match(partRow(out, name), /\bunsure\b/, out);
  }
  assert.match(partRow(out, "deadPlugin"), /unsure \(tool config\)/, out);
  const json = p.unused("--json");
  assert.equal(json.status, 0, json.stderr);
  assert.ok(JSON.parse(json.stdout).rows.some((one) => one.file === "src/cart.js" && one.name === "deadTotal"), json.stdout);
});

test("unused: an export another file or its own file uses is no part row", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "src/cart.js": [
      "function heldElsewhere() {}", "function usedAtHome() {}", "function heldByBigFile() {}", "function notHandedOn() {}",
      "function deadTotal() { return usedAtHome(); }", "module.exports = { heldElsewhere, usedAtHome, heldByBigFile, deadTotal };", "",
    ].join("\n"),
    "src/app.js": "const { heldElsewhere } = require(\"./cart\");\nheldElsewhere();\n",
    "data/list.js": `heldByBigFile();\n${"//\n".repeat(400000)}`,
  }).out();
  assert.match(partRow(out, "deadTotal"), /\bunsure\b/, out);
  noRow(out, "heldElsewhere", "usedAtHome", "heldByBigFile", "notHandedOn");
});

test("unused: a use inside the export itself counts, so the part is no row", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "src/cart.js": "function calledInExport() {}\nfunction listedInExport() {}\nfunction deadTotal() {}\nmodule.exports = { calledInExport, listedInExport, run: () => calledInExport(1), all: [listedInExport] };\nmodule.exports.deadTotal = deadTotal;\n",
    "src/page.mjs": "export function calledInSetup() {}\nexport default { setup() { calledInSetup(); } };\n",
    "src/conf.js": "exports.loadConfig = loadConfig;\nfunction loadConfig() {}\nexports.config = loadConfig();\n",
    "src/app.js": "require(\"./cart\");\nrequire(\"./page.mjs\");\nrequire(\"./conf\").config;\n",
  }).out();
  noRow(out, "calledInExport", "listedInExport", "calledInSetup", "loadConfig");
});

test("unused: an export only a test holds says only its test uses it", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "src/cart.js": "function testedTotal() {}\nmodule.exports = { testedTotal };\n", "src/app.js": "require(\"./cart\");\n",
    "test/cart.test.js": "const { testedTotal } = require(\"../src/cart\");\ntestedTotal();\n",
  }).out();
  assert.match(partRow(out, "testedTotal"), /only its test uses it, unsure/, out);
});

test("unused: an unused file is one file row, with no part rows", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "src/lost.js": "function lostOne() {}\nfunction lostTwo() {}\nmodule.exports = { lostOne, lostTwo };\n",
    "src/cart.js": "function deadTotal() {}\nmodule.exports = { deadTotal };\n", "src/app.js": "require(\"./cart\");\n",
  }).out();
  assert.match(partRow(out, "deadTotal"), /\bunsure\b/, out);
  assert.equal(out.split("\n").filter((line) => line.includes("src/lost.js")).length, 1, out);
  noRow(out, "lostOne", "lostTwo");
});
