// Journey git-starts (#914): trickster asks git less often and gives the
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
const { seedAway } = require("../helpers/switch");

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
// #1491: the mode is <git dir>/trickster/away.json, no longer git config keys: one question starts git at most once
const awayFile = () => path.join(lib("lib", "main-checkout").trustDir(main), "away.json");
const asked = () => counted(() => lib("lib", "workflow-mode").currentMode(main, config));

for (const [name, set, answer] of [
  ["Normal: nothing set", () => {}, "Normal"],
  ["Away with an end", () => seedAway(main), "Away"],
  ["Away past its end", () => seedAway(main, { since: Date.now() - 5 * 3600e3, until: Date.now() - 3600e3 }), "Away"],
]) {
  test(`one question about the mode is at most one git start: ${name}`, { timeout: 120000 }, () => {
    fs.rmSync(awayFile(), { force: true });
    set();
    const { value, starts } = asked();
    assert.equal(value, answer);
    assert.ok(starts.length <= 1, starts.map((args) => args.join(" ")).join(" | "));
    fs.rmSync(awayFile(), { force: true });
  });
}

test("Away set by another process between two questions: the second question sees it, and its end too", { timeout: 120000 }, () => {
  assert.equal(asked().value, "Normal");
  seedAway(main); // another session
  assert.equal(asked().value, "Away");
  fs.rmSync(awayFile()); // and ends it
  assert.equal(asked().value, "Normal");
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
