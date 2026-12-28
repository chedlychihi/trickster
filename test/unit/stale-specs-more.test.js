// Additional code regressions for #894: portable pins, one fetch, unattended planning and repeated agreement.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scene, land, ready, specFile, SPEC, VALUES, hash8 } = require("../helpers/stale-specs");
const { story } = require("../helpers/inbox-work");
const { readySpec } = require("../helpers/spec-ready");
const { gitIn } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");
const { assess } = require("../../scripts/story/spec-ready");

function secondClone(p) {
  const root = path.join(p.dir, "second clone é");
  p.git("clone", "-q", "--no-local", "--branch", "feature/x", p.main, root);
  gitIn(root, "branch", "dev", "origin/dev");
  const state = path.join(root, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(state, "stories.json"), p.raw());
  fs.writeFileSync(path.join(state, "clone.json"), JSON.stringify({ cloneId: "b" }));
  return openStore(root);
}
const item = (store) => store.read().items.find((one) => one.id === 1);
const pin = (text) => /^Owner: .* main ([0-9a-f]{9})$/m.exec(text)?.[1];

test("another clone reads the same pin and stale answer without agreement facts", { timeout: 120000 }, (t) => {
  const p = scene(t, { owner: null });
  const expected = p.git("merge-base", "feature/x", "dev").trim().slice(0, 9);
  assert.equal(ready(p, ["--agreed"]).status, 0);
  assert.equal(pin(specFile(p)), expected);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  const q = secondClone(p);
  assert.equal(pin(gitIn(q.root, "show", `HEAD:${SPEC}`)), expected);
  assert.match(assess(p.store(), p.item(1)).line, /#7 \(src\/cart\.js\)/);
  assert.equal(assess(q, item(q)).line, assess(p.store(), p.item(1)).line);
});

test("an unknown pin fetches once and resolves against a local remote", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const q = secondClone(p);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "already compared" } });
  const head = p.git("rev-parse", "dev").trim();
  const text = gitIn(q.root, "show", `HEAD:${SPEC}`).replace(/^(Owner: .*)$/m, `$1, main ${head.slice(0, 9)}`);
  fs.writeFileSync(path.join(q.root, SPEC), text);
  gitIn(q.root, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-am", "Pin from another machine");
  const calls = [];
  const { runGit } = require("../../scripts/story/specs");
  const git = (args, options) => { calls.push(args); return runGit(args, options); };
  const done = assess(q, item(q), { git });
  assert.equal(calls.filter((args) => args.includes("fetch")).length, 1, "one fetch attempt for the missing pin");
  assert.equal(done.line, undefined, "the fetched pin is known and fresh");
  assert.equal(gitIn(q.root, "rev-parse", head.slice(0, 9)).trim(), head);
});

test("the Away plan skips and names a stale story, then takes it after comparison; a later merge is checked again", { timeout: 120000 }, (t) => {
  const p = scene(t, { stories: [story(2, { kind: "fix", link: { branch: "feature/y" } })] });
  readySpec(p, 2, { branch: "feature/y", parts: { Touches: "**Files and callers**: `lib/other/file.js`." } });
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  const { awayPlan } = require("../../scripts/story/needs-you");
  const store = p.store();
  const plan = () => awayPlan({ stories: store.read().items, config: store.config, ctx: { store } });
  const held = plan();
  assert.deepEqual(held.ids, [2]);
  assert.match(held.line, /#1.*spec is stale.*#7 \(src\/cart\.js\)/);
  assert.equal(ready(p, ["--still-right", "the cart contract still fits"]).status, 0);
  assert.deepEqual(plan().ids, [1, 2]);
  land(p, { id: 8, pr: 51, files: { "src/cart.js": "changed again" } });
  assert.deepEqual(plan().ids, [2]);
  assert.match(plan().line, /#8 \(src\/cart\.js\)/);
});

test("--agreed twice records the fact twice without an empty second commit", { timeout: 120000 }, (t) => {
  const p = scene(t, { owner: null });
  assert.equal(ready(p, ["--agreed"]).status, 0);
  const before = p.git("rev-parse", "feature/x").trim();
  const again = ready(p, ["--agreed"]);
  assert.equal(again.status, 0, again.text);
  assert.equal(p.git("rev-parse", "feature/x").trim(), before);
  const facts = p.facts().trim().split("\n").map(JSON.parse).filter((one) => one.kind === "spec-agreed");
  assert.equal(facts.length, 2);
  assert.ok(facts.every((one) => one.data.commit === before));
});

test("the first yes pins the merge base; a stale yes pins the compared base head", { timeout: 120000 }, (t) => {
  const p = scene(t, { owner: null });
  const base = p.git("merge-base", "feature/x", "dev").trim().slice(0, 9);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  assert.equal(ready(p, ["--agreed"]).status, 0);
  assert.equal(pin(specFile(p)), base, "a first yes cannot claim to have read newer main");
  assert.match(ready(p).text, /spec is stale/);
  assert.equal(ready(p, ["--agreed"]).status, 0);
  assert.equal(pin(specFile(p)), p.git("rev-parse", "dev").trim().slice(0, 9));
  assert.doesNotMatch(ready(p).text, /stale/);
});

test("legacy Owner lines use the merge base when that line was written", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  p.git("-C", p.wt, "merge", "-q", "dev");
  assert.match(ready(p).text, /#7 \(src\/cart\.js\)/, "catching up the branch does not silently move a legacy pin");
});

test("--still-right requires an existing yes and a single line, preserving every byte on refusal", { timeout: 120000 }, (t) => {
  const p = scene(t, { owner: null });
  const was = specFile(p);
  assert.notEqual(ready(p, ["--still-right", "fine"]).status, 0);
  assert.equal(specFile(p), was);
  assert.equal(ready(p, ["--agreed"]).status, 0);
  const agreed = specFile(p);
  assert.notEqual(ready(p, ["--still-right", "line one\nline two"]).status, 0);
  assert.equal(specFile(p), agreed);
});

test("stale warn and specReady warn are independent knobs", { timeout: 120000 }, (t) => {
  const p = scene(t, { config: { work: { profiles: { normal: { specReady: "warn", staleSpecs: "block" } } } } });
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  const done = p.cli(["card", "brief", "1"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /spec is stale/);
});

test("changed values of a normal story ask the owner, not the critic, before any stale refusal", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "changed" } });
  p.again({ values: `${VALUES}\n3. Another value.`, hash: hash8(VALUES) });
  assert.match(ready(p).text, /Spec values.*owner agreed/);
  assert.doesNotMatch(ready(p).text, /ask the critic/);
  assert.doesNotMatch(ready(p).text, /spec is stale/);
});
