// #1273 values 2 and 3 (docs/specs/first-try.md, journey card-list, Test plan 3 and 4): `card save` and `card brief` name every
// reason at once; `card save --check` prints the same list and writes nothing. Story #1 is in flight and declares src/a.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { smallCard, FIRST_RUN } = require("../helpers/card");
const Cards = require("../../scripts/story/cards");

function project(t) {
  const p = parallel(t);
  p.story({ files: ["src/a.js"], branch: "feature/a-1-first", tree: false });
  p.story({ kind: "feature" });
  p.card = (name, text) => { const file = path.join(p.dir, `${name} é.md`); fs.writeFileSync(file, text); return file; };
  p.bytes = () => fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  return p;
}
const HEAD = /things are missing for a job card on [^\n]*#2\)?:/;
// four gaps: no spec, no tests-written fact, a step with no Test, a file #1 declares
const REASONS = [/no spec found/, /tests-written/, /Card is missing: [^\n]*step 1 Test/, /\(#1\) declares src\/a\.js/];
const BAD = smallCard({ change: "The change é", files: ["src/a.js"], check: "", risk: FIRST_RUN });

test("card save names every gap at once and saves nothing; --check says the same; two saves on one file: one wins", { timeout: 240000 }, async (t) => {
  const p = project(t);
  const before = p.bytes();
  for (const flag of [[], ["--check"]]) {
    const run = p.run("story", ["card", "save", "2", p.card("bad", BAD), "--route", "risky", ...flag]);
    assert.equal(run.status, 1, p.say(run));
    assert.match(run.stderr + run.stdout, HEAD);
    for (const reason of REASONS) assert.match(run.stderr + run.stdout, reason, flag.join(""));
  }
  assert.equal(p.store.hasCard(2), false);
  assert.equal(p.bytes(), before, "nothing written");
  p.story({ branch: "feature/a-3-one", tree: false });
  p.story({ branch: "feature/a-4-two", tree: false });
  const card = p.card("race", smallCard({ files: ["src/race.js"] }));
  const good = p.run("story", ["card", "save", "3", card, "--check"]);
  assert.equal(good.status, 0, p.say(good));
  assert.match(good.stdout, /the card can be saved/);
  assert.equal(p.store.hasCard(3), false, "--check saves nothing");
  const both = await Promise.all(["3", "4"].map((id) => p.start("story", ["card", "save", id, card]).done));
  assert.deepEqual(both.map((one) => one.code).sort(), [0, 1], both.map((one) => one.output).join("\n"));
});

test("card brief names every gap at once, before it makes a branch", { timeout: 240000 }, (t) => {
  const p = project(t);
  Cards.saveCard(p.store.dir, 2, smallCard({ files: ["src/a.js"] }), { for: "either", now: Date.now() });
  const run = p.run("story", ["card", "brief", "2"]);
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /no spec found/);
  assert.match(run.stderr, /\(#1\) declares src\/a\.js/);
  assert.equal(p.git("branch", "--list", "*a-2-*").trim(), "");
});

const bytes = (folder) => Object.fromEntries(fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile()).map((entry) => {
    const file = path.join(entry.parentPath, entry.name);
    return [path.relative(folder, file), fs.readFileSync(file).toString("base64")];
  }));

test("--check and a refused save leave every store file and the freed mark unchanged", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => item.id === 2 ? { ...item, freed: true } : item) } }));
  const before = bytes(p.store.dir);
  for (const flags of [[], ["--check"]]) {
    const run = p.run("story", ["card", "save", "2", p.card("free", BAD.replace("src/a.js", "src/free.js")), "--route", "risky", ...flags]);
    assert.equal(run.status, 1, p.say(run));
    assert.deepEqual(bytes(p.store.dir), before);
  }
  const card = p.card("good", smallCard({ files: ["src/free.js"] }));
  const run = p.run("story", ["card", "save", "1", card, "--check"]);
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /the card can be saved/);
  assert.deepEqual(bytes(p.store.dir), before);
});

test("a throwing gate is one reason and the other gates still report their gaps", { timeout: 120000 }, (t) => {
  const p = project(t);
  const ready = require("../../scripts/story/spec-ready");
  t.mock.method(ready, "assess", () => { throw new Error("spec read exploded"); });
  const probe = require("../../scripts/story/design-probe");
  t.mock.method(probe, "cardRefusal", () => { throw new Error("probe exploded"); });
  const errors = [], output = [];
  const status = require("../../scripts/story/cli").main(["card", "save", "2", p.card("throw", BAD), "--route", "risky", "--for", "codex"], {
    cwd: p.main, env: p.env, out: (line) => output.push(line), err: (line) => errors.push(line),
  });
  assert.equal(status, 1, output.join("\n"));
  for (const reason of [...REASONS.slice(1), /spec read exploded/, /probe exploded/]) assert.match(errors.join("\n"), reason);
  assert.equal(p.store.hasCard(2), false);
});

test("route, Codex and card-row refusals are collected; wrong calls answer alone", { timeout: 120000 }, (t) => {
  const p = project(t);
  const card = p.card("route", BAD.replace("src/a.js", "scripts/hooks/guard.js"));
  const run = p.run("story", ["card", "save", "2", card, "--route", "normal", "--for", "codex"]);
  assert.equal(run.status, 1, p.say(run));
  for (const reason of [/owner's decision first/, /no spec found/, /tests-written/, /Card is missing:/]) assert.match(p.say(run), reason);
  const wrong = p.run("story", ["card", "save", "2", card, "--for", "unknown"]);
  assert.equal(wrong.status, 1, p.say(wrong));
  assert.match(wrong.stderr, /--for is one of/);
  assert.doesNotMatch(wrong.stderr, /things are missing|no spec found|tests-written/);
});

test("card save fetches the drawings after the start lock is released", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.story({ branch: "feature/a-3-one", tree: false });
  const seen = path.join(p.dir, "lock seen é"), preload = path.join(p.dir, "watch drawings é.js");
  fs.writeFileSync(preload, `const Module = require("node:module"), fs = require("node:fs"), path = require("node:path");
const load = Module._load;
Module._load = function (request, ...rest) {
  const loaded = load.call(this, request, ...rest);
  if (request === "./drawings" && !loaded.watched) {
    const restore = loaded.watched = loaded.restoreStory;
    loaded.restoreStory = (store, ...args) => { fs.writeFileSync(${JSON.stringify(seen)}, String(fs.existsSync(path.join(store.dir, "story-start.lock")))); return restore(store, ...args); };
  }
  return loaded;
};
`);
  p.env.NODE_OPTIONS = `--require ${JSON.stringify(preload.replace(/\\/g, "/"))}`;
  const run = p.run("story", ["card", "save", "3", p.card("good", smallCard({ files: ["src/b.js"] }))]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.readFileSync(seen, "utf8"), "false");
});
