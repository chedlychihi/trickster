const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, spawn } = require("node:child_process");
const { ROOT, bareRemote, gitIn } = require("./project");
const { fixture, seed, put, read } = require("./lanes");

function shipping(t, extra = {}) {
  const p = fixture(t, extra);
  p.remote = bareRemote(p);
  p.file = path.join(p.dir, "github.json");
  put(p.dir, "github.json", "[]");
  p.env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: p.file };
  p.body = path.join(p.dir, "body.md");
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n");
  p.args = ["--title", "A change", "--body", p.body];
  seed(p);
  p.commit = (file, text, title = "change") => {
    put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", title);
    return gitIn(p.wt, "rev-parse", "HEAD").trim();
  };
  p.calls = () => fs.existsSync(`${p.file}.calls`) ? fs.readFileSync(`${p.file}.calls`, "utf8").trim().split("\n").map(JSON.parse) : [];
  p.run = (command, args = [], options = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), command, ...args], {
    cwd: p.wt, env: p.env, encoding: "utf8", shell: false, windowsHide: true, timeout: 30000, ...options,
  });
  p.start = (command, args = []) => {
    const child = spawn(process.execPath, [path.join(ROOT, "bin/trickster.js"), command, ...args], {
      cwd: p.wt, env: p.env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
    const done = new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, output })); });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return { child, done };
  };
  return p;
}
async function until(predicate) {
  const end = Date.now() + 15000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error("timed out waiting for ship fixture");
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}
const log = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
module.exports = { shipping, until, log, put, read };
