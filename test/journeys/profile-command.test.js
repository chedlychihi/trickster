// #641 part b1 (docs/specs/check-profiles.md, "State" and "Output"): `trickster profile` prints the effective profile and
// its knobs, sets it for the clone or one story, clears it, and writes the profile-set fact. The owner's proof is Claude
// Code's Allow prompt, so no choice here proves anything; the call rules of the proof are profile-proof.test.js.
// Interfaces fixed by these tests: first line `profile: <name> (source: <default|clone|story|forced>)`, then
// `local: <v>`, `ci runs: <list>`, `ci required: <list>`, `review: <v>`; the file is <trustDir>/profile.json
// { clone, stories: { <id>: { profile, at, by } } }; the fact is `profile-set` with data { by, from, to } and story the id.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { bareRemote } = require("../helpers/project");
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

test("profile <name>: the file is atomic JSON in the trust folder, shared with the clone's other worktrees", T, (t) => {
  const p = profileProject(t);
  p.run(["strict"]);
  assert.deepEqual(Object.keys(p.saved()).sort(), ["clone", "stories"]);
  assert.deepEqual(p.saved().stories, {});
  assert.equal(fs.readdirSync(p.trust).some((name) => /^profile\.json\..+/.test(name)), false, "no temp file left");
  assert.deepEqual(p.leftovers().state, [], "nothing named profile in the state folder");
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

test("profile quick: accepted on route local, whose merge proof is a full local run (#870 value 7)", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["quick"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /proof: local \(route local\)/);
  assert.equal(p.saved().clone, "quick");
});

test("profile quick: accepted when the project's CI is GitHub's", T, (t) => {
  const p = profileProject(t, { prGate: { ci: "github", requiredChecks: NAMES } });
  const done = p.run(["quick"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "quick");
});

test("profile <looser name>: prints what got looser and the command that restores it, and logs the fact", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  const done = p.run(["standard"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /looser/i);
  assert.match(done.stdout, /full/);
  assert.match(done.stdout, /affected/);
  assert.match(done.stdout, /trickster profile (?:strict|--clear)/);
  const [fact] = p.setFacts();
  assert.deepEqual([fact.data.from, fact.data.to], ["strict", "standard"]);
});

test("profile --story <id>: a story with no override prints the clone's choice, source clone", T, (t) => {
  const p = profileProject(t);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  p.run(["strict"]);
  assert.match(p.run(["--story", id]).stdout, /^profile: strict \(source: clone\)/m);
});

test("profile: the base is never named by the job branch: a branch config naming itself base with a quick default changes nothing", T, (t) => {
  const p = profileProject(t);
  const file = path.join(p.wt, "trickster.config.json");
  const own = { ...JSON.parse(fs.readFileSync(file, "utf8")), branches: { base: "feature/x", live: "main" },
    prGate: { ci: "github", requiredChecks: NAMES, profiles: { default: "quick" } } };
  fs.writeFileSync(file, JSON.stringify(own, null, 2));
  p.git("-C", p.wt, "commit", "-q", "-am", "loosen my own gates");
  const done = p.run([]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^profile: standard \(source: default\)/m);
  assert.match(done.stdout, /^local: affected$/m);
});

// --- security round 2 (S3): origin/HEAD is trusted only when an `origin` remote exists and it names the main checkout's
// base or live branch; a ref an agent re-pointed at its own branch changes nothing -------------------------------------
/** The main checkout's config defaults to strict; the job branch commits its own config with a quick default */
function hijacked(t) {
  const p = profileProject(t, STRICT_DEFAULT);
  const file = path.join(p.wt, "trickster.config.json");
  const own = { ...JSON.parse(fs.readFileSync(file, "utf8")), prGate: { ci: "github", requiredChecks: NAMES, profiles: { default: "quick" } } };
  fs.writeFileSync(file, JSON.stringify(own, null, 2));
  p.git("-C", p.wt, "commit", "-q", "-am", "loosen my own gates");
  return p;
}
const strictFromMain = (p) => {
  const done = p.run([]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^profile: strict \(source: default\)/m);
  assert.match(done.stdout, /^local: full$/m);
};

test("profile: with no origin remote, an origin/HEAD naming the job branch changes nothing: the main checkout's config decides", T, (t) => {
  const p = hijacked(t);
  p.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/heads/feature/x");
  strictFromMain(p);
  const quick = p.run(["quick"]); // #870 value 7: route local accepts quick; the proof line shows whose config judged it
  assert.equal(quick.status, 0, quick.stderr);
  assert.match(quick.stdout, /proof: local \(route local\)/, "judged by the main checkout's config (prGate.ci local), not the branch's github one");
});

test("profile: with an origin remote, an origin/HEAD naming the pushed job branch changes nothing", T, (t) => {
  const p = hijacked(t);
  bareRemote(p);
  p.git("push", "-q", "origin", "feature/x");
  p.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/feature/x");
  strictFromMain(p);
});

test("profile: an origin/HEAD naming the config's base branch is still accepted", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  bareRemote(p);
  p.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  strictFromMain(p);
});
