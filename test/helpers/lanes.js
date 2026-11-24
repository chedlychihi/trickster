const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT, gitIn } = require("./project");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const command = (file) => `"${process.execPath}" "${file}"`;
const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
function fixture(t, extra = {}) {
  let p;
  // Failed tree assertions still clean up only the processes started by their own fixture.
  t.after(() => {
    for (const name of ["lane.pid", "child.pid"]) {
      const file = p && path.join(p.wt, name);
      if (!file || !fs.existsSync(file)) continue;
      const pid = Number(fs.readFileSync(file, "utf8"));
      if (!Number.isInteger(pid) || pid <= 0) continue;
      try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
    }
  });
  const lanes = ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`], cache: true }));
  const config = { branches: { base: "main" }, lanes, fallbackLane: "B", ...extra };
  p = project(t, { config: minimalConfig(config) });
  p.state = path.join(p.main, config.state?.dir || ".trickster");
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
function seed(p, commands = p.config.lanes.map((lane) => lane.command)) {
  fs.mkdirSync(p.state, { recursive: true });
  const approved = Object.fromEntries(commands.map((text) => [crypto.createHash("sha256").update(text).digest("hex"), true]));
  put(p.state, "approvals.json", JSON.stringify(approved));
}
function check(p, args = [], options = {}) {
  return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", ...args], {
    cwd: p.wt, encoding: "utf8", shell: false, windowsHide: true, timeout: 20000, ...options,
  });
}
const count = (p, name) => fs.existsSync(path.join(p.wt, `.trickster-count-${name}`))
  ? fs.readFileSync(path.join(p.wt, `.trickster-count-${name}`), "utf8").trim().split("\n").length : 0;
module.exports = { fixture, seed, check, count, put, read, command };
