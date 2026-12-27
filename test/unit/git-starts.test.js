// Journey git-starts (docs/specs/fast-tests.md, Spec values 3 and 4, #914): trickster asks git less often and gives the
// same answers. Starts are counted in THIS process (test/helpers/git-count.js wraps child_process), so the number is
// what the asking code started, never a trace that misses children. One sample repository for the file (with a bare
// origin and 30 branches); each test sets the keys it needs through its own git calls, outside the counted window.
// Red for the missing feature: the start counts. Guards of today's behaviour: every answer, the race, the old git.
const { counted, refuse, verb } = require("../helpers/git-count"); // first: before any module that destructures execFileSync
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, minimalConfig, gitIn, tryGit } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster git starts é ü "));
const main = path.join(dir, "my repo");
const origin = path.join(dir, "origin.git");
require("node:test").after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });

// the sample: main with a few files (an accented folder and name), a bare origin, 30 branches 0 to 4 commits ahead of it
fs.mkdirSync(path.join(main, "dossier é"), { recursive: true });
gitIn(main, "init", "-q", "-b", "main");
for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"], ["maintenance.auto", "false"]]) gitIn(main, "config", key, value);
fs.writeFileSync(path.join(main, "trickster.config.json"), minimalConfig({ project: { name: "x" }, branches: { base: "main" } }));
for (const file of ["a.txt", "b.txt", path.join("dossier é", "naïve file.txt")]) fs.writeFileSync(path.join(main, file), `${file}\n`);
gitIn(main, "add", "-A");
gitIn(main, "commit", "-q", "-m", "start");
gitIn(dir, "init", "--bare", "-q", origin);
gitIn(main, "remote", "add", "origin", origin);
gitIn(main, "push", "-q", "origin", "main");
const head = gitIn(main, "rev-parse", "HEAD").trim();
const chain = [head];
for (let i = 1; i <= 4; i += 1) { gitIn(main, "commit", "-q", "--allow-empty", "-m", `ahead ${i}`); chain.push(gitIn(main, "rev-parse", "HEAD").trim()); }
gitIn(main, "reset", "-q", "--hard", head);
const NAMES = Array.from({ length: 30 }, (_, i) => `feature/n${String(i).padStart(2, "0")}`);
const updates = NAMES.map((name, i) => `create refs/heads/${name} ${chain[i % 5]}\n`).join("");
require("node:child_process").execFileSync("git", ["update-ref", "--stdin"], { cwd: main, input: updates, windowsHide: true });
const config = lib("lib", "config").loadConfig(main);

// ---- value 3, the work mode ----
const NOW = () => new Date().toISOString();
const IN = (hours) => new Date(Date.now() + hours * 3600e3).toISOString();
const clear = () => tryGit(main, "config", "--local", "--remove-section", "trickster");
const setKeys = (keys) => { clear(); for (const [key, value] of Object.entries(keys)) gitIn(main, "config", "--local", `trickster.${key}`, value); };

// state of the keys → today's answer of currentMode (every one of them read-only: no write of its own)
const READ_ONLY = [
  ["Normal: nothing set", {}, "Normal"],
  ["An old name in trickster.work reads as Normal", { work: "light" }, "Normal"],
  ["Normal by an old trickster.mode value", { mode: "normal" }, "Normal"],
  ["Night as a profile with Away off reads the default", { work: "night" }, "Normal"],
  ["Away with an end", { mode: "away", awayStarted: NOW(), awayUntil: IN(2) }, "Away"],
  ["Away without an end", { mode: "away", awayStarted: IN(-1) }, "Away"],
  ["Night: profile night with Away on", { work: "night", mode: "away", awayStarted: NOW(), awayUntil: IN(2) }, "Away"],
];
for (const [name, keys, answer] of READ_ONLY) {
  test(`one question about the mode is one git start: ${name}`, { timeout: 120000 }, () => {
    setKeys(keys);
    const { value, starts } = counted(() => lib("lib", "workflow-mode").currentMode(main, config));
    assert.equal(value, answer);
    assert.equal(starts.length, 1, starts.map((a) => a.join(" ")).join(" | "));
    assert.equal(verb(starts[0]), "config");
  });
}

test("the profile of a clone with only an old trickster.mode value is one git start", { timeout: 120000 }, () => {
  setKeys({ mode: "turbo" });
  const { value, starts } = counted(() => lib("lib", "workflow-mode").profileOf(main, config));
  assert.equal(value.name, "normal");
  assert.equal(starts.length, 1);
});

test("the end of an Away with no awayUntil (awayStarted + 24 h) is one git start", { timeout: 120000 }, () => {
  const started = Date.now() - 3600e3;
  setKeys({ mode: "away", awayStarted: new Date(started).toISOString() });
  const { value, starts } = counted(() => lib("lib", "workflow-mode").awayEndsAt(main));
  assert.equal(value.getTime(), started + 24 * 3600e3);
  assert.equal(starts.length, 1);
});

test("an Away that ran out: the question answers the default, records its end once, and later questions are one start each", { timeout: 120000 }, () => {
  const mode = lib("lib", "workflow-mode");
  const until = new Date(Date.now() - 3600e3);
  setKeys({ mode: "away", awayStarted: IN(-5), awayUntil: until.toISOString() });
  assert.equal(mode.currentMode(main, config), "Normal");
  assert.equal(tryGit(main, "config", "--local", "--get", "trickster.awayEndedAt").stdout.trim(), until.toISOString());
  assert.equal(tryGit(main, "config", "--local", "--get", "trickster.mode").status, 1, "the keys are gone");
  const again = counted(() => mode.currentMode(main, config));
  assert.equal(again.value, "Normal");
  assert.equal(again.starts.length, 1);
  const ended = counted(() => mode.awayEndedAt(main, Date.now(), { lapse: false }));
  assert.equal(ended.value.toISOString(), until.toISOString());
  assert.equal(ended.starts.length, 1);
});

test("an old mode `night` is rewritten and then read again: Away until the next morning, work set to night", { timeout: 120000 }, () => {
  const mode = lib("lib", "workflow-mode");
  setKeys({ mode: "night" });
  assert.equal(mode.currentMode(main, config), "Away");
  const get = (key) => tryGit(main, "config", "--local", "--get", `trickster.${key}`).stdout.trim();
  assert.equal(get("work"), "night");
  assert.equal(get("mode"), "away");
  assert.ok(Date.parse(get("awayUntil")) > Date.now(), "the question read its own write: night stamped the morning end");
});

test("Away set by another process between two questions: the second question sees it, and it is read anew", { timeout: 120000 }, () => {
  const mode = lib("lib", "workflow-mode");
  setKeys({});
  const first = counted(() => mode.currentMode(main, config));
  assert.equal(first.value, "Normal");
  assert.equal(first.starts.length, 1);
  tryGit(main, "config", "--local", "trickster.awayStarted", NOW()); // another session
  tryGit(main, "config", "--local", "trickster.awayUntil", IN(2));
  tryGit(main, "config", "--local", "trickster.mode", "away");
  const second = counted(() => mode.currentMode(main, config));
  assert.equal(second.value, "Away");
  assert.equal(second.starts.length, 1);
  tryGit(main, "config", "--local", "--unset", "trickster.mode"); // and ends it
  assert.equal(mode.currentMode(main, config), "Normal");
});

// ---- value 3, the source's fingerprint ----
const old = require("../helpers/source-five-calls");
const reset = () => { tryGit(main, "checkout", "-q", "-f", "main"); gitIn(main, "reset", "-q", "--hard", "main"); gitIn(main, "clean", "-fdq"); };
const SCENARIOS = [
  ["a clean checkout", () => {}],
  ["a changed file", () => fs.appendFileSync(path.join(main, "a.txt"), "more\n")],
  ["a changed file with an accent and a space in its name", () => fs.appendFileSync(path.join(main, "dossier é", "naïve file.txt"), "plus\n")],
  ["a renamed file", () => gitIn(main, "mv", "b.txt", "c ü.txt")],
  ["an untracked file, one with an accent", () => { fs.writeFileSync(path.join(main, "u.txt"), "u\n"); fs.writeFileSync(path.join(main, "dossier é", "nouveau ï.txt"), "n\n"); }],
  ["a submodule (gitlink) entry", () => gitIn(main, "update-index", "--add", "--cacheinfo", `160000,${head},sub`)],
  ["a detached head", () => gitIn(main, "checkout", "-q", "--detach", chain[2])],
];
for (const [name, prepare] of SCENARIOS) {
  test(`a fingerprint is two git starts and the old value: ${name}`, { timeout: 120000 }, () => {
    reset();
    prepare();
    const expected = old.sourceVersion(main);
    const { value, starts } = counted(() => lib("lib", "source").sourceVersion(main));
    assert.deepEqual(value, expected);
    assert.equal(starts.length, 2, starts.map((a) => a.join(" ")).join(" | "));
    reset();
  });
}

test("a fingerprint of an unborn head fails as today", { timeout: 120000 }, () => {
  reset();
  gitIn(main, "checkout", "-q", "--orphan", "fresh");
  try {
    assert.throws(() => old.sourceVersion(main), "the old way fails");
    assert.throws(() => lib("lib", "source").sourceVersion(main), "so does the new one");
  } finally { reset(); }
});

// ---- value 3, the batch's start ----
const store = (base = "main") => ({ config: { branches: { base } }, factsFile: path.join(dir, "no-facts.jsonl"), clone: () => "x" });
const gather = (base) => lib("story", "orchestrate").gather(store(base), { env: { ...process.env, TRICKSTER_GH: path.join(dir, "no-gh.js") }, cwd: main });
const expectedAhead = (base) => Object.fromEntries(NAMES.map((name) => [name, Number(tryGit(main, "rev-list", "--count", `refs/remotes/origin/${base}..${name}`).stdout.trim()) || 0]));
const aheadOf = (found) => Object.fromEntries(found.branches.filter((one) => NAMES.includes(one.name)).map((one) => [one.name, one.ahead]));

test("the batch's start with 30 branches asks git once for all of them", { timeout: 120000 }, () => {
  reset();
  const { value, starts } = counted(() => gather("main"));
  assert.deepEqual(aheadOf(value), expectedAhead("main"));
  assert.ok(Object.values(aheadOf(value)).some((n) => n > 0), "the fixture has branches ahead");
  const asked = starts.filter((args) => verb(args) !== "fetch");
  assert.equal(asked.length, 1, starts.map((a) => a.join(" ")).join(" | "));
  assert.equal(verb(asked[0]), "for-each-ref");
});

test("a git without ahead-behind gives the same numbers, branch by branch", { timeout: 120000 }, () => {
  reset();
  const lift = refuse((args) => args.some((arg) => arg.includes("ahead-behind")));
  try {
    const { value, starts } = counted(() => gather("main"));
    assert.deepEqual(aheadOf(value), expectedAhead("main"));
    assert.ok(starts.some((args) => args.some((arg) => arg.includes("ahead-behind"))), "the one call was tried first");
  } finally { lift(); }
});

test("a missing base gives 0 for every branch, and still lists them", { timeout: 120000 }, () => {
  reset();
  const found = gather("not-there");
  assert.deepEqual(aheadOf(found), Object.fromEntries(NAMES.map((name) => [name, 0])));
  assert.ok(found.branches.some((one) => one.name === "main"));
});
