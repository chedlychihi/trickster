// #836 (docs/specs/one-git-helper.md, Test plan 2): a rule test, no direct spawn of git in scripts/ outside scripts/lib/run.js.
// A new wrapper that calls execFileSync / spawnSync / execFile / spawn / execSync with "git" fails here; use run.js (git, gitWith, run).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const ALLOWED = "scripts/lib/run.js";
const CALL = /(?<![\w$.])(?:\w+\.)?(execFileSync|spawnSync|execFile|spawn|execSync)\(\s*(["'`])git\2/g;

/** `[line, call]` of every direct git spawn in `text`; a call on a comment line does not count */
function offences(text) {
  const lines = text.split("\n"), found = [];
  for (const match of text.matchAll(CALL)) {
    const line = text.slice(0, match.index).split("\n").length;
    if (/^\s*(\/\/|\*|\/\*)/.test(lines[line - 1])) continue;
    found.push([line, match[1]]);
  }
  return found;
}
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith(".js") ? [path.join(dir, e.name)] : []);

test("no file in scripts/ spawns git directly except scripts/lib/run.js", { timeout: 60000 }, () => {
  const bad = [];
  for (const file of walk(path.join(ROOT, "scripts"))) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (rel === ALLOWED) continue;
    for (const [line, call] of offences(fs.readFileSync(file, "utf8"))) bad.push(`${rel}:${line} ${call}`);
  }
  assert.deepEqual(bad, [], `${bad.length} direct git spawns; move each onto scripts/lib/run.js (git, gitWith, run):\n${bad.join("\n")}`);
});

test("the detector sees a multi-line call and a spawn, and ignores a comment and other binaries", { timeout: 60000 }, () => {
  assert.deepEqual(offences('const x = execFileSync(\n  "git", ["status"], {});'), [[1, "execFileSync"]]);
  assert.deepEqual(offences("const c = child.spawn('git', args);"), [[1, "spawn"]]);
  assert.deepEqual(offences('// execFileSync("git", ["x"])'), []);
  assert.deepEqual(offences(' * spawnSync("git", args)'), []);
  assert.deepEqual(offences('execFileSync("gh", ["pr"]); execFileSync(process.execPath, ["git"]);'), []);
  assert.deepEqual(offences('re.exec("git status")'), []);
});

test("scripts/lib/run.js is the one place that exists for it", { timeout: 60000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, ALLOWED)), "scripts/lib/run.js is not built");
});
