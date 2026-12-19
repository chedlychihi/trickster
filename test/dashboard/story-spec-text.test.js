// docs/specs/story-window-look.md, Threat model and value 6: the story names its spec by file name only (`docs.spec`), and the window reads
// the text through /api/reports/spec/<name>?text. A hand-edited or sloppy fact must give no text of a file outside docs/specs/.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/new-story-window");

const { sample, serve, ask, json, full, fact } = H;
const T = { timeout: 120000 };
const OUTSIDE = "outside-the-specs-folder";
async function served(t) {
  const { where } = sample(t);
  const specs = path.join(where.main, "docs", "specs");
  fs.mkdirSync(path.join(specs, "folder.md"), { recursive: true });
  fs.writeFileSync(path.join(specs, "cart.md"), "# Cart\n<script>alert(1)</script>\n");
  fs.writeFileSync(path.join(specs, "big.md"), "a".repeat(300 * 1024));
  fs.writeFileSync(path.join(where.main, "docs", "x.md"), OUTSIDE);
  fs.mkdirSync(path.join(where.main, "outside"));
  fs.writeFileSync(path.join(where.main, "outside", "in.md"), OUTSIDE);
  fs.symlinkSync(path.join(where.main, "outside"), path.join(specs, "link.md"), "junction"); // a junction on Windows: no right needed
  return { where, dashboard: await serve(t, where.main) };
}
let age = 1000000;
/** The newest spec fact is `spec`; then what the story names and what reading it gives */
async function named(where, dashboard, spec) {
  fact(where, 1, "spec-agreed", { ago: (age -= 1000), data: { spec } });
  const { docs } = await full(dashboard, 1);
  assert.ok(docs, "docs is sent (not built yet)");
  const answer = docs.spec ? await ask(dashboard, `/api/reports/spec/${encodeURIComponent(docs.spec)}?text`) : null;
  return { name: docs.spec ?? null, answer };
}

test("the story's latest spec fact names its file, read as text exactly as written", T, async (t) => {
  const { where, dashboard } = await served(t);
  const { name, answer } = await named(where, dashboard, "docs/specs/cart.md");
  assert.equal(name, "cart.md");
  assert.equal(answer.status, 200);
  assert.equal(json(answer).text, "# Cart\n<script>alert(1)</script>\n");
});

test("a story with no spec fact names no spec", T, async (t) => {
  const { dashboard } = await served(t);
  const { docs } = await full(dashboard, 1);
  assert.equal(docs?.spec, null);
});

test("a fact naming a file outside docs/specs, a stream, a link or a folder gives no text", T, async (t) => {
  const { where, dashboard } = await served(t);
  const bad = ["docs/specs/../x.md", "docs/specs/..\\..\\x.md", "docs/specs/a.md:b.md", path.join(where.main, "docs", "x.md"), "docs/specs/link.md", "docs/specs/folder.md"];
  assert.equal((await named(where, dashboard, "docs/specs/cart.md")).name, "cart.md", "control: a good fact is named");
  for (const spec of bad) {
    const { answer } = await named(where, dashboard, spec);
    if (answer) {
      assert.equal(answer.status, 404, spec);
      assert.ok(!answer.body.includes(OUTSIDE), spec);
    }
  }
});

test("a spec over 200 KB comes back cut there, marked truncated", T, async (t) => {
  const { where, dashboard } = await served(t);
  const { answer } = await named(where, dashboard, "docs/specs/big.md");
  const body = json(answer);
  assert.deepEqual([body.truncated, body.text.length], [true, 200 * 1024]);
});
