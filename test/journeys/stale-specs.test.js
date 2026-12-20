// Stale specs (docs/specs/stale-specs.md, story #894), the journeys stale-fresh, stale-held, stale-unknown and the plan's part of
// stale-away: an agreed spec remembers main; a merge in its area holds the start until the main conversation compared the change
// (`spec-ready --changes`, `--still-right`, `--agreed`). Real CLI and hook in a temp project (spaces, non-ASCII letters).
// The rules and the knob: test/unit/stale-specs.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scene, land, ready, snap, specFile, hash8, VALUES, STALE } = require("../helpers/stale-specs");
const { start, specText } = require("../helpers/spec-ready");

const writer = (p) => start(p, "test-writer", 1, "feature/x");
const sha9 = (p, ref) => p.git("rev-parse", ref).trim().slice(0, 9);

test("stale-fresh: a merge of other files leaves the spec fresh; the yes writes the pin main <sha9>", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 8, pr: 51 });
  assert.doesNotMatch(ready(p).text, /stale/);
  const answer = writer(p);
  assert.equal(answer.blocked, false, answer.text);
  p.again({ owner: null });
  const done = ready(p, ["--agreed"]);
  assert.equal(done.status, 0, done.text);
  const line = new RegExp(`^Owner: agreed \\d\\d-\\d\\d, values ${hash8(VALUES)}, main ([0-9a-f]{9})$`, "m").exec(specFile(p));
  assert.ok(line, specFile(p));
  assert.equal(p.git("merge-base", "--is-ancestor", line[1], "dev") === "", true, "the pin is a commit of the base branch");
});

test("stale-held: a merge that changes a named file holds every door with its story and file; --changes prints those merges alone", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  land(p, { id: 8, pr: 51 });
  const line = ready(p);
  assert.equal(line.status, 1);
  assert.match(line.text, STALE);
  assert.match(line.text, /#7 \(src\/cart\.js\)/);
  assert.match(line.text, /compare them \(trickster story spec-ready 1 --changes\)/);
  assert.doesNotMatch(line.text, /#8\b/, "an unrelated merge is not named");
  const door = writer(p);
  assert.equal(door.blocked, true);
  assert.match(door.text, /#1: the spec is stale/);
  const brief = p.cli(["card", "brief", "1"]);
  assert.notEqual(brief.status, 0);
  assert.match(brief.stderr, /[^\n]*\(#1\): the spec is stale/);
  const changes = ready(p, ["--changes"]);
  assert.equal(changes.status, 0, changes.text);
  assert.match(changes.stdout, /#7\b/);
  assert.match(changes.stdout, /\b50\b/, "the PR");
  assert.match(changes.stdout, /src\/cart\.js/);
  assert.match(changes.stdout, /cart changed 50/, "the diff of the file that counts");
  assert.doesNotMatch(changes.stdout, /#8\b|lib\/unrelated/, "that merge alone");
});

test("stale-held: --still-right writes the Checked: line under Owner:, commits that file and opens the door; a merge landing after holds it again", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  assert.equal(writer(p).blocked, true);
  const before = p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  const done = ready(p, ["--still-right", "only the price is rounded é"]);
  assert.equal(done.status, 0, done.text);
  assert.match(specFile(p), new RegExp(`^Owner: agreed .*\\r?\\nChecked: \\d\\d-\\d\\d at main ${sha9(p, "dev")}, only the price is rounded é$`, "m"));
  assert.deepEqual(p.git("-C", p.wt, "diff", "--name-only", before, "HEAD").trim().split("\n"), ["docs/specs/ready-1.md"], "that one file");
  assert.equal(p.git("-C", p.wt, "status", "--porcelain", "--", "docs/specs/ready-1.md").trim(), "", "committed, not left dirty");
  const open = writer(p);
  assert.equal(open.blocked, false, open.text);
  land(p, { id: 9, pr: 52, files: { "src/cart.js": "cart changed 52" } });
  const again = writer(p);
  assert.equal(again.blocked, true, "a merge between the check and the start holds it again");
  assert.match(again.text, /#9 \(src\/cart\.js\)/);
  assert.doesNotMatch(again.text, /#7\b/, "the merge that was compared is not counted again");
});

test("stale-held: a new --agreed opens the door and moves the pin", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  assert.equal(writer(p).blocked, true);
  const done = ready(p, ["--agreed"]);
  assert.equal(done.status, 0, done.text);
  assert.match(specFile(p), /^Owner: agreed \d\d-\d\d, values [0-9a-f]{8}, main [0-9a-f]{9}$/m);
  const open = writer(p);
  assert.equal(open.blocked, false, open.text);
});

test("stale-held: --still-right is refused to a subagent, without a reason, with changed values and with other edits in the file: nothing is written", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  let was = snap(p);
  const refused = (what, done, pattern) => { assert.notEqual(done.status, 0, `${what}: ${done.text}`); assert.match(done.text, pattern, what); assert.deepEqual(snap(p), was, `${what}: nothing written`); };
  refused("subagent", ready(p, ["--still-right", "fine"], { TRICKSTER_AGENT: "1" }), /subagent/);
  refused("no reason", ready(p, ["--still-right"]), /reason|why/i);
  refused("blank reason", ready(p, ["--still-right", "  "]), /reason|why/i);
  fs.appendFileSync(path.join(p.wt, "docs", "specs", "ready-1.md"), "\nan edit nobody committed\n");
  was = snap(p);
  refused("other edits", ready(p, ["--still-right", "fine"]), /uncommitted/);
  p.git("-C", p.wt, "checkout", "--", "docs/specs/ready-1.md");
  p.again({ values: `${VALUES}\n3. A third value.`, hash: hash8(VALUES) });
  was = snap(p);
  refused("changed values", ready(p, ["--still-right", "fine"]), /Spec values/);
});

test("stale-unknown: a pin that is no commit here, fetched or not, holds the start and asks for a comparison of the whole spec", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const text = specText(1, { at: sha9(p, "main"), parts: { Touches: "**Files and callers**: `src/cart.js`." } }).replace(/^(Owner: .*)$/m, "$1, main 123456789");
  p.spec = p.again({ text });
  const done = ready(p);
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /[^\n]*\(#1\): the spec is stale/);
  assert.match(done.text, /whole spec/i);
  assert.equal(writer(p).blocked, true);
});

test("stale-away: story plan --path lists the agreed stories without tests that went stale", { timeout: 120000 }, (t) => {
  const p = scene(t, { owner: null });
  assert.equal(ready(p, ["--agreed"]).status, 0);
  assert.doesNotMatch(p.cli(["plan", "--path"]).stdout, /Stale:/, "fresh: no line");
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  assert.match(p.cli(["plan", "--path"]).stdout, /^Stale: .*\(#1\)/m);
});
