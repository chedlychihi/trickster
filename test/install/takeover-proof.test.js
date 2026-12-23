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

test("--check proves every claim: an item's story, a set-aside test's story, lines for a deletion, settings values", LONG, (t) => {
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

const NOTE = /^note: not proven to run, look at them: .*$/m;
const block = (out) => NOTE.exec(out)?.[0] || "";

/** A finished take over (every row done, lanes approved and green) with these files and, when given, this lane name */
async function finished(t, files, name = "unit", command = "node run-tests.js") {
  const p = K.startBranch(K.grown(t, { files }));
  const config = JSON.parse(K.read(p.main, "trickster.config.json"));
  Object.assign(config.lanes[0], { name, command });
  K.put(p.main, "trickster.config.json", JSON.stringify(config));
  await K.setUp(p);
  K.makeStories(p);
  K.applyRows(p);
  K.prove(p);
  return p.audit("--check");
}

test("a red test in no lane and not recorded: green, named in the block and in the pull request text", LONG, async (t) => {
  const run = await finished(t, { "test/red.test.js": "process.exit(1);\n" });
  assert.equal(run.status, 0, run.text);
  assert.match(block(run.stdout), /test\/red\.test\.js.*unit picks its files itself/);
  assert.match(run.stdout.slice(run.stdout.indexOf("For the pull request:")), /not proven to run, look at them: `test\/red\.test\.js`/, "a code span there: no mention");
});

test("the only lane is lint: green, and the block is printed", LONG, async (t) => {
  const run = await finished(t, { "test/a.test.js": "" }, "lint");
  assert.equal(run.status, 0, run.text);
  assert.match(block(run.stdout), /test\/a\.test\.js/);
});

test("every name is printed, a folder with more than 10 is one line; a file a lane names counts as named", LONG, (t) => {
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`src/__tests__/n${at}.js`, ""]));
  const few = Object.fromEntries(Array.from({ length: 9 }, (_, at) => [`lib/n${at}.test.js`, ""]));
  const out = block(checked(t, { files: { "test/eslint.test.js": "", ...many, ...few }, lanes: [lane("unit", "node --test test/eslint.test.js")] }));
  assert.match(out, /src\/__tests__\/ \(12 files\)/);
  for (const at of [0, 8]) assert.match(out, new RegExp(`lib/n${at}\\.test\\.js`));
  assert.doesNotMatch(out, /eslint|more|picks its files|not looked at/);
});

test("every name a test file goes by is seen; an excluded build folder is no test; other languages are said not to be looked at", LONG, (t) => {
  const names = ["src/__tests__/cart.js", "a-test.js", "a_test.js", "a-spec.ts", "a_spec.js", "test/plain.js", "test.js"];
  const files = { ...Object.fromEntries(names.map((name) => [name, ""])), "dist/out.js": "", "test/helpers/h.js": "", "test/fixtures/f.test.js": "", "cmd/main.go": "" };
  const out = block(checked(t, { files, lanes: [lane("lint", "npm run lint -- --ignore=dist")] }));
  for (const name of names) assert.ok(out.includes(name), `${name}: ${out}`);
  assert.doesNotMatch(out, /\bdist\b|helpers|fixtures/);
  assert.match(out, /test files of other languages \(Go, Ruby, Java[^)]*\) are not looked at/);
});

test("an excluded file is printed by its own name, before the folder line, in the terminal and in the pull request", LONG, async (t) => {
  const files = Object.fromEntries(["red", ...Array.from({ length: 11 }, (_, at) => `n${at}`)].map((name) => [`src/__tests__/${name}.js`, ""]));
  const run = await finished(t, files, "unit", "node run-tests.js --exclude src/__tests__/red.js");
  assert.equal(run.status, 0, run.text);
  const [note, pull] = [block(run.stdout), run.stdout.slice(run.stdout.indexOf("For the pull request:"))];
  assert.match(note, /look at them: src\/__tests__\/red\.js, src\/__tests__\/ \(11 files\)/);
  assert.match(pull, /look at them: `src\/__tests__\/red\.js`, `src\/__tests__\/` \(11 files\)/);
});

test("a folder set aside covers its files; a set-aside path the base does not have is open", LONG, (t) => {
  const text = checked(t, { files: { "test/red.test.js": "", "test/deep/red.test.js": "" }, lanes: [lane("unit", "node run-tests.js")], change: (p) => {
    p.plan.broken.push({ file: "test/", since: K.AT, lane: "unit" }, { file: "gone", since: K.AT, lane: "unit" });
  } });
  assert.doesNotMatch(text, NOTE);
  assert.match(text, /open: gone: set aside, but the base has no such file or folder/);
  assert.doesNotMatch(text, /open: test\/: set aside, but/);
});

test("a chained lint and pytest lane: the ignored file is named, and blocks nothing by itself", LONG, (t) => {
  const text = checked(t, { files: { "tests/test_red.py": "" }, lanes: [lane("unit", "npm run lint && pytest --ignore=tests/test_red.py")] });
  assert.match(block(text), /tests\/test_red\.py.*unit picks its files itself/);
  assert.doesNotMatch(text, /open: tests\/test_red/);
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
