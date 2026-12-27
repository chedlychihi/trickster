// #1025: real CLI, store, judge and gates; only Codex is a fake Node script. No reviewer agent starts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, spawn } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const Facts = require("../../scripts/story/facts");
const CLI = path.join(ROOT, "bin/trickster.js");
const ROLES = ["card", "security"];
const answer = (verdict = "APPROVED", extra = {}) => JSON.stringify({ verdict, findings: [], lows: [], risks: [], classes: [], "design-fix": null, ...extra });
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

for (const role of ROLES) test(`${role} records at a Codex-built head, read-only, with pinned reviewer text and the saved card`, { timeout: 120000 }, (t) => {
  const p = fixture(t), done = p.run("--role", role);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => [x.by, x.data.role, x.data.verdict, x.data.sha]), [["codex", `${role}-reviewer`, "APPROVED", p.head()]]);
  assert.equal(p.facts("agent-started").length, 0);
  const [call] = p.calls(); assert.equal(p.calls().length, 1);
  assert.equal(call.head, p.head()); assert.equal(call.base, p.git("rev-parse", "main").trim());
  assert.match(call.cwd, /review-1-/); assert.notEqual(path.resolve(call.cwd).toLowerCase(), path.resolve(p.wt).toLowerCase()); // the folder is deleted after the run
  assert.ok(call.args.includes("read-only")); assert.ok(call.args.includes("project_doc_max_bytes=0"));
  assert.ok(call.args.includes("sandbox_workspace_write.network_access=false"));
  assert.match(call.input, new RegExp(`PINNED ${role} REVIEW`)); assert.match(call.input, /SAVED CARD FROM STATE/);
  assert.equal(p.facts("approved").length, 0, "approval waits for a check");
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after APPROVED");
});

test("no role runs the route's roles sequentially; retries skip recorded roles and recover after a failed run", { timeout: 120000 }, (t) => {
  const p = fixture(t, { risky: true });
  p.fake(answer(), "if (input.includes('PINNED security REVIEW')) { process.exitCode = 7; return; }");
  assert.notEqual(p.run().status, 0); assert.deepEqual(p.facts().map(x => x.data.role), ["card-reviewer"]);
  p.fake(); const done = p.run(); assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => x.data.role), ROLES.map(x => `${x}-reviewer`));
  assert.equal(p.calls().filter(x => x.input.includes("PINNED card REVIEW")).length, 1);
  const small = fixture(t); assert.equal(small.run().status, 0); assert.equal(small.facts().length, 1);
});

test("a Codex answer's risks are recorded as lows with risk set", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.fake(answer("APPROVED", { risks: ["src/other.js: the answer file can be lost"] }));
  const done = p.run("--role", "card");
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts("low").map(x => [x.data.file, Boolean(x.data.risk)]), [["src/other.js", true]]);
});

test("Codex is told the rule of the story's own files; a stray own-file low is recorded, the review never refused", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.fake(answer("APPROVED", { lows: ["src/value.js: rounds wrong"] })); // the branch changes src/value.js
  const done = p.run("--role", "card");
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => x.data.verdict), ["APPROVED"]);
  assert.deepEqual(p.facts("low").map(x => [x.data.file, Boolean(x.data.risk)]), [["src/value.js", false]]);
  assert.match(p.calls()[0].input.split("Script review contract:")[1], /files? (?:the|this) (?:branch|story) change[sd][\s\S]*finding/i);
});

test("CHANGES findings, classes, lows and repeat-class design fixes use the shared judge and round cap", { timeout: 120000 }, (t) => {
  const p = fixture(t), finding = "src/value.js:1 stale state", low = "src/other.js: stale total";
  p.fake(answer("CHANGES", { findings: [finding], lows: [low], classes: ["stale state"] }));
  assert.equal(p.run("--role", "card").status, 0);
  assert.deepEqual(p.facts()[0].data.classes, ["stale state"]);
  assert.deepEqual(p.facts("low").map(x => [x.data.file, Boolean(x.data.risk)]), [["src/other.js", false]]);
  gitIn(p.wt, "commit", "--allow-empty", "-qm", "fix");
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 1);
  p.fake(answer("CHANGES", { findings: [finding], classes: ["stale state"], "design-fix": "src/value.js" }));
  const done = p.run("--role", "card"); assert.equal(done.status, 0, say(done));
  gitIn(p.wt, "commit", "--allow-empty", "-qm", "second fix");
  assert.equal(p.run("--role", "card").status, 0);
  assert.ok(p.store.read().items.find(x => x.id === 1).steps.some(x => /Round cap:/.test(x.text) && x.text.includes(finding)));
});

test("profile roles default empty, validate strictly, use the local profile, and refuse with the setting name", { timeout: 120000 }, (t) => {
  const { withDefaults, validateConfig } = require("../../scripts/lib/config");
  assert.deepEqual(withDefaults({}).work.profiles.normal.codexReviews, []);
  assert.ok(validateConfig({ version: 1, work: { profiles: { normal: { codexReviews: ["performance"] } } } }).some(x => /codexReviews/.test(x)));
  const p = fixture(t, { roles: [] }), done = p.run("--role", "card");
  assert.notEqual(done.status, 0); assert.match(say(done), /work\.profiles\.normal\.codexReviews/);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
  p.setting(["card"]); assert.equal(p.run("--role", "card").status, 0);
});

test("isolation is no Codex role: --role isolation is refused and an old list entry adds no run", { timeout: 120000 }, (t) => {
  const p = fixture(t, { risky: true, roles: ["card", "security", "isolation"] });
  const refused = p.run("--role", "isolation");
  assert.notEqual(refused.status, 0, say(refused)); assert.match(say(refused), /role must be card or security/);
  assert.equal(p.calls().length, 0);
  const done = p.run(); assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.facts().map(x => x.data.role), ["card-reviewer", "security-reviewer"]);
});

test("a config that still lists isolation loads with it dropped, from the file and from the clone's setting", () => {
  const { parseConfig, withDefaults } = require("../../scripts/lib/config");
  const Settings = require("../../scripts/lib/settings");
  const read = (codexReviews) => parseConfig(minimalConfig({ work: { profiles: { normal: { codexReviews } } } })).work.profiles.normal.codexReviews;
  assert.deepEqual(read(["card", "isolation"]), ["card"]);
  const team = withDefaults(JSON.parse(minimalConfig({ work: { profiles: { normal: { codexReviews: ["card", "security"] } } } })));
  const own = (value) => Settings.apply(team, { "work.profiles.normal.codexReviews": { value } }).work.profiles.normal.codexReviews;
  assert.deepEqual(own(["card", "isolation"]), ["card"]);
  assert.deepEqual(own(["isolation"]), [], "an emptied list stays empty, never the team's wider list");
});

for (const text of ["", "APPROVED", "garbage", `${answer()}\n${answer()}`, `explanation\n${answer()}`,
  answer("CHANGES"), answer("APPROVED", { findings: ["src/value.js:1 problem"] }), answer("APPROVED", { sha: "a".repeat(40) }),
  answer("APPROVED", { lows: ["bad low"] })]) test(`unreadable or contradictory answer records nothing: ${text.slice(0, 35)}`, { timeout: 120000 }, (t) => {
  const p = fixture(t); p.fake(text); const done = p.run("--role", "card");
  assert.notEqual(done.status, 0, say(done)); assert.match(say(done), /answer|block|CHANGES|findings|low/i);
  assert.equal(p.facts().length, 0); assert.equal(p.facts("approved").length, 0);
});

test("a failed run and a timeout record nothing, even with a valid answer file", { timeout: 120000 }, (t) => {
  const p = fixture(t); p.fake(answer(), "process.exitCode = 7;");
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 0);
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after a failed run");
  const killer = path.join(p.dir, "fake-kill.js");
  fs.writeFileSync(killer, "exports.waitMs = 1000; exports.kill = pid => { try { process.kill(pid); } catch {} return [pid]; };\n");
  p.env.TRICKSTER_TREE_KILL = killer;
  const file = path.join(p.main, "trickster.config.json"), raw = JSON.parse(fs.readFileSync(file, "utf8"));
  raw.codex.timeoutMinutes = 0.02; fs.writeFileSync(file, JSON.stringify(raw));
  p.fake(answer(), "setTimeout(() => {}, 3000);");
  const done = p.run("--role", "card"); assert.notEqual(done.status, 0); assert.match(say(done), /timeout/i);
  assert.equal(p.facts().length, 0);
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after a timeout");
});

test("a head moved during the run, or a role disabled mid-run, records nothing", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.fake(answer(), `cp.execFileSync('git', ['commit', '--allow-empty', '-qm', 'moved'], {cwd: ${JSON.stringify(p.wt)}});`);
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 0);
  p.fake(answer(), `const file = ${JSON.stringify(path.join(p.main, "trickster.config.json"))}; const raw = JSON.parse(fs.readFileSync(file)); raw.work.profiles.normal.codexReviews = []; fs.writeFileSync(file, JSON.stringify(raw));`);
  const done = p.run("--role", "card"); assert.notEqual(done.status, 0); assert.match(say(done), /codexReviews/);
  assert.equal(p.facts().length, 0);
});

test("two simultaneous runs write only one verdict per role and sha", { timeout: 120000 }, async (t) => {
  const p = fixture(t); p.fake(answer(), "const end = Date.now() + 300; while (Date.now() < end) {}");
  const done = await Promise.all([p.later(), p.later()]);
  assert.ok(done.some(x => x.status === 0), done.map(say).join("\n")); assert.equal(p.facts().length, 1);
});

test("branches changing reviewer or gate code refuse before Codex, including renames and deletions", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  for (const file of ["agents/new.md", "rules/new.md", "skills/new.md", "hooks/new.js", "scripts/codex/new.js", "scripts/hooks/new.js",
    "scripts/story/new.js", "scripts/ship/new.js", "scripts/lib/new.js", ".claude/new.md", ".trickster/new.md", "AGENTS.md", "CLAUDE.md", "trickster.config.json"]) {
    put(p.wt, file, file === "trickster.config.json" ? `${fs.readFileSync(path.join(p.main, file))}\n` : "change\n");
    gitIn(p.wt, "add", "-f", file); gitIn(p.wt, "commit", "-qm", "self change");
    const done = p.run("--role", "card"); assert.notEqual(done.status, 0, file); assert.match(say(done), /review.*itself|self|gate code/i);
    gitIn(p.wt, "reset", "--hard", "HEAD~1");
  }
  gitIn(p.wt, "mv", "trickster.config.json", "renamed.json"); gitIn(p.wt, "commit", "-qm", "rename config");
  assert.notEqual(p.run("--role", "card").status, 0); gitIn(p.wt, "reset", "--hard", "HEAD~1");
  gitIn(p.wt, "rm", "trickster.config.json"); gitIn(p.wt, "commit", "-qm", "delete config");
  assert.notEqual(p.run("--role", "card").status, 0);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
});

test("start gates refuse an unbuilt story, wrong branch and picture hold before invoking Codex", { timeout: 120000 }, (t) => {
  const p = fixture(t, { built: false }); const unbuilt = p.run("--role", "card");
  assert.notEqual(unbuilt.status, 0); assert.match(say(unbuilt), /built/i);
  p.store.record({ story: 1, kind: "built", data: { branch: "feature/other", commit: p.head() } });
  const wrong = p.run("--role", "card"); assert.notEqual(wrong.status, 0); assert.match(say(wrong), /branch|built fact/);
  p.store.record({ story: 1, kind: "built", data: { branch: "feature/x", commit: p.head() } });
  put(p.wt, "web/page.html", "picture change"); put(p.wt, "docs/specs/picture.md", "Targets: shots/page.png\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "screen");
  const picture = p.run("--role", "card"); assert.notEqual(picture.status, 0); assert.match(say(picture), /picture/i);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
});

test("no supplied answer or lens is accepted; subagents are blocked by the real fact guard and CLI", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  for (const args of [["--answer", answer()], ["APPROVED"], ["--role", "windows-process"], ["--role", "performance"]]) assert.notEqual(p.run(...args).status, 0);
  for (const command of ["trickster codex review 1", 'node bin/trickster.js codex "re"\'view\' 1']) {
    const guard = spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/fact-guard.js")], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true,
      input: JSON.stringify({ cwd: p.main, agent_id: "builder-1", agent_type: "builder", tool_name: "Bash", tool_input: { command } }), timeout: 60000 });
    assert.equal(guard.status, 2, say(guard)); assert.match(say(guard), /codex review.*main|main.*codex review/i);
  }
  p.env.TRICKSTER_AGENT = "card-reviewer"; assert.notEqual(p.run("--role", "card").status, 0);
  assert.equal(p.facts().length, 0); assert.equal(p.calls().length, 0);
});

test("Codex approvals settle on green and merge output names their provenance", { timeout: 120000 }, (t) => {
  const p = fixture(t); assert.equal(p.run("--role", "card").status, 0); assert.equal(p.facts("approved").length, 0);
  require("../../scripts/ship/status").save({ trust: path.join(p.main, ".git/trickster"), config: p.store.config }, p.head(), p.store.config.lanes);
  require("../../scripts/hooks/review-gate").settle({ root: p.main, store: p.store, now: Date.now() }, 1, p.head(), "check");
  assert.equal(p.facts("approved").length, 1);
  const line = require("../../scripts/ship/merge").codexVerdicts(p.store, { id: 1 }, p.head());
  assert.match(line, /Codex.*card-reviewer/);
});

test("lows that cannot be written leave no verdict, so running again reviews again and keeps the find", { timeout: 120000 }, (t) => {
  const p = fixture(t), flag = path.join(p.dir, "lows fail"), preload = path.join(p.dir, "preload.js");
  fs.writeFileSync(preload, `const fs = require("node:fs"), Facts = require(${JSON.stringify(path.join(ROOT, "scripts/story/facts"))}), real = Facts.appendFact;
Facts.appendFact = (file, fact, ...rest) => { if (fact.kind === "low" && fs.existsSync(${JSON.stringify(flag)})) throw new Error("disk full"); return real(file, fact, ...rest); };`);
  p.env.NODE_OPTIONS = `--require "${preload.replace(/\\/g, "/")}"`;
  p.fake(answer("APPROVED", { lows: ["src/other.js: stale total"] }));
  fs.writeFileSync(flag, "x");
  const failed = p.run("--role", "card");
  assert.notEqual(failed.status, 0, say(failed));
  assert.equal(p.facts().length, 0, say(failed));
  fs.rmSync(flag);
  const done = p.run("--role", "card");
  assert.equal(done.status, 0, say(done));
  assert.equal(p.facts().length, 1);
  assert.deepEqual(p.facts("low").map((x) => x.data.file), ["src/other.js"]);
});

test("a part built again at the same head gets a new Codex verdict", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.store.change((list) => require("../../scripts/story/stories").withItem(list, "1", (item) => ({ item: { ...item, steps: [{ id: 1, type: "task", text: "Part A: x", done: false }] } })));
  for (const _ of [1, 2]) { p.store.record({ story: 1, kind: "built", by: "codex", data: { branch: "feature/x", commit: p.head(), part: "A" } }); p.run("--role", "card"); }
  assert.equal(p.facts().length, 2);
});
