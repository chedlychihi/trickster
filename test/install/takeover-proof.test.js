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

/** The takeover branch of a grown project with these files, its lanes replaced; --check's text */
function checked(t, { files, lanes, change = () => {} }) {
  const p = K.grown(t, { files });
  K.startBranch(p);
  const config = JSON.parse(K.read(p.main, "trickster.config.json"));
  config.lanes = lanes;
  K.put(p.main, "trickster.config.json", JSON.stringify(config));
  change(p);
  p.savePlan();
  K.commitAll(p, "half");
  return p.audit("--check").text;
}
const lane = (name, command) => ({ name, command, files: ["test/**"] });

test("a test file no lane runs is named though no broken entry was written", LONG, (t) => {
  const text = checked(t, { files: { "test/a.test.js": "", "test/red.test.js": "" }, lanes: [lane("unit", "node --test test/a.test.js"), lane("lint", "npm run lint -- --ignore=dist")] });
  assert.match(text, /open: test\/red\.test\.js: no lane runs it and it is not set aside/);
  assert.doesNotMatch(text, /dist: a lane leaves it out/);
  assert.doesNotMatch(text, /test files not counted/);
});

test("a lane that lists its own files: --check says it did not count them", LONG, (t) => {
  const text = checked(t, { files: { "test/a.test.js": "" }, lanes: [lane("unit", "npx vitest run --exclude test/a.test.js")] });
  assert.match(text, /note: test files not counted: lane unit lists its own/);
  assert.match(text, /open: test\/a\.test\.js: a lane leaves it out and no broken entry names it/);
});

test("a retired MCP server or check row names its file; a team playbook the project had is judged like any file", LONG, (t) => {
  const playbook = "docs/rules/team-playbook.md";
  const text = checked(t, { files: { [playbook]: "# Team\n\nAsk first.\n" }, lanes: [lane("unit", "node run-tests.js")], change: (p) => {
    p.git("rm", "-q", playbook);
    for (const row of p.plan.parts) if (row.id === "mcp:tickets-server" || row.id === "check:unit") row.do = "retire";
    K.put(p.main, ".mcp.json", "{}");
    K.put(p.main, "package.json", JSON.stringify({ name: "shop" }));
  } });
  assert.match(text, /open: docs\/rules\/team-playbook\.md: changed or gone without a row/);
  assert.doesNotMatch(text, /open: (\.mcp|package)\.json: changed or gone/);
});
