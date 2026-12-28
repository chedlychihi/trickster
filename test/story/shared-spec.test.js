// #1273 value 1 (docs/specs/first-try.md, journey shared-spec, Test plan 1 and 2): a spec whose first heading lists several
// stories side by side is each one's spec, with one critique and one yes. Real CLI and hook in a temp project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { readySpec, specText, critic, cardFile } = require("../helpers/spec-ready");

delete process.env.TRICKSTER_AGENT;
const BRANCH = "feature/1-ready";
const PARTS = "| Part | One concern | Build items |\n|---|---|---|\n| A | The first | 1 |\n| B | The second | 1 |";
const text = (heading, rest = {}) => specText(1, { parts: { Parts: PARTS }, ...rest }).replace("(story #1)", heading);

/** three fix stories; #1 holds the branch the one spec is on */
function three(t) {
  const p = storyProject(t, { branches: { base: "main" } });
  for (const title of ["Cart one", "Cart two", "Cart three"]) p.ok("add", title, "--kind", "fix");
  for (const id of ["1", "2", "3"]) p.ok("set", id, "--done-when", "The cart works");
  p.ok("set", "1", "--branch", BRANCH);
  p.save = (id) => p.run("card", "save", String(id), cardFile(p, `card-${id}`, { files: [`src/file${id}.js`] }));
  return p;
}
const parts = (p, id) => (p.item(id).steps || []).filter((step) => /^Part /.test(step.text));

const shared = (p, options = {}) => readySpec(p, 1, {
  text: text("(#1, #2 and #3)", { at: p.git("rev-parse", "main").trim().slice(0, 9), ...options }),
});

test("one yes on a spec listing three stories saves each one's card, read from the first story's branch", { timeout: 240000 }, (t) => {
  const p = three(t);
  shared(p);
  for (const id of [2, 3, 1]) { const done = p.save(id); assert.equal(done.status, 0, `#${id}: ${done.stderr}`); }
});

test("the yes on a shared spec adds no Part steps while another listed story is open", { timeout: 240000 }, (t) => {
  const p = three(t);
  const spec = (rest) => readySpec(p, 1, { text: text("(#1, #2 and #3)", rest), ...rest });
  const draft = spec({ critique: false });
  assert.equal(critic(p, draft, { findings: 1 }).status, 0);
  spec({ at: draft.sha.slice(0, 9), owner: null });
  p.git("worktree", "add", "-q", path.join(p.dir, "shared é"), BRANCH);
  const agreed = p.run("spec-ready", "1", "--agreed");
  assert.equal(agreed.status, 0, `${agreed.stdout}${agreed.stderr}`);
  assert.deepEqual([1, 2, 3].flatMap((id) => parts(p, id)), []);
});

test("a story only mentioned in the heading is told file and heading; changed values hold every listed story", { timeout: 240000 }, (t) => {
  const p = three(t);
  readySpec(p, 1, { text: text("(#1, a part of #2)") });
  const mentioned = p.save(2);
  assert.equal(mentioned.status, 1, mentioned.stdout);
  assert.match(mentioned.stderr, /docs\/specs\/ready-1\.md only mentions [^\n]*#2\)?: list it in the heading, "\(#1, #2\)"/);
  const agreed = readySpec(p, 1, { text: text("(#1 & #2)", { at: p.git("rev-parse", "main").trim().slice(0, 9) }) });
  const spec = path.join(p.dir, "changed é");
  p.git("worktree", "add", "-q", spec, BRANCH);
  const file = path.join(spec, "docs", "specs", path.basename(agreed.file));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("2. A second value.", "2. Another value."));
  p.git("-C", spec, "commit", "-qam", "values changed");
  const held = p.save(2);
  assert.equal(held.status, 1, held.stdout);
  assert.match(held.stderr, /"## Spec values" changed since the owner agreed/);
});

test("the first copy found supplies its own yes: own branch, another listed story, then base", { timeout: 120000 }, (t) => {
  const p = three(t);
  const agreed = shared(p);
  p.git("merge", "-q", "--ff-only", BRANCH);
  shared(p, { owner: null }); // the peer's copy is newer and unagreed; main still has the yes
  let run = p.save(2);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /no "Owner: agreed" line/);
  readySpec(p, 2, { file: path.basename(agreed.file), text: text("(#1, #2 and #3)", { critique: false }) });
  run = p.save(2);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /no critique/);
  p.git("branch", "-D", "feature/2-ready", BRANCH);
  run = p.save(2);
  assert.equal(run.status, 0, run.stderr);
});

test("shared specs keep the critique, findings and owner gates for every listed story", { timeout: 120000 }, (t) => {
  const p = three(t);
  for (const [options, reason] of [
    [{ critique: false }, /no critique/],
    [{ count: 2, findings: ["one answered finding"] }, /1 of 2 findings have no line/],
    [{ owner: null }, /no "Owner: agreed" line/],
    [{ hash: "deadbeef" }, /changed since the owner agreed/],
  ]) {
    shared(p, options);
    for (const id of [1, 2, 3]) {
      const run = p.save(id);
      assert.equal(run.status, 1, `#${id}: ${run.stdout}`);
      assert.match(run.stderr, reason);
    }
  }
});

test("two unready shared specs both appear in a card refusal", { timeout: 120000 }, (t) => {
  const p = three(t);
  shared(p, { owner: null });
  readySpec(p, 1, { file: "second.md", text: text("(#1, #2 and #3)", { critique: false }) });
  const run = p.save(2);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /ready-1\.md[^\n]*no "Owner: agreed" line/);
  assert.match(run.stderr, /second\.md[^\n]*no critique/);
});

test("the yes for a listed story whose own branch lacks the spec is refused, naming the branch that holds it", { timeout: 120000 }, (t) => {
  const p = three(t);
  shared(p, { owner: null });
  p.git("branch", "feature/2-own", "main");
  p.ok("set", "2", "--branch", "feature/2-own");
  p.git("worktree", "add", "-q", path.join(p.dir, "own é"), "feature/2-own");
  const run = p.run("spec-ready", "2", "--agreed");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /docs\/specs\/ready-1\.md is not on feature\/2-own; feature\/1-ready holds it/);
  assert.doesNotMatch(run.stderr, /ENOENT/);
});

test("a side spec that lists the story does not hold its card", { timeout: 120000 }, (t) => {
  const p = three(t);
  shared(p);
  readySpec(p, 1, { file: "side.md", text: "# Feature spec: the data (#1, #2 and #3)\n\nBelongs to docs/specs/ready-1.md.\n" });
  const run = p.save(2);
  assert.equal(run.status, 0, run.stderr);
});
