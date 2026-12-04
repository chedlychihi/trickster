// #641 part b1 (docs/specs/check-profiles.md, "Owner proof"): a stricter choice needs none; a looser one needs the dashboard's
// start token (`--token`, read from <state>/dashboard.json) or an owner decision entry at most 10 minutes old that
// the prompt hook (guided-collab) wrote from the owner's own chat message naming the profile; a subagent's choice and a
// shell write to the profile files are refused. The projects default to strict so "standard" is the looser choice
// (quick is refused under prGate.ci local, profile-command.test.js).
// Choices of these tests (the spec leaves them): the decision file <state>/profile-decisions.jsonl; the hook refuses a
// subagent's `trickster profile` naming any profile but strict, or --clear (the hook cannot read the config).
const test = require("node:test");
const assert = require("node:assert/strict");
const { profileProject } = require("../helpers/profile");

const T = { timeout: 180000 };
const STRICT_DEFAULT = { prGate: { profiles: { default: "strict" } } };

test("looser choice without proof: refused, saying the two ways to prove it, and nothing written", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  const done = p.run(["standard"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /dashboard/i);
  assert.match(done.stderr, /chat/i);
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("looser choice with the dashboard's start token: accepted", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  const done = p.run(["standard", "--token", p.startToken()]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "standard");
});

test("looser choice with a wrong start token: refused", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.startToken();
  const done = p.run(["standard", "--token", "guess"]);
  assert.notEqual(done.status, 0);
  assert.equal(p.saved(), null);
});

test("looser choice with a start token and no running dashboard file: refused", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  assert.notEqual(p.run(["standard", "--token", "start-for-tests"]).status, 0);
  assert.equal(p.saved(), null);
});

test("looser choice with an owner decision naming the profile, 1 minute old: accepted", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.decided("standard");
  const done = p.run(["standard"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "standard");
});

test("looser choice with an owner decision 11 minutes old: refused", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.decided("standard", { ageMinutes: 11 });
  assert.notEqual(p.run(["standard"]).status, 0);
  assert.equal(p.saved(), null);
});

test("looser choice with an owner decision naming another profile: refused", T, (t) => {
  const p = profileProject(t, { prGate: { profiles: { default: "strict" }, ci: "github", requiredChecks: require("../helpers/profile").NAMES } });
  p.decided("quick");
  assert.notEqual(p.run(["standard"]).status, 0);
  assert.equal(p.saved(), null);
});

test("a decision for one story proves a choice for that story only", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.ok("add", "Fix login");
  p.ok("add", "Fix logout");
  const [login, logout] = [p.id("Fix login"), p.id("Fix logout")];
  p.decided("standard", { story: login });
  assert.notEqual(p.run(["standard", "--story", String(logout)]).status, 0);
  assert.notEqual(p.run(["standard"]).status, 0, "not the clone either");
  const done = p.run(["standard", "--story", String(login)]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().stories[login].profile, "standard");
});

test("a subagent's looser choice is refused even with a valid token and a fresh decision", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.decided("standard");
  const done = p.run(["standard", "--token", p.startToken()], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /owner|subagent|agent/i);
  assert.equal(p.saved(), null);
});

test("a subagent's stricter choice is kept: stricter needs no proof, agents too", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["strict"], { TRICKSTER_AGENT: "builder" });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().clone, "strict");
});

test("prompt hook: the owner's message naming a profile writes one owner decision entry", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  const done = p.prompt("standard");
  assert.equal(done.status, 0, done.stderr);
  const [entry, ...rest] = p.entries();
  assert.equal(rest.length, 0);
  assert.equal(entry.type, "decision");
  assert.equal(entry.source, "owner");
  assert.equal(entry.profile, "standard");
  assert.ok(Math.abs(Date.now() - Date.parse(entry.at)) < 120000, entry.at);
});

test("prompt hook: 'profile standard for #<id>' names the story in the entry", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.prompt("profile standard for #123");
  assert.deepEqual(p.entries().map((one) => [one.profile, String(one.story)]), [["standard", "123"]]);
});

test("prompt hook: a message that only mentions a profile in a question writes none, then a plain choice does", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.prompt("is the standard profile enough for this change?");
  p.prompt("how quick is the strict run?");
  assert.equal(p.entries().length, 0);
  p.prompt("profile standard");
  assert.equal(p.entries().length, 1);
});

test("owner journey: say 'standard' in chat, then `trickster profile standard` is accepted", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  assert.notEqual(p.run(["standard"]).status, 0, "refused before the message");
  p.prompt("standard");
  const done = p.run(["standard"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(p.run([]).stdout, /^profile: standard \(source: clone\)/m);
});

test("a looser choice prints what got looser and the command that restores it, and logs the fact", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.decided("standard");
  const done = p.run(["standard"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /looser/i);
  assert.match(done.stdout, /full/);
  assert.match(done.stdout, /affected/);
  assert.match(done.stdout, /trickster profile (?:strict|--clear)/);
  const [fact] = p.setFacts();
  assert.deepEqual([fact.data.from, fact.data.to], ["strict", "standard"]);
});

// --- the hook's text layer (scripts/hooks/fact-guard.js refusal, a subagent's call) ----------------------------------
const refusal = (command) => require("../../scripts/hooks/fact-guard").refusal(command);

test("fact-guard: a subagent's shell write to the profile file or the decision file is refused", () => {
  for (const command of [
    `echo '{"clone":"quick"}' > .trickster/profile.json`,
    "Set-Content .trickster\\profile.json '{}'",
    "cp /tmp/x .trickster/profile.json",
    `echo '{}' >> .trickster/profile-decisions.jsonl`,
    "node -e \"1\" | tee .trickster/profile.json",
  ]) assert.match(refusal(command) || "", /profile/i, command);
});

test("fact-guard: a subagent's `trickster profile` naming a profile but strict, or --clear, is refused; print and strict pass", () => {
  for (const command of ["trickster profile quick", "trickster profile standard --story 4", "trickster profile --clear", "trickster profile --clear --story 4"]) {
    assert.match(refusal(command) || "", /profile/i, command);
  }
  // and what stays open to it: reading the file, printing the profile, a stricter choice
  assert.equal(refusal("cat .trickster/profile.json"), null);
  assert.equal(refusal("trickster profile"), null);
  assert.equal(refusal("trickster profile --story 4"), null);
  assert.equal(refusal("trickster profile strict"), null);
});
