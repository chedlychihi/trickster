// #641 part b1 (docs/specs/check-profiles.md, "State" and "Output"): `trickster profile` prints the effective profile and
// its knobs, sets it for the clone or one story, clears it, and writes the profile-set fact. Stricter choices need no
// proof, so these tests choose stricter or use a strict default; the proofs of looser ones are profile-proof.test.js.
// Interfaces fixed by these tests: first line `profile: <name> (source: <default|clone|story|forced>)`, then
// `local: <v>`, `ci runs: <list>`, `ci required: <list>`, `review: <v>`; the file is <state>/profile.json
// { clone, stories: { <id>: { profile, at, by } } }; the fact is `profile-set` with data { by, from, to } and story the id.
const test = require("node:test");
const assert = require("node:assert/strict");
const { profileProject, NAMES } = require("../helpers/profile");

const T = { timeout: 180000 };
const STRICT_DEFAULT = { prGate: { profiles: { default: "strict" } } };

test("profile: prints the effective profile, its source and its knobs", T, (t) => {
  const p = profileProject(t);
  const done = p.run([]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^profile: standard \(source: default\)/m);
  assert.match(done.stdout, /^local: affected$/m);
  assert.match(done.stdout, /^ci runs: linux, windows$/m);
  assert.match(done.stdout, /^ci required: linux$/m);
  assert.match(done.stdout, /^review: one$/m);
});

test("profile <stricter name>: needs no proof, is kept for the clone and names the clone as the source", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["strict"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "strict");
  assert.match(p.run([]).stdout, /^profile: strict \(source: clone\)/m);
});

test("profile <name>: the file is atomic JSON in the state folder, shared with the clone's other worktrees", T, (t) => {
  const p = profileProject(t);
  p.run(["strict"]);
  assert.deepEqual(Object.keys(p.saved()).sort(), ["clone", "stories"]);
  assert.deepEqual(p.saved().stories, {});
  assert.equal(require("node:fs").readdirSync(p.state).some((name) => /^profile\.json\..+/.test(name)), false, "no temp file left");
});

test("profile <name> --story <id>: is kept for that story, with who and when, and beats the clone's choice", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.ok("add", "Fix login");
  const id = p.id("Fix login");
  const done = p.run(["strict", "--story", String(id)]);
  assert.equal(done.status, 0, done.stderr);
  const kept = p.saved().stories[id];
  assert.equal(kept.profile, "strict");
  assert.ok(kept.by && Number.isFinite(Date.parse(kept.at)), JSON.stringify(kept));
  assert.match(p.run(["--story", String(id)]).stdout, /^profile: strict \(source: story\)/m);
});

test("profile --story <id>: refuses an id no story has and writes nothing", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["strict", "--story", "99"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /99/);
  assert.equal(p.saved(), null);
});

test("profile <name>: refuses an unknown name, saying which exist, and writes nothing", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["turbo"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /turbo/);
  assert.match(done.stderr, /quick, standard, strict/);
  assert.equal(p.saved(), null);
});

test("profile --clear: removes the clone's choice, and --clear --story removes only that story's", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  p.run(["strict"]);
  p.run(["strict", "--story", id]);
  assert.equal(p.run(["--clear", "--story", id]).status, 0);
  assert.equal(p.saved().clone, "strict");
  assert.equal(p.saved().stories[id], undefined);
  assert.equal(p.run(["--clear"]).status, 0);
  assert.equal(p.saved()?.clone ?? null, null);
});

test("profile <name>: writes a profile-set fact with who, the profile before and after", T, (t) => {
  const p = profileProject(t);
  p.run(["strict"]);
  const [fact, ...rest] = p.setFacts();
  assert.equal(rest.length, 0);
  assert.equal(fact.data.from, "standard");
  assert.equal(fact.data.to, "strict");
  assert.ok(fact.data.by);
});

test("profile <name> --story <id>: its profile-set fact belongs to the story", T, (t) => {
  const p = profileProject(t);
  p.ok("add", "Fix login");
  const id = p.id("Fix login");
  p.run(["strict", "--story", String(id)]);
  assert.equal(String(p.setFacts()[0]?.story), String(id));
});

test("profile <name>: when the choice does not change the effective profile, no fact is written", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  assert.equal(p.run(["strict"]).status, 0);
  assert.equal(p.setFacts().length, 0);
});

test("profile quick: refused on a project whose prGate.ci is local (value 5), naming why, even with the owner's proof", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["quick", "--token", p.startToken()]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /prGate\.ci/);
  assert.match(done.stderr, /local/);
  assert.equal(p.saved(), null);
});

test("profile quick: accepted with the owner's proof when the project's CI is GitHub's", T, (t) => {
  const p = profileProject(t, { prGate: { ci: "github", requiredChecks: NAMES } });
  const done = p.run(["quick", "--token", p.startToken()]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "quick");
});
