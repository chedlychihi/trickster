// #1025, roles and verdicts: real CLI, store, judge and gates; only Codex is a fake Node script. No reviewer agent starts.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { gitIn, minimalConfig } = require("../helpers/project");
const { ROLES, answer, say, fixture } = require("../helpers/codex-reviews");

for (const role of ROLES) test(`${role} records at a Codex-built head, read-only, with pinned reviewer text and the saved card`, { timeout: 120000 }, (t) => {
  const p = fixture(t), done = p.run("--role", role);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => [x.by, x.data.role, x.data.verdict, x.data.sha]), [["codex", `${role}-reviewer`, "APPROVED", p.head()]]);
  assert.equal(p.facts("agent-started").length, 0);
  const [call] = p.calls(); assert.equal(p.calls().length, 1);
  assert.equal(call.head, p.head()); assert.equal(call.base, p.git("rev-parse", "main").trim());
  assert.match(call.cwd, /review-1-/); assert.notEqual(path.resolve(call.cwd).toLowerCase(), path.resolve(p.wt).toLowerCase()); // the folder is deleted after the run
  assert.ok(call.args.includes("read-only")); assert.ok(call.args.includes("project_doc_max_bytes=0"));
  assert.ok(call.args.includes("sandbox_workspace_write.network_access=false"));
  assert.match(call.input, new RegExp(`PINNED ${role} REVIEW`)); assert.match(call.input, /SAVED CARD FROM STATE/);
  assert.equal(p.facts("approved").length, 0, "approval waits for a check");
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after APPROVED");
});

test("no role runs the route's roles sequentially; retries skip recorded roles and recover after a failed run", { timeout: 120000 }, (t) => {
  const p = fixture(t, { risky: true });
  p.fake(answer(), "if (input.includes('PINNED security REVIEW')) { process.exitCode = 7; return; }");
  assert.notEqual(p.run().status, 0); assert.deepEqual(p.facts().map(x => x.data.role), ["card-reviewer"]);
  p.fake(); const done = p.run(); assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => x.data.role), ROLES.map(x => `${x}-reviewer`));
  assert.equal(p.calls().filter(x => x.input.includes("PINNED card REVIEW")).length, 1);
  const small = fixture(t); assert.equal(small.run().status, 0); assert.equal(small.facts().length, 1);
});

test("CHANGES findings, classes, lows and repeat-class design fixes use the shared judge and round cap", { timeout: 120000 }, (t) => {
  const p = fixture(t), finding = "src/value.js:1 stale state", low = "src/value.js: simplify naming";
  p.fake(answer("CHANGES", { findings: [finding], lows: [low], classes: ["stale state"] }));
  assert.equal(p.run("--role", "card").status, 0);
  assert.deepEqual(p.facts()[0].data.classes, ["stale state"]);
  assert.ok(p.store.read().items.some(x => x.log.some(e => e.text === low)));
  gitIn(p.wt, "commit", "--allow-empty", "-qm", "fix");
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 1);
  p.fake(answer("CHANGES", { findings: [finding], classes: ["stale state"], "design-fix": "src/value.js" }));
  const done = p.run("--role", "card"); assert.equal(done.status, 0, say(done));
  gitIn(p.wt, "commit", "--allow-empty", "-qm", "second fix");
  assert.equal(p.run("--role", "card").status, 0);
  assert.ok(p.store.read().items.find(x => x.id === 1).steps.some(x => /Round cap:/.test(x.text) && x.text.includes(finding)));
});

test("profile roles default empty, validate strictly, use the local profile, and refuse with the setting name", { timeout: 120000 }, (t) => {
  const { withDefaults, validateConfig } = require("../../scripts/lib/config");
  assert.deepEqual(withDefaults({}).work.profiles.normal.codexReviews, []);
  assert.ok(validateConfig({ version: 1, work: { profiles: { normal: { codexReviews: ["performance"] } } } }).some(x => /codexReviews/.test(x)));
  const p = fixture(t, { roles: [] }), done = p.run("--role", "card");
  assert.notEqual(done.status, 0); assert.match(say(done), /work\.profiles\.normal\.codexReviews/);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
  p.setting(["card"]); assert.equal(p.run("--role", "card").status, 0);
});

test("isolation is no Codex role: --role isolation is refused and an old list entry adds no run", { timeout: 120000 }, (t) => {
  const p = fixture(t, { risky: true, roles: ["card", "security", "isolation"] });
  const refused = p.run("--role", "isolation");
  assert.notEqual(refused.status, 0, say(refused)); assert.match(say(refused), /role must be card or security/);
  assert.equal(p.calls().length, 0);
  const done = p.run(); assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => x.data.role), ["card-reviewer", "security-reviewer"]);
});

test("a config that still lists isolation loads with it dropped, from the file and from the clone's setting", () => {
  const { parseConfig, withDefaults } = require("../../scripts/lib/config");
  const Settings = require("../../scripts/lib/settings");
  const read = (codexReviews) => parseConfig(minimalConfig({ work: { profiles: { normal: { codexReviews } } } })).work.profiles.normal.codexReviews;
  assert.deepEqual(read(["card", "isolation"]), ["card"]);
  const team = withDefaults(JSON.parse(minimalConfig({ work: { profiles: { normal: { codexReviews: ["card", "security"] } } } })));
  const own = (value) => Settings.apply(team, { "work.profiles.normal.codexReviews": { value } }).work.profiles.normal.codexReviews;
  assert.deepEqual(own(["card", "isolation"]), ["card"]);
  assert.deepEqual(own(["isolation"]), [], "an emptied list stays empty, never the team's wider list");
});

