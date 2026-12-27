// docs/specs/one-audit.md, journey unused, part A1 (#1303): `trickster map unused [--json]` lists the code files nothing names.
// A row is one output line holding the file's path, with `unsure` and `only its test uses it` on that line.
// early: the last test reads this whole repository, its own result.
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
  // src/kept-part.js, imported from elsewhere, shows that src/ is read by import
  const base = { "src/orphan.js": "module.exports = 1;\n", "src/kept-part.js": "module.exports = 0;\n", "app/boot.js": "require(\"../src/kept-part\");\n" };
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
const unsure = (out, ...files) => { for (const file of files) assert.match(row(out, file), /unsure/, `${file}:\n${out}`); };

test("unused: a file nothing speaks for, beside imported modules, is a sure row", { timeout: 120000 }, (t) => {
  const out = sample(t).out();
  assert.match(row(out, "src/orphan.js"), /unused file$/, out);
});

// the reviewer's made-up cases: each is in use, or could be, and nothing names it in code
const IN_USE = [
  ["Next.js root layout", "app/layout.tsx", "export default function Root() {}\n"],
  ["Next.js page", "app/cart/page.tsx", "export default function Cart() {}\n"],
  ["Next.js loading", "app/cart/loading.tsx", "export default function L() {}\n"],
  ["Next.js middleware", "middleware.ts", "export function middleware() {}\n"],
  ["loaded from one folder over", "src/commands/refund.js", "1;\n"],
  ["the script that starts it all", "run.js", "require('./src/core/load');\n"],
  ["Python main guard", "scripts/backfill.py", "def main():\n    pass\n\nif __name__ == \"__main__\":\n    main()\n"],
  ["Django management command", "shop/management/commands/send_digest.py", "class Command:\n    pass\n"],
  ["a site served from docs/", "docs/gallery.js", "1;\n"],
  ["run from a README", "ops/rotate-keys.js", "1;\n"],
];

test("unused: a file that may be in use without an import is unsure", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    ...Object.fromEntries(IN_USE.map(([, file, text]) => [file, text])),
    "src/core/load.js": "const path = require('path'), fs = require('fs');\nconst dir = path.join(__dirname, '..', 'commands');\nfor (const f of fs.readdirSync(dir)) require(path.join(dir, f));\n",
    "docs/index.html": "<script src=\"gallery.js\"></script>\n", "README.md": "Run `node ops/rotate-keys.js`.\n",
  }).out();
  for (const [name, file] of IN_USE) assert.match(row(out, file), /unsure/, `${name}:\n${out}`);
});

test("unused: a file of a folder that a joined path names is unsure, also beside imported modules", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "app/load.js": "const path = require('path');\nmodule.exports = path.join(__dirname, '..', 'src');\n",
  }).out();
  unsure(out, "src/orphan.js");
});

test("unused: a file that reads the command line is unsure", { timeout: 120000 }, (t) => {
  unsure(sample(t, { "src/seed-rows.js": "console.log(process.argv[2]);\n" }).out(), "src/seed-rows.js");
});

test("unused: this repository has no sure row", { timeout: 120000 }, () => {
  const { rows } = require("../../scripts/map/unused").find(ROOT);
  assert.match(rows.find((one) => one.file === "dashboard-src/vite.config.js")?.unsure || "", /tool config/);
  assert.deepEqual(rows.filter((one) => !one.unsure).map((one) => one.file), []);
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
  assert.match(row(out, "src/csv-export.js"), /only its test uses it/, out);
  unsure(out, "src/csv-export.js");
});

test("unused: an alias import, a monorepo package path and a Python dotted import give no row", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "web/lib/cart.ts": "export const cart = 1;\n", "web/shop.ts": "import { cart } from \"@/lib/cart\";\nexport default cart;\n",
    "packages/ui/button.js": "module.exports = 5;\n", "apps/site/page-one.js": "require(\"@shop/ui/button\");\n",
    "shop/tools/slug.py": "def slug():\n    pass\n", "run_shop.py": "from shop.tools.slug import slug\n",
  }).out();
  noRow(out, "web/lib/cart.ts", "packages/ui/button.js", "shop/tools/slug.py");
});

test("unused: a generic name found by its bare name only is unsure, not dropped", { timeout: 120000 }, (t) => {
  const out = sample(t, { "lib/one/utils.js": "module.exports = 6;\n", "src/keeper.js": "const utils = {};\nmodule.exports = utils;\n" }).out();
  unsure(out, "lib/one/utils.js");
});

test("unused: a shebang file, __main__, a type file, a tool config and route, migration and plugin folders are unsure", { timeout: 120000 }, (t) => {
  const files = {
    "tools/seed.js": "#!/usr/bin/env node\n", "pkg/__main__.py": "print(1)\n", "types/shapes.d.ts": "export type Shape = 1;\n",
    "vite.config.js": "module.exports = {};\n", "app/routes/about.js": "module.exports = 7;\n",
    "db/migrations/001_start.py": "x = 1\n", "plugins/mailer.js": "module.exports = 8;\n",
  };
  unsure(sample(t, files).out(), ...Object.keys(files));
});

test("unused: a published package's export and a computed name are unsure", { timeout: 120000 }, (t) => {
  const out = sample(t, {
    "package.json": JSON.stringify({ name: "shop", version: "1.0.0", exports: { "./extra/*": "./extra/*.js" } }),
    "extra/thing.js": "module.exports = 9;\n",
    "src/pay-run.js": "module.exports = (name) => require(\"./handlers/\" + name);\n",
    "src/handlers/refund.js": "module.exports = 10;\n",
  }).out();
  unsure(out, "extra/thing.js", "src/handlers/refund.js");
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
