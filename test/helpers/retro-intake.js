// Shared by test/*/retro-intake-*.test.js (#395, docs/features/how-trickster-learns.md, tests plan): a story project whose
// `gh` is the fake one, with readers of the `retro` log entries, the retro's gather / report, and a hook runner.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, copyTree } = require("./project");
const { storyProject } = require("./story-mgmt");

const SESSION_TITLE = /^\[Retro\] Session problems \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;

/** A project (story #1 "Cart é" when `story`); p.log(id, signal, subject, extra) is `story retro log`; p.entries() every retro entry with its story */
function intake(t, { config = {}, story = true } = {}) {
  const p = storyProject(t, config);
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  Object.assign(p.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: prs });
  if (story) p.ok("add", "Cart é");
  p.entries = () => p.list().items.flatMap((item) => (item.log || []).filter((entry) => entry.type === "retro").map((entry) => ({ ...entry, story: item.id })));
  p.sessionStories = () => p.list().items.filter((item) => SESSION_TITLE.test(item.title));
  p.log = (id, signal, subject, extra = {}) => p.run("retro", "log", ...(id ? [String(id)] : []), "--signal", signal, "--subject", subject,
    "--cause", extra.cause ?? `cause of ${subject}`, "--evidence", extra.evidence ?? `evidence of ${subject}`);
  /** p.log that must succeed */
  p.problem = (...args) => { const done = p.log(...args); assert.equal(done.status, 0, `retro log ${args.join(" ")}: ${done.stderr}`); return done; };
  p.handoff = (text) => p.ok("handoff", "session", text);
  p.sessionAt = () => JSON.parse(fs.readFileSync(path.join(p.state, "handoffs", "session.json"), "utf8")).at;
  p.gathered = () => JSON.parse(fs.readFileSync(path.join(p.state, "retros", "gathered.json"), "utf8"));
  /** the retro's gather, then its report of 5 findings (dated `date`); the report's path */
  p.report = (date = "2026-12-01", cites = []) => {
    p.ok("retro", "gather");
    const finding = (n) => ({ id: `f${n}`, title: `Finding ${n}`, evidence: ["a number", ...cites],proposal: `Do thing ${n}`, metric: "problems" });
    const sections = Object.fromEntries(["lifecycle", "parallelism", "kept", "missing", "inconsistencies"].map((name) => [name, [{ line: "none found" }]]));
    const findings = path.join(p.dir, `findings-${date}.json`);
    fs.writeFileSync(findings, JSON.stringify({ findings: [1, 2, 3, 4, 5].map(finding), sections, numbers: {} }));
    p.ok("retro", "report", "--findings", findings, "--date", date);
    return path.join(p.state, "retros", `${date}.json`);
  };
  /** a hook script of this package run as Claude Code runs it: one event on stdin, in this project */
  p.hook = (name, input, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], {
    input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000,
    env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, ...env },
  });
  /** the store's lock held by this (live) process until the test ends: a write waits for it */
  p.holdLock = (t2) => {
    const lock = path.join(p.state, "stories.json.lock");
    fs.mkdirSync(p.state, { recursive: true });
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    t2.after(() => { try { fs.rmSync(lock, { force: true }); } catch { /* a later cleanup still runs */ } });
  };
  return p;
}

/** The "retro entry not recorded: <why>" lines of a stderr text (found anywhere in a line: a hook's own stderr may end with no newline) */
const notRecorded = (text) => String(text).match(/retro entry not recorded: [^\r\n]*/g) || [];

/** A copy of this package (bin, scripts, hooks) in a temp folder, so a test adds a fake hook beside the real ones; `trickster hook <name>` runs from it */
function packageCopy(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster pkg é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const part of ["bin", "scripts", "hooks", "package.json"]) copyTree(path.join(ROOT, part), path.join(dir, part));
  return { dir, cli: path.join(dir, "bin", "trickster.js"), addHook: (name, text) => fs.writeFileSync(path.join(dir, "scripts", "hooks", `${name}.js`), text) };
}

module.exports = { intake, notRecorded, packageCopy, SESSION_TITLE };
