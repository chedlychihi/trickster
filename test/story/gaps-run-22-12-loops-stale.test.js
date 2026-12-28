// Workflow gaps run 22-12, loops that close by themselves, the specs and the reopened story
// (workflow-gaps-run-22-12 spec, folded, values 19, 20 and 22, story #1172). The agents: test/story/gaps-run-22-12-loops.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { inbox, story, line } = require("../helpers/inbox-work");
const { scene, land, ready } = require("../helpers/stale-specs");
const { cardFile } = require("../helpers/spec-ready");

const T = { timeout: 120000 };
const STALE = /the spec is stale/;
const touches = (...lines) => ({ parts: { Touches: lines.join("\n") } });
const named = (files) => touches(`**Files and callers**: ${files}.`);
const merges = (text) => [...text.matchAll(/#(\d+)\)? \(/g)].map((one) => one[1]).sort();
const sameTrack = (p) => fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks: [{ id: "cart", name: "Cart", direction: "one cart", stories: [1, 7] }], needs: [] }));

/** Files that exist on the base before the merges under test (a plain commit, so no merge of its own) */
function onBase(p, ...files) {
  const tree = path.join(p.dir, "dev tree é");
  if (!fs.existsSync(tree)) p.git("worktree", "add", "-q", tree, "dev");
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    fs.writeFileSync(path.join(tree, file), "was here é\n");
    p.git("-C", tree, "add", "--", file);
  }
  p.git("-C", tree, "commit", "-q", "-m", "files on the base");
}

test("value 20: a file in a Touches table holds the start; the files of its test rows do not", T, (t) => {
  const p = scene(t, touches("| What | Files |", "|---|---|", "| A | `src/cart.js` |", "| Old tests | `test/a.test.js` |", "| New tests | `test/b.test.js` |"));
  land(p, { id: 8, pr: 50, files: { "test/a.test.js": "old test", "test/b.test.js": "new test" } });
  assert.doesNotMatch(ready(p).text, STALE);
  land(p, { id: 9, pr: 51, files: { "src/cart.js": "named" } });
  const done = ready(p);
  assert.match(done.text, STALE);
  assert.deepEqual(merges(done.text), ["9"]);
});

test("value 20: a same-track merge does not count by itself for a spec that names a path", T, (t) => {
  const p = scene(t, { stories: [story(7, { kind: "fix" })], ...named("`agents/*.md`") });
  onBase(p, "agents/b.md");
  sameTrack(p);
  land(p, { id: 7, pr: 50, files: { "web/agents/a.css": "style" } });
  assert.doesNotMatch(ready(p).text, STALE);
});

test("value 20: a path that exists on the base matches from the repository root only", T, (t) => {
  const p = scene(t, named("`agents/b.md`"));
  onBase(p, "agents/b.md");
  land(p, { id: 7, pr: 50, files: { "x/agents/b.md": "another agents folder" } });
  assert.doesNotMatch(ready(p).text, STALE);
});

test("value 20 (guard): another file of a named file's folder and a missing path matched by its end still count", T, (t) => {
  const p = scene(t, named("`src/cart.js`, `lib/new.js`"));
  onBase(p, "src/cart.js");
  land(p, { id: 7, pr: 50, files: { "src/cart-two.js": "same folder" } });
  land(p, { id: 8, pr: 51, files: { "pkg/lib/new.js": "by its end" } });
  assert.deepEqual(merges(ready(p).text), ["7", "8"]);
});

test("value 20 (guard): a same-track merge counts for a spec that names no path", T, (t) => {
  const p = scene(t, { stories: [story(7, { kind: "fix" })], ...touches("The cart, as a whole.") });
  sameTrack(p);
  land(p, { id: 7, pr: 50, files: { "lib/elsewhere/z.js": "z" } });
  assert.deepEqual(merges(ready(p).text), ["7"]);
});

// the story command renames a linked PR's mention to "<title> (PR 7)"
const NOTE = /#1\)? was reopened after (PR #7|.+\(PR 7\)) merged and is still on its branch feature\/old: trickster story set 1 --branch <new branch>/;
const OLD = { link: { pr: 7, branch: "feature/old" } };

/** `card save` on story 1 (a chore, `fields`); → its stdout and stderr together */
function saved(t, fields, options = {}) {
  const p = inbox(t, [story(1, { kind: "chore", ...fields })], options);
  const done = p.cli(["card", "save", "1", cardFile(p)]);
  assert.equal(done.status, 0, done.stderr);
  return `${done.stdout}${done.stderr}`;
}

test("value 22: card save notes a reopened story still on its merged PR's branch, as the view names it", T, (t) => {
  const text = saved(t, { ...OLD, reopenedPr: 7, reopened: 1 }, { view: { prs: { 7: { state: "MERGED", branch: "feature/old" } } } });
  assert.match(text, NOTE);
});

test("value 22: the merged fact names that branch when the view does not", T, (t) => {
  const text = saved(t, { ...OLD, reopenedPr: 7, reopened: 1 }, { facts: [line(1, "merged", { pr: 7, branch: "feature/old" })] });
  assert.match(text, NOTE);
});

test("value 22 (guard): no note on a new branch, or for a story never reopened", T, (t) => {
  const view = { prs: { 7: { state: "MERGED", branch: "feature/old" } } };
  assert.doesNotMatch(saved(t, { link: { pr: 7, branch: "feature/new" }, reopenedPr: 7, reopened: 1 }, { view }), /was reopened/);
  assert.doesNotMatch(saved(t, OLD, { view }), /was reopened/);
});
