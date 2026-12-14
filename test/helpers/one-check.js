// The dev-channel fixture of test/journeys/one-check-merge*.test.js (#953, docs/specs/one-check-per-merge.md): PR #1 on feature/pr1, a fake
// gh whose checks answers follow files (`.green` heads, `.plist` the PR head's list, `.vlist` any other head's), a fake clock whose hook
// records the branch tip at each wait.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./project");
const { train } = require("./merge-train");
const { put } = require("./ship");
const { fastClock, both } = require("./ci-clock");
const { savedPin, publicEnv, flowFiles } = require("./ci-flow");
const { GITHUB } = require("./ci-hosted");

const BRANCH = "refs/heads/feature/pr1";
const TIP = `inRemote("rev-parse", "${BRANCH}")`;
const GREEN_TIP = `fs.appendFileSync(file + ".green", ${TIP} + "\\n");`; // the branch's tip counts as green from now on
const clean = { behindOk: "clean" };
const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const MAIN_IN = ", main merged in \\(no shared file\\)";

/** the hook of the fake clock (source text run in the CLI process): records the branch tip at each wait, then steps[n] */
const hook = (steps = {}) => new Function("n", "tools", `fs.appendFileSync(file + ".tips", ${TIP} + "\\n");\n`
  + Object.entries(steps).map(([n, code]) => `if (n === ${n}) { ${code} }`).join("\n"));

/** A dev project on the github route, PR #1 on feature/pr1: green at its head (`prPending`: not yet); the checks of any
 * other head of the branch are pending (`.vlist` overrides), the head's own list can be set in `.plist`; `.green` lists green heads */
function dev(t, tpls, { steps, behind = false, merge, prPending = false, prFiles, base = {} } = {}) {
  const p = train(t, [prFiles ? { files: prFiles } : {}], { dev: true, behind, prGate: GITHUB, base: { ...flowFiles(), ...base }, template: tpls, ...(merge ? { merge } : {}) });
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  put(p.dir, "github.json.statuses", "{}");
  fs.writeFileSync(`${p.file}.green`, prPending ? "" : `${p.heads[0]}\n`);
  const router = path.join(p.dir, "checks router é.js");
  fs.writeFileSync(router, `const fs = require("node:fs"), { execFileSync } = require("node:child_process"), args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === "pr" && args[1] === "checks") {
  const head = execFileSync("git", ["--git-dir", process.env.FAKE_GH_REMOTE, "rev-parse", "${BRANCH}"], { encoding: "utf8" }).trim();
  const has = (suffix) => fs.existsSync(file + suffix), json = (suffix) => JSON.parse(fs.readFileSync(file + suffix, "utf8"));
  const list = fs.readFileSync(file + ".green", "utf8").split("\\n").includes(head) ? ${JSON.stringify(both())}
    : head === ${JSON.stringify(p.heads[0])} ? (has(".plist") ? json(".plist") : ${JSON.stringify(both("pending"))})
    : has(".vlist") ? json(".vlist") : ${JSON.stringify(both("pending"))};
  fs.writeFileSync(file + ".checks", JSON.stringify({ 1: list }));
}
require(${JSON.stringify(path.join(ROOT, "test", "helpers", "fake-gh.js"))});
`);
  p.env.TRICKSTER_GH = router;
  fastClock(p, hook(steps));
  p.tip = () => p.remoteGit("rev-parse", BRANCH);
  p.tips = () => (fs.existsSync(`${p.file}.tips`) ? fs.readFileSync(`${p.file}.tips`, "utf8").split("\n").filter(Boolean) : []);
  p.parents = (sha) => p.remoteGit("rev-list", "--parents", "-n", "1", sha).split(" ").slice(1);
  p.go = (env = {}) => p.run("merge", ["1"], { env: { ...p.env, ...env } });
  return p;
}
/** main moves on after the fixture (a commit on the remote's main) */
function moveMain(p, files) {
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "main: more"); p.git("push", "-q", "origin", "main");
}
/** the line of Spec value 10 (case b ends with `extra`); the shas are prefixes of the new head and of its checked parent */
function carriedLine(p, run, head, from, extra = "") {
  const match = run.stdout.match(new RegExp(`^Version commit ([0-9a-f]{7,40}): checks carried from ([0-9a-f]{7,40}), only the version number changed${extra}\\r?$`, "m"));
  assert.ok(match, `no carried line: ${p.say(run)}`);
  assert.ok(head.startsWith(match[1]) && from.startsWith(match[2]), `the line names ${match[1]} and ${match[2]}, not ${head} and ${from}`);
}
const refusedAt = (p, result, pattern) => {
  assert.equal(result.status, 1, p.say(result));
  assert.match(p.say(result), pattern);
  assert.deepEqual(p.states(), { 1: "OPEN" });
  assert.equal(p.merged(), false, "pr merge never called");
};
const merged = (p, result) => { assert.equal(result.status, 0, p.say(result)); assert.deepEqual(p.states(), { 1: "MERGED" }); };
const noPush = (p) => assert.equal(p.tip(), p.heads[0], "nothing was pushed");


/** run 1 pushes the version commit and stops (GitHub refuses the pinned head); the checks of that commit are pending again */
function stopped(p) {
  const first = p.go({ FAKE_GH_MOVED_HEAD: "c".repeat(40) });
  assert.equal(first.status, 1, p.say(first));
  const version = p.tip();
  assert.match(p.remoteGit("log", "-1", "--format=%s", version), /^Version /);
  fs.writeFileSync(`${p.file}.green`, `${p.heads[0]}\n`);
  fs.rmSync(`${p.file}.waits`, { force: true }); fs.rmSync(`${p.file}.tips`, { force: true });
  return version;
}
module.exports = { BRANCH, TIP, GREEN_TIP, clean, lines, MAIN_IN, dev, moveMain, carriedLine, refusedAt, merged, noPush, stopped };
