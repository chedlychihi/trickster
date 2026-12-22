// docs/specs/story-pipeline.md part B (#1116, R5): one next list, `trickster story next-list`: blockers first, the owner's typed
// steps (a story, a `#a-#b` range in the text) in their order, else the active tracks' stories; only To do stories, the first 6;
// a main stands for itself and its To do parts. A temp project (spaces, non-ASCII letters) through the CLI; gh is faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main } = require("../helpers/simplify");

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const track = (id, stories = []) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null });
const merged = (id) => story(id, { doneAt: ago(1), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(1) } });

function project(t, items, tracks = []) {
  const p = simplify(t);
  p.seed(items);
  p.view({});
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks, needs: [] }, null, 2));
  /** the story numbers `story next-list` prints, one line each, in order; a line is "<place> #<id> <title>" */
  p.next = () => {
    const done = p.run("next-list");
    assert.equal(done.status, 0, `story next-list: ${done.stdout}${done.stderr}`);
    return done.stdout.split(/\r?\n/).filter((line) => /^\s*\d+\D.*#\d+/.test(line)).map((line) => Number(/#(\d+)/.exec(line)[1]));
  };
  return p;
}
const todo = (p, ...ids) => ids.forEach((id) => assert.equal(p.item(id).stage, "todo", `fixture: #${id} is in To do`));

test("with no steps the list is the blockers, then the tracks' To do stories in track then story order", { timeout: 180000 }, (t) => {
  const items = [story(1), story(2), story(3, { tag: "ship-blocker" }), story(4), story(5, { inbox: true }), story(6, { hold: { reason: "later", at: ago(1) } }), merged(7), story(8)];
  const p = project(t, items, [track("beta", [4, 5]), track("alpha", [7, 6, 2, 1, 8])]);
  todo(p, 1, 2, 3, 4, 8);
  assert.deepEqual(p.next().slice(0, 5), [3, 4, 2, 1, 8]);
});

test("the list stops at the first 6 To do stories", { timeout: 180000 }, (t) => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8];
  const p = project(t, ids.map((id) => story(id)), [track("alpha", ids)]);
  assert.deepEqual(p.next(), [1, 2, 3, 4, 5, 6]);
});

test("the owner's typed steps come in their order: a story, a #a-#b range in the text; done steps, PR refs and free text name none", { timeout: 180000 }, (t) => {
  const items = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12].map((id) => story(id)).concat(merged(5));
  items.sort((a, b) => a.id - b.id);
  const p = project(t, items);
  todo(p, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12);
  p.ok("status", "step", "add", "Skipped #8-#9 é");
  p.ok("status", "step", "done", "1");
  p.ok("status", "step", "add", "Shipped as #10-#11 é", "--pr", "77");
  p.ok("status", "step", "add", "Call the host é");
  p.ok("status", "step", "add", "Pinned #2-#6 é");
  p.ok("status", "step", "add", "Then twelve é", "--story", "12");
  p.ok("status", "step", "add", "Then seven é", "--story", "7");
  assert.deepEqual(p.next().slice(0, 6), [2, 3, 4, 6, 12, 7]);
});

test("a main story stands for itself and its To do parts, not its done ones", { timeout: 180000 }, (t) => {
  const items = [story(1), main(3), story(4, { parent: 3 }), merged(5), story(6, { parent: 3 })];
  items[3] = { ...items[3], parent: 3 };
  const p = project(t, items);
  todo(p, 1, 4, 6);
  p.ok("status", "step", "add", "The main é", "--story", "3");
  p.ok("status", "step", "add", "Then one é", "--story", "1");
  assert.deepEqual(p.next().slice(0, 4), [3, 4, 6, 1]);
});

test("a project with no open story gives an empty list and exit 0", { timeout: 180000 }, (t) => {
  const p = project(t, [merged(1)]);
  assert.deepEqual(p.next(), []);
});
