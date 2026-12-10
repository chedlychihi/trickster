const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT, gitIn, killIfOurs } = require("./project");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const command = (file) => `"${process.execPath}" "${file}"`;
const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
function fixture(t, extra = {}) {
  let p;
  // Failed tree assertions still clean up only the processes started by their own fixture (registered before the
  // project's removal, so the worktree is still there). late.pid: safety.test.js's late tree killer.
  t.after(() => {
    if (!p) return;
    const pids = ["lane.pid", "child.pid", "late.pid"].map((name) => path.join(p.wt, name))
      .filter((file) => fs.existsSync(file)).map((file) => Number(fs.readFileSync(file, "utf8")));
    killIfOurs(pids, p.wt);
  });
  const lanes = ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`], cache: true }));
  const { template, ...settings } = extra; // template: a templateSet (test/helpers/project.js), the file's fixture built once (#711)
  const config = { branches: { base: "main" }, lanes, fallbackLane: "B", check: { replayRedOnBase: false }, ...settings }; // #837: these tests pin a red lane staying red
  p = (template || { copy: project }).copy(t, { config: minimalConfig(config) });
  p.state = path.join(p.main, config.state?.dir || ".trickster");
  // Approvals and the lane cache live in git's common dir, a path no branch can choose or commit to.
  p.trust = path.join(p.main, ".git", "trickster");
  p.config = config;
  for (const name of ["A", "B"]) {
    put(p.wt, `${name}/input.txt`, "one");
    put(p.wt, `${name}.js`, `require('node:fs').appendFileSync('.trickster-count-${name}', 'run\\n');`);
  }
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "lane fixtures");
  p.git("reset", "--hard", "feature/x");
  return p;
}
// Fixtures model approvals previously typed in the user's terminal; the CLI has no approval flag.
const hashOf = (text) => crypto.createHash("sha256").update(text).digest("hex");
function seed(p, commands = p.config.lanes.map((lane) => lane.command), dir = p.trust) {
  // a command listing one folder's test files is read as a testGlob lane since #438 (config format 8): that approval is saved too
  const { keys, testParts } = require("../../scripts/lanes/approval");
  const hashes = commands.flatMap((text) => [hashOf(text), ...(testParts(text) ? keys(text, [], "test/*.test.js") : [])]);
  put(dir, "approvals.json", JSON.stringify(Object.fromEntries(hashes.map((hash) => [hash, true]))));
}
function check(p, args = [], options = {}) {
  return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", ...args], {
    cwd: p.wt, encoding: "utf8", shell: false, windowsHide: true, timeout: 120000, ...options,
  });
}
const count = (p, name) => fs.existsSync(path.join(p.wt, `.trickster-count-${name}`))
  ? fs.readFileSync(path.join(p.wt, `.trickster-count-${name}`), "utf8").trim().split("\n").length : 0;
module.exports = { fixture, seed, check, count, put, read, command, hashOf };
