// The fixture of the #1025 journeys (test/codex/codex-reviews*.test.js): a built story, the pinned reviewer texts and a fake
// Codex script.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, spawn } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, gitIn } = require("./project");
const { put } = require("./lanes");
const Facts = require("../../scripts/story/facts");
const CLI = path.join(ROOT, "bin/trickster.js");
const ROLES = ["card", "security"];
const answer = (verdict = "APPROVED", extra = {}) => JSON.stringify({ verdict, findings: [], lows: [], classes: [], "design-fix": null, ...extra });
const say = (run) => `${run.stdout || ""}\n${run.stderr || ""}${run.out || ""}`;

function fixture(t, { roles = ROLES, risky = false, built = true } = {}) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, codex: { enabled: true, worktreeRoot: "../reviews" },
    work: { profiles: { normal: { codexReviews: roles } } }, ui: { files: ["web/**"] } }) });
  saveCopy(p.main, { change: (copy) => { for (const role of ROLES) fs.appendFileSync(path.join(copy, "agents", `${role}-reviewer.md`), `\nPINNED ${role} REVIEW\n`); } });
  put(p.wt, "src/value.js", "module.exports = 42;\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Build value");
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.store = require("../../scripts/story/store").openStore(p.main);
  p.store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Value", kind: "chore" }));
  if (risky) p.store.change((list) => require("../../scripts/story/stories").withItem(list, "1", (item) => ({ item: { ...item, route: { path: "risky" } } })));
  require("../../scripts/story/cards").saveCard(p.store.dir, 1, "SAVED CARD FROM STATE");
  p.store.record({ story: 1, kind: "codex-started", by: "codex", data: { branch: "feature/x" } });
  if (built) p.store.record({ story: 1, kind: "built", by: "codex", data: { branch: "feature/x", commit: p.head() } });
  p.facts = (kind = "verdict") => Facts.readFacts(p.store.factsFile).facts.filter((one) => one.kind === kind);
  p.leftovers = () => { const root = path.resolve(p.main, "../reviews"); return fs.existsSync(root) ? fs.readdirSync(root).filter((x) => x.startsWith("review-")) : []; };
  p.capture = path.join(p.dir, "capture.jsonl");
  p.bin = path.join(p.dir, "fake bin");
  p.fake = (text = answer(), action = "") => {
    put(p.bin, "codex", `#!/usr/bin/env node
const fs = require('node:fs'), cp = require('node:child_process');
const args = process.argv.slice(2); let input = '';
process.stdin.setEncoding('utf8'); process.stdin.on('data', x => input += x);
process.stdin.on('end', () => {
 const cwd = process.cwd();
 fs.appendFileSync(${JSON.stringify(p.capture)}, JSON.stringify({args, input, cwd, head: cp.execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim(), base: cp.execFileSync('git', ['rev-parse', 'origin/main'], {encoding:'utf8'}).trim()}) + '\\n');
 ${action}
 fs.writeFileSync(args[args.indexOf('-o') + 1], ${JSON.stringify(text)});
});\n`);
    if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  };
  p.fake();
  p.env = { ...process.env, PATH: `${p.bin}${path.delimiter}${process.env.PATH || process.env.Path}`, TRICKSTER_AGENT: "",
    TRICKSTER_AUTO_SHIP_EXEC: path.join(p.dir, "missing node") };
  p.run = (...args) => spawnSync(process.execPath, [CLI, "codex", "review", "1", ...args], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  p.calls = () => fs.existsSync(p.capture) ? fs.readFileSync(p.capture, "utf8").trim().split("\n").map(JSON.parse) : [];
  p.setting = (roles2) => {
    const file = path.join(p.main, "trickster.config.json"), raw = JSON.parse(fs.readFileSync(file, "utf8"));
    raw.work.profiles.normal.codexReviews = roles2; fs.writeFileSync(file, JSON.stringify(raw));
  };
  p.later = () => {
    const child = spawn(process.execPath, [CLI, "codex", "review", "1", "--role", "card"], { cwd: p.main, env: p.env, windowsHide: true });
    let out = ""; child.stdout.on("data", x => out += x); child.stderr.on("data", x => out += x);
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", status => resolve({ status, out })); });
  };
  return p;
}

module.exports = { ROLES, answer, say, fixture };
