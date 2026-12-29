const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, spawn } = require("node:child_process");
const { ROOT, bareRemote, gitIn } = require("./project");
const { fixture, seed, put, read } = require("./lanes");

function shipping(t, extra = {}) {
  // #1307: no review unless a test asks (prGate.profiles.standard.review): these tests are about something else
  const profiles = { ...extra.prGate?.profiles, standard: { review: "none", ...extra.prGate?.profiles?.standard } };
  const p = fixture(t, { ...extra, prGate: { ...extra.prGate, profiles } });
  p.remote = bareRemote(p);
  // origin reads as GitHub's acme/shop (the --repo of every gh call) while git reaches the bare repository through
  // insteadOf; a second remote must never be the one gh talks to.
  p.repo = "acme/shop";
  p.git("config", `url.${p.remote}.insteadOf`, `https://github.com/${p.repo}.git`);
  p.git("remote", "set-url", "origin", `https://github.com/${p.repo}.git`);
  p.git("remote", "add", "upstream", "git@github.com:other/fork.git");
  p.file = path.join(p.dir, "github.json");
  put(p.dir, "github.json", "[]");
  p.env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: p.file, FAKE_GH_REMOTE: p.remote };
  p.push = () => gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/x");
  /** every gh pr call names --repo acme/shop and every api path is repos/acme/shop/… */
  p.allRepo = () => p.calls().every((args) => (args[0] === "pr" ? args.includes("--repo") && args[args.indexOf("--repo") + 1] === p.repo
    : args[0] !== "api" || args[1] === "user" || args[1].startsWith(`repos/${p.repo}/`)));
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
    cwd: p.wt, env: p.env, encoding: "utf8", shell: false, windowsHide: true, timeout: 240000, ...options,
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
  const end = Date.now() + 60000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error("timed out waiting for ship fixture");
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}
const log = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
/** An open PR #1 of feature/x at HEAD, green under `context`, with the given title; HEAD is pushed and refs/pull/1/head (GitHub's PR ref) holds it, the head the merge gate fetches */
function openPr(p, { title = "A change", context = "local checks" } = {}) {
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  if (p.remote) { p.push(); gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", sha); }
  put(p.dir, "github.json", JSON.stringify([{ number: 1, state: "OPEN", title, body: fs.readFileSync(p.body, "utf8"),
    headRefName: "feature/x", headRefOid: sha, baseRefName: "main", url: "https://example.test/pr/1" }]));
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context, state: "success" }] }));
}

module.exports = { openPr, shipping, until, log, put, read };
