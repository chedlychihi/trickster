// Story #62, docs/specs/references.md part 1: a project's picked comparable products (`trickster references`), the
// researcher's one-file write guard, the doctor's notes and the skills that read the picks. Journeys run the CLI from this
// checkout in a throwaway project; the researcher is a fake node script (never a web fetch).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true });
const refs = (cwd, args) => run(cwd, ["references", ...args]);
const configOf = (main) => JSON.parse(fs.readFileSync(path.join(main, "trickster.config.json"), "utf8"));
const rawConfig = (main) => fs.readFileSync(path.join(main, "trickster.config.json"), "utf8");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const entry = (name, extra = {}) => ({ name, link: `https://example.com/${name}`, areas: ["Alpha area"], researched: null, ...extra });
const withRefs = (t, extra) => project(t, { config: minimalConfig(extra) });
const writeDoc = (main, name, body) => {
  fs.mkdirSync(path.join(main, "docs", "references"), { recursive: true });
  fs.writeFileSync(path.join(main, "docs", "references", `${name}.md`), body);
};
const REFERENCE_DOC = (name) => `<!-- template: reference -->\n# ${name}\nhttps://example.com/${name}\nResearched ${today()}\n\n## How it was read\n[DOC] its docs\n\n## What it does\n[DOC] x\n\n## How it is built\n[DOC] y\n\n## Worth taking\nthe pattern · where we would use it\n`;

// ---------- journey: pick

test("pick: add and reject write both keys; the list shows the pick, never the rejected", (t) => {
  const { main } = project(t);
  const added = refs(main, ["add", "alpha-ref", "--link", "https://example.com/a", "--areas", "Alpha area,Beta area"]);
  assert.equal(added.status, 0, added.stderr);
  assert.equal(refs(main, ["reject", "beta-ref", "--reason", "too big to read"]).status, 0);
  const config = configOf(main);
  assert.deepEqual(config.references, [{ name: "alpha-ref", link: "https://example.com/a", areas: ["Alpha area", "Beta area"], researched: null }]);
  assert.equal(config.referencesRejected.length, 1);
  assert.deepEqual({ ...config.referencesRejected[0], date: "d" }, { name: "beta-ref", reason: "too big to read", date: "d" });
  assert.match(config.referencesRejected[0].date, /^\d{4}-\d{2}-\d{2}$/);
  const listed = refs(main, ["list"]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /alpha-ref/);
  assert.doesNotMatch(listed.stdout, /beta-ref/);
});

test("pick: adding a rejected name (any case) moves it back from the rejected to the picks", (t) => {
  const { main } = withRefs(t, { referencesRejected: [{ name: "Gamma-Ref", reason: "no", date: "2026-01-01" }] });
  assert.equal(refs(main, ["add", "gamma-ref", "--link", "https://example.com/g", "--areas", "*"]).status, 0);
  const config = configOf(main);
  assert.deepEqual(config.referencesRejected, []);
  assert.deepEqual(config.references.map((one) => one.name), ["gamma-ref"]);
});

test("pick: refused (a bad name, a non-https link, empty areas, a long reason), named, the config file unchanged", (t) => {
  const { main } = project(t);
  const before = rawConfig(main);
  const bad = [
    [["add", "Not A Slug", "--link", "https://example.com/x", "--areas", "A"], /name/i],
    [["add", "a".repeat(41), "--link", "https://example.com/x", "--areas", "A"], /name/i],
    [["add", "ok-name", "--link", "http://example.com/x", "--areas", "A"], /link|https/i],
    [["add", "ok-name", "--link", "https://example.com/x", "--areas", ""], /areas/i],
    [["add", "ok-name", "--link", "https://example.com/x"], /areas/i],
    [["reject", "ok-name", "--reason", "x".repeat(201)], /reason/i],
  ];
  for (const [args, named] of bad) {
    const done = refs(main, args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, named, args.join(" "));
  }
  assert.equal(rawConfig(main), before);
});

// ---------- journey: research

test("research: a file the fake researcher wrote passes the template audit; researched stamps today, drop deletes file and entry", (t) => {
  const { main } = project(t);
  assert.equal(refs(main, ["add", "alpha-ref", "--link", "https://example.com/a", "--areas", "*"]).status, 0);
  const fake = path.join(path.dirname(main), "fake-researcher.js");
  fs.writeFileSync(fake, `const fs = require("node:fs"); const path = require("node:path");
const file = path.join(process.argv[2], "docs", "references", "alpha-ref.md");
fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, ${JSON.stringify(REFERENCE_DOC("alpha-ref"))});`);
  assert.equal(spawnSync(process.execPath, [fake, main], { encoding: "utf8", windowsHide: true }).status, 0);
  const audit = run(main, ["doctor", "--audit"]);
  assert.doesNotMatch(audit.stdout, /template/i, audit.stdout);
  assert.equal(refs(main, ["researched", "alpha-ref"]).status, 0);
  assert.equal(configOf(main).references[0].researched, today());
  const dropped = refs(main, ["drop", "alpha-ref"]);
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.deepEqual(configOf(main).references, []);
  assert.equal(fs.existsSync(path.join(main, "docs", "references", "alpha-ref.md")), false);
});

test("research: the template `reference` has its four headings in order, and a file missing one is flagged", () => {
  const { TEMPLATES, templateProblems } = require(path.join(ROOT, "scripts", "audit", "doc-templates.js"));
  assert.deepEqual(TEMPLATES.reference, ["How it was read", "What it does", "How it is built", "Worth taking"]);
  assert.deepEqual(templateProblems({ "docs/references/a.md": REFERENCE_DOC("a") }), []);
  const broken = REFERENCE_DOC("a").replace("## How it is built\n[DOC] y\n\n", "");
  assert.equal(templateProblems({ "docs/references/a.md": broken }).length, 1);
});

test("research: the researcher's Write outside docs/references/ is refused by the PreToolUse check; inside it, and other agents, pass", (t) => {
  const { main } = project(t);
  const hook = path.join(ROOT, "scripts", "hooks", "references-write.js");
  const ask = (agent_type, file) => spawnSync(process.execPath, [hook], { cwd: main, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: main },
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Write", agent_type, cwd: main, tool_input: { file_path: file } }) });
  assert.equal(ask("trickster:researcher", path.join(main, "docs", "references", "alpha-ref.md")).status, 0);
  for (const bad of [path.join(main, "src", "x.js"), path.join(main, "docs", "references", "..", "specs", "x.md"), path.join(main, "docs", "references", "sub", "deep.md"), path.join(main, "trickster.config.json")]) {
    const done = ask("trickster:researcher", bad);
    assert.equal(done.status, 2, bad);
    assert.match(done.stderr, /docs[\\/]references/);
  }
  assert.equal(ask("trickster:builder", path.join(main, "src", "x.js")).status, 0, "only the researcher is held to the folder");
  const registered = JSON.stringify(JSON.parse(read("hooks", "hooks.json")).hooks.PreToolUse);
  assert.match(registered, /references-write/);
});

test("research: the researcher may write a reference in any worktree of the repository, still nothing else there or elsewhere", { timeout: 120000 }, (t) => {
  const { main, dir } = project(t);
  const wt = path.join(dir, "work tree é");
  gitIn(main, "worktree", "add", "-q", "-b", "docs/research", wt);
  const other = project(t).main;
  const hook = path.join(ROOT, "scripts", "hooks", "references-write.js");
  const ask = (file, cwd = main) => spawnSync(process.execPath, [hook], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: main },
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Write", agent_type: "trickster:researcher", cwd, tool_input: { file_path: file } }) }).status;
  const ref = path.join(wt, "docs", "references", "alpha-ref.md");
  assert.equal(ask(ref), 0, "from the main checkout");
  assert.equal(ask(ref, wt), 0, "from the worktree");
  for (const bad of [path.join(wt, "src", "x.js"), path.join(wt, "docs", "references", "sub", "deep.md"), path.join(other, "docs", "references", "alpha-ref.md")]) assert.equal(ask(bad), 2, bad);
});

test("research: a file in docs/references/ with no entry (a drop during research) is noted by doctor", (t) => {
  const { main } = withRefs(t, { references: [entry("alpha-ref", { researched: today() })] });
  writeDoc(main, "alpha-ref", REFERENCE_DOC("alpha-ref"));
  writeDoc(main, "stray-ref", REFERENCE_DOC("stray-ref"));
  const doctor = run(main, ["doctor"]).stdout;
  assert.match(doctor, /note:.*stray-ref/);
  assert.doesNotMatch(doctor, /note:.*alpha-ref/);
});

// ---------- rules: doctor notes, the age check

test("doctor notes: a pick without its file, one past referenceMaxAgeDays (180 default; the boundary day is not past), an unknown area", (t) => {
  const { main } = withRefs(t, { references: [
    entry("nofile-ref", { areas: ["*"], researched: today() }),
    entry("old-ref", { areas: ["*"], researched: daysAgo(181) }),
    entry("edge-ref", { areas: ["*"], researched: daysAgo(180) }),
    entry("lost-ref", { areas: ["Vanished area"], researched: today() }),
    entry("fine-ref", { areas: ["Alpha area"], researched: today() }),
  ] });
  for (const name of ["old-ref", "edge-ref", "lost-ref", "fine-ref"]) writeDoc(main, name, REFERENCE_DOC(name));
  assert.equal(run(main, ["story", "track", "add", "Alpha area", "--direction", "go"]).status, 0);
  const doctor = run(main, ["doctor"]).stdout;
  assert.match(doctor, /note:.*nofile-ref/);
  assert.match(doctor, /note:.*old-ref/);
  assert.match(doctor, /note:.*lost-ref/);
  assert.doesNotMatch(doctor, /note:.*edge-ref/);
  assert.doesNotMatch(doctor, /note:.*fine-ref/);
});

test("doctor notes: referenceMaxAgeDays moves the age line", (t) => {
  const { main } = withRefs(t, { referenceMaxAgeDays: 30, references: [entry("old-ref", { areas: ["*"], researched: daysAgo(31) }), entry("edge-ref", { areas: ["*"], researched: daysAgo(30) })] });
  writeDoc(main, "old-ref", REFERENCE_DOC("old-ref"));
  writeDoc(main, "edge-ref", REFERENCE_DOC("edge-ref"));
  const doctor = run(main, ["doctor"]).stdout;
  assert.match(doctor, /note:.*old-ref/);
  assert.doesNotMatch(doctor, /note:.*edge-ref/);
});

test("config shapes: the three keys are checked, an absent key reads as empty and 180", () => {
  const { validateConfig, withDefaults } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  const ok = { trickster: "1.0.0", references: [entry("alpha-ref", { researched: "2026-01-01" })], referencesRejected: [{ name: "b", reason: "no", date: "2026-01-01" }], referenceMaxAgeDays: 90 };
  assert.deepEqual(validateConfig(ok), []);
  const defaults = withDefaults({ trickster: "1.0.0" });
  assert.deepEqual([defaults.references, defaults.referencesRejected, defaults.referenceMaxAgeDays], [[], [], 180]);
  const broken = (patch) => validateConfig({ trickster: "1.0.0", ...patch }).join("; ");
  assert.match(broken({ references: [entry("Bad Name")] }), /references\[0\]\.name/);
  assert.match(broken({ references: [entry("a".repeat(41))] }), /references\[0\]\.name/);
  assert.match(broken({ references: [entry("a", { link: "http://x.com" })] }), /references\[0\]\.link/);
  assert.match(broken({ references: [entry("a", { areas: [] })] }), /references\[0\]\.areas/);
  assert.match(broken({ references: [entry("a", { researched: "yesterday" })] }), /references\[0\]\.researched/);
  assert.match(broken({ references: [{ name: "a", link: "https://x.com", areas: ["*"] }] }), /references\[0\]\.researched/);
  assert.match(broken({ referencesRejected: [{ name: "a", reason: "x".repeat(201), date: "2026-01-01" }] }), /referencesRejected\[0\]\.reason/);
  assert.match(broken({ referencesRejected: [{ name: "a", reason: "no", date: "soon" }] }), /referencesRejected\[0\]\.date/);
  assert.match(broken({ referenceMaxAgeDays: 0 }), /referenceMaxAgeDays/);
  assert.match(broken({ referenceMaxAgeDays: 1.5 }), /referenceMaxAgeDays/);
});

test("agents: researcher.md holds the full frontmatter and the rules the spec names", () => {
  const text = read("agents", "researcher.md");
  const head = Object.fromEntries((/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] || "").split("\n").map((line) => /^(\w[\w-]*):\s*(.*)$/.exec(line)).filter(Boolean).map((one) => [one[1], one[2]]));
  assert.equal(head.name, "researcher");
  assert.match(head.description, /^Use (when|for|right|at)\b/);
  assert.deepEqual(head.tools.split(",").map((one) => one.trim()).sort(), ["Glob", "Grep", "Read", "WebFetch", "WebSearch", "Write"]);
  assert.equal(head.model, "sonnet");
  assert.equal(head.effort, "low");
  assert.ok(head.color);
  assert.ok(text.split("\n").length <= 40);
  assert.match(text, /agent-traps/);
  assert.match(text, /\[DOC\].*\[MKT\].*\[MEM\]/s);
  assert.match(text, /docs\/references\//);
});

// ---------- journey: use

test("use: a story reads the picks of its area and the \"*\" ones, never another area's", (t) => {
  const { main } = withRefs(t, { references: [entry("alpha-ref", { areas: ["Alpha area"] }), entry("beta-ref", { areas: ["Beta area"] }), entry("star-ref", { areas: ["*"] })] });
  assert.equal(run(main, ["story", "add", "In alpha", "--kind", "feature"]).status, 0);
  assert.equal(run(main, ["story", "track", "add", "Alpha area", "--direction", "go", "1"]).status, 0);
  assert.equal(run(main, ["story", "track", "add", "Beta area", "--direction", "go"]).status, 0);
  const byArea = refs(main, ["list", "--area", "Alpha area"]);
  assert.equal(byArea.status, 0, byArea.stderr);
  assert.match(byArea.stdout, /alpha-ref/);
  assert.match(byArea.stdout, /star-ref/);
  assert.doesNotMatch(byArea.stdout, /beta-ref/);
  const byStory = refs(main, ["list", "--story", "1"]);
  assert.equal(byStory.status, 0, byStory.stderr);
  assert.match(byStory.stdout, /alpha-ref/);
  assert.match(byStory.stdout, /star-ref/);
  assert.doesNotMatch(byStory.stdout, /beta-ref/);
  const none = refs(main, ["list", "--area", "Nowhere area"]);
  assert.match(none.stdout, /star-ref/);
  assert.doesNotMatch(none.stdout, /alpha-ref|beta-ref/);
});

test("#1492 A: use: spec start (feature-build) lists the area's picks and offers suggestions inside the round; reuse-first and card-reviewer read them", () => {
  const build = read("skills", "feature-build", "SKILL.md");
  const step1 = build.slice(build.indexOf("\n1. **"), build.indexOf("2. **Branch**"));
  assert.match(step1, /trickster references list/);
  assert.match(step1, /suggest/i);
  assert.match(step1.replace(/\s+/g, " "), /references[^.]{0,160}(line of|inside|in) the (one )?round|round[^.]{0,160}references/i, "the offer is one line of the round");
  assert.doesNotMatch(step1, /before the first question/i);
  assert.match(step1, /past (their|its) research|referenceMaxAgeDays|older/i);
  assert.match(read("skills", "reuse-first", "SKILL.md"), /trickster references list/);
  const reviewer = read("agents", "card-reviewer.md");
  assert.match(reviewer, /from <name>/);
  assert.match(reviewer, /trickster references list|docs\/references/);
});

test("use: the skill `references` exists (list, suggest, add, research again, drop) and every command it names exists", () => {
  const text = read("skills", "references", "SKILL.md");
  assert.match(text, /^---\nname: references\ndescription: Use (when|before|at|whenever)\b/);
  for (const word of ["list", "suggest", "add", "reject", "researched", "drop", "trickster:researcher"]) assert.match(text, new RegExp(word));
  assert.ok(text.split("\n").length <= 90);
  assert.match(require("node:child_process").spawnSync(process.execPath, [CLI, "--help"], { encoding: "utf8" }).stdout, /references/, "the usage lists the command");
});
