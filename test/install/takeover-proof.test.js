// Take over (#1212), the proof and the secrets: every claim of the plan file (parts, items, broken) is proven by --check,
// and a part or line with a secret is never taken into a story or changed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const K = require("../helpers/takeover");

const LONG = { timeout: 600000 };
const KEY = ["-----BEGIN ", "RSA PRIVATE KEY-----"].join(""); // assembled: this file holds no key
test.after(K.dispose);

test("--check proves every claim: an item's story, a set-aside test's story, lines for a deletion, settings values, the test files", LONG, (t) => {
  const settings = { ...JSON.parse(K.FILES[".claude/settings.json"]), sandbox: { enabled: true } };
  const p = K.grown(t, { files: { ".claude/settings.json": JSON.stringify(settings), "notes.txt": "one\ntwo\n", "other.txt": "one\ntwo\n",
    "test/a.test.js": "", "test/b.test.js": "", "test/c.test.js": "" } });
  K.startBranch(p);
  K.put(p.main, ".claude/settings.json", JSON.stringify({ ...settings, sandbox: { enabled: false } }));
  const config = JSON.parse(K.read(p.main, "trickster.config.json"));
  config.lanes = [{ name: "unit", command: "node --test test/a.test.js", files: ["test/**"] }];
  K.put(p.main, "trickster.config.json", JSON.stringify(config));
  p.git("rm", "-q", "notes.txt", "other.txt");
  p.plan.items.push({ file: "docs/plan.md", lines: "1-1", story: "a-99" }, { file: "notes.txt" }, { file: "other.txt", lines: "1-1", left: "old" });
  p.plan.broken.push({ file: "test/b.test.js", since: K.AT, lane: "unit", story: "a-98" });
  p.savePlan();
  K.commitAll(p, "half");
  const run = p.audit("--check");
  assert.equal(run.status, 1, run.text);
  assert.match(run.text, /open: docs\/plan\.md:1-1: no story a-99/);
  assert.match(run.text, /open: test\/b\.test\.js: no story for this set-aside test/);
  assert.match(run.text, /open: notes\.txt: changed or gone without a row/);
  assert.match(run.text, /open: other\.txt line 2: no story and no reason/);
  assert.match(run.text, /open: \.claude\/settings\.json: key sandbox changed or is gone/);
  assert.match(run.text, /open: test\/c\.test\.js: no lane runs it and it is not set aside/);
  assert.doesNotMatch(run.text, /open: test\/[ab]\.test\.js: no lane runs it/);
});

test("--plan refuses a retired plan file with lines no item covers", LONG, (t) => {
  const p = K.grown(t);
  const file = path.join(p.dir, "plan.json");
  fs.writeFileSync(file, JSON.stringify(K.planFor(p, K.parts(p), { "TODO.md": { do: "retire", why: "old" } })));
  const run = p.audit("--plan", file);
  assert.equal(run.status, 1, run.text);
  assert.match(run.text, /TODO\.md lines 1: no story and no reason/);
});

test("a file with a secret is never changed or copied: --plan refuses its row and its items, the table says yours", LONG, (t) => {
  const p = K.grown(t, { files: { "docs/roadmap.md": `- [ ] ship\n\n${KEY}\nAAAA\n` } });
  const found = K.parts(p);
  const file = path.join(p.dir, "plan.json");
  const run = (rows, items = []) => {
    fs.writeFileSync(file, JSON.stringify(K.planFor(p, found, rows, { items })));
    return p.audit("--plan", file);
  };
  const refused = run({ "docs/roadmap.md": { do: "turn into", why: "items" } }, [{ file: "docs/roadmap.md", lines: "1-4", title: "ship" }]);
  assert.equal(refused.status, 1, refused.text);
  assert.match(refused.text, /plan:docs\/roadmap\.md: holds a secret: only yours, keep or leave/);
  assert.match(refused.text, /docs\/roadmap\.md:1-4: the file holds a secret/);
  assert.ok(!refused.text.includes("AAAA"));
  const table = run({});
  assert.equal(table.status, 0, table.text);
  assert.match(table.stdout, /\| docs\/roadmap\.md \| yours \| holds a secret/);
});
