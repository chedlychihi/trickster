// #641 part b1 (docs/specs/check-profiles.md, "Owner proof", owner 05-12): the proof of a looser profile is Claude Code's
// own Allow prompt (settings rules, test/setup-install-deny.test.js), so the command takes no token, reads no decision
// file and the prompt hook parses no chat. The name or --clear is the first argument; a subagent's call is refused
// unless it prints or chooses strict; the state file sits in the trust folder under the shell guard that protects approvals.json.
// Choices of these tests (the spec leaves them): an agent is TRICKSTER_AGENT or ANY call-log line with an agent, of any age
// (a 30 s window let a waiting subagent pass as the owner); a usage error names "usage" or "first".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { profileProject, NAMES } = require("../helpers/profile");
const { refusesAll, allowsAll } = require("../helpers/git-flags");

const T = { timeout: 180000 };
const STRICT_DEFAULT = { prGate: { profiles: { default: "strict" } } };
const GITHUB = { prGate: { ci: "github", requiredChecks: NAMES, profiles: { default: "strict" } } };

test("no --token: it is an unknown argument, even with a stricter choice, and nothing is saved", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["strict", "--token", "x"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /--token/);
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("the name must be the first argument: `--story <id> <name>` is a usage error and saves nothing", T, (t) => {
  const p = profileProject(t);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  for (const args of [["--story", id, "strict"], ["--story", id, "--clear"]]) {
    const done = p.run(args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /usage|first/i, args.join(" "));
  }
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("a looser choice, the name first, is saved with no decision file: the Allow prompt is the proof", T, (t) => {
  const p = profileProject(t, GITHUB);
  for (const name of ["standard", "quick"]) {
    const done = p.run([name]);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(p.saved().clone, name);
  }
  assert.equal(p.run(["--clear"]).status, 0);
  assert.equal(p.saved()?.clone ?? null, null);
  assert.deepEqual(p.leftovers().state, [], "nothing named profile in the state folder");
  assert.ok(p.leftovers().trust.includes("profile.json") && !p.leftovers().trust.some((name) => /decision/.test(name)));
});

test("a looser choice for a story, the name first, is saved the same way", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.ok("add", "Fix login");
  const id = p.id("Fix login");
  const done = p.run(["standard", "--story", String(id)]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().stories[id].profile, "standard");
});

test("a subagent's choice but strict, or --clear, is refused and saves nothing; print and strict stay open to it", T, (t) => {
  const p = profileProject(t);
  for (const args of [["standard"], ["--clear"]]) {
    const done = p.run(args, { TRICKSTER_AGENT: "builder" });
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /agent/i);
  }
  assert.equal(p.saved(), null);
  assert.equal(p.run([], { TRICKSTER_AGENT: "builder" }).status, 0, "print");
  assert.equal(p.run(["strict"], { TRICKSTER_AGENT: "builder" }).status, 0, "strict");
  assert.equal(p.saved()?.clone, "strict");
});

test("an agent whose last logged call is older than 30 s is still an agent: a choice but strict is refused", T, (t) => {
  const p = profileProject(t);
  p.agentCalled(300);
  const done = p.run(["standard"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /agent/i);
  assert.equal(p.saved(), null);
  assert.equal(p.run(["strict"]).status, 0, "strict stays open to an agent");
});

test("state: profile.json is in the trust folder, not the state folder; a file in the state folder is ignored", T, (t) => {
  const p = profileProject(t);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "profile.json"), JSON.stringify({ clone: "strict" }));
  fs.writeFileSync(path.join(p.state, "profile-decisions.jsonl"), "not json\n");
  assert.match(p.run([]).stdout, /^profile: standard \(source: default\)/m, "the old place is not read");
  assert.equal(p.run(["strict"]).status, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.trust, "profile.json"), "utf8")).clone, "strict");
  assert.match(p.run([], {}, p.main).stdout, /^profile: strict \(source: clone\)/m, "shared by the clone's other checkouts");
});

test("the prompt hook writes no file for a prompt naming a profile, run directly or through the CLI", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  for (const text of ["quick", "standard", "profile standard for #1"]) {
    assert.equal(p.prompt(text).status, 0);
    assert.equal(p.cliHook(text).status, 0);
  }
  assert.deepEqual(p.leftovers(), { state: [], trust: [] });
  assert.equal(p.saved(), null);
});

// --- the shell guard: profile.json is under the guard that protects approvals.json (hook git-flags) ----------------
const WRITES = [
  "echo {} > .trickster/profile.json", "echo {} >> trickster/profile.json", "cp other.json .git/trickster/profile.json",
  "mv other.json .git/trickster/profile.json", "rm .git/trickster/profile.json", "echo {} | tee .git/trickster/profile.json",
];
const WRITES_PS = ["Set-Content .git/trickster/profile.json '{}'", "'{}' | Out-File .git/trickster/profile.json",
  "Copy-Item other.json .git/trickster/profile.json", "Remove-Item .git/trickster/profile.json"];
const NESTED = ["sh -c 'echo x > .git/trickster/profile.json'", "node -e \"require('fs').writeFileSync('.git/trickster/profile.json','')\"",
  "eval 'echo x > .git/trickster/profile.json'"];

test("the shell guard refuses a write to profile.json as it does for approvals.json, for every caller", { timeout: 180000 }, () => {
  for (const agent of [false, true]) {
    refusesAll(WRITES, "Bash", /profile\.json/i, agent);
    refusesAll(WRITES_PS, "PowerShell", /profile\.json/i, agent);
    refusesAll(NESTED, "Bash", /profile\.json/i, agent);
  }
});

test("the shell guard lets through reading profile.json and a harmless command that mentions it with the word write", { timeout: 120000 }, () => {
  const harmless = ["cat .git/trickster/profile.json", "echo \"never write profile.json by hand\"", "git commit -m \"write profile.json notes\""];
  allowsAll(harmless, "Bash");
  allowsAll(harmless, "Bash", true);
  allowsAll(["Get-Content .git/trickster/profile.json"], "PowerShell");
});

// --- the text layer of a subagent's `trickster profile` call (hook fact-guard) is unchanged ---------------------------
const refusal = (command) => require("../../scripts/hooks/fact-guard").refusal(command);

test("fact-guard: a subagent's `trickster profile` naming a profile but strict, or --clear, is refused; print and strict pass", () => {
  for (const command of ["trickster profile quick", "trickster profile standard --story 4", "trickster profile --clear", "trickster profile --clear --story 4"]) {
    assert.match(refusal(command) || "", /profile/i, command);
  }
  assert.equal(refusal("trickster profile"), null);
  assert.equal(refusal("trickster profile --story 4"), null);
  assert.equal(refusal("trickster profile strict"), null);
});
