// Phase 4b (docs/specs/trickster.md, Order 4): the core agents, skills and process rules as markdown, project-neutral.
// Each exists with its frontmatter, stays short, names no first-project word or personal path, and every trickster
// command, rule and skill it names exists; the playbooks are the mechanism with empty content; an override of a core
// agent or rule is listed by doctor (the Rules unit test, with the real core files).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("./helpers/project");

const AGENTS = ["explore-cheap", "researcher", "spec-reviewer", "builder", "card-reviewer", "ci-fixer", "docs-checker", "pr-shipper", "retro", "test-writer", "tracker", "ux-reviewer", "prompt-reader", "security-reviewer", "isolation-reviewer", "qa-runner", "module-reviewer", "screens-checker"];
const SKILLS = ["checkup", "references", "session-end", "triage", "where", "windows-shell", "ci-failure", "docs-check", "feature-build", "hotfix", "orchestrate", "pr-format", "project-cleanup", "retro", "reuse-first", "ship-a-branch", "skills", "sync", "worktree", "codex", "setup", "update", "module-review", "ux-research"];
const RULES = ["lens-windows-process", "lens-performance", "feature-spec", "no-shortcuts", "agent-reports", "doc-templates", "team-playbook", "owner-playbook", "playbook-loop", "collaborating", "agent-traps", "workflow", "workflow-block", "test-quality", "story-writing", "web-design", "ux-references", "visual-templates", "screens", "taste"];
// Skills a core file may name that trickster does not ship: personal tools, suggested only (spec round 2)
const OPTIONAL_SKILLS = ["ui-ux-pro-max", "humanizer"];
const COMMANDS = ["--version", "references", "setup", "approve", "merge", "check", "story", "hook", "dashboard", "doctor", "update", "import", "rule", "codex", "shot", "traps"];
const STORY = ["list", "clone", "add", "set", "show", "log", "done", "undo", "delete", "move", "step", "step-done", "step-undo", "task", "tick", "untick", "note", "note-answered", "picture", "merge", "fact", "watch", "pr-name", "release-import", "check", "learn"];

// The first project's words and its owner's folders, spelled in pieces (test/phase1-hooks.test.js does the same)
const FIRST_PROJECT = new RegExp([["\\bg", "ng\\b"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"], ["\\bb", "ot\\b"], ["\\bw", "ow\\b"],
  ["war", "craft"], ["todos", "\\.js"], ["chi", "hi"], ["\\bmyth", "ic"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL = /[A-Za-z]:[\\/]+Users[\\/]+\w|\/home\/\w|\bDesk[t]op\b/;

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const frontmatter = (text) => Object.fromEntries((/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] || "").split("\n").map((line) => /^(\w[\w-]*):\s*(.*)$/.exec(line)).filter(Boolean).map((one) => [one[1], one[2].replace(/^"|"$/g, "")]));
function coreFiles() {
  const files = [];
  const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) (entry.isDirectory() ? walk : (full) => files.push(full))(path.join(dir, entry.name)); };
  for (const part of ["agents", "skills", "rules"]) walk(path.join(ROOT, part));
  return files.filter((file) => file.endsWith(".md"));
}

test("the core agents: each with its name, a 'Use when' description, its tools and model; 40 lines at most", () => {
  for (const name of AGENTS) {
    const text = read("agents", `${name}.md`);
    const head = frontmatter(text);
    assert.equal(head.name, name);
    assert.match(head.description, /^Use (when|for|right|at)\b/, name);
    assert.ok(head.tools && head.model, `${name}: tools and model`);
    assert.ok(text.split("\n").length <= 40, `${name}: ${text.split("\n").length} lines`);
  }
  assert.deepEqual(fs.readdirSync(path.join(ROOT, "agents")).sort(), AGENTS.map((name) => `${name}.md`).sort());
});

test("the core skills: each SKILL.md with its name and a 'Use when' description; every file of a skill 90 lines at most", () => {
  for (const name of SKILLS) {
    const head = frontmatter(read("skills", name, "SKILL.md"));
    assert.equal(head.name, name);
    assert.match(head.description, /^Use (when|before|at|whenever)\b/, name);
    for (const file of fs.readdirSync(path.join(ROOT, "skills", name))) {
      const lines = read("skills", name, file).split("\n").length;
      assert.ok(lines <= 90, `skills/${name}/${file}: ${lines} lines`);
    }
  }
  assert.deepEqual(fs.readdirSync(path.join(ROOT, "skills")).sort(), [...SKILLS].sort());
});

test("the process rules exist, one heading each; the playbooks are the mechanism with empty content", () => {
  for (const name of RULES) assert.match(read("rules", `${name}.md`), /^# \S/, name);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, "rules")).sort(), RULES.map((name) => `${name}.md`).sort());
  for (const name of ["team-playbook", "owner-playbook"]) {
    const text = read("rules", `${name}.md`);
    assert.doesNotMatch(text, /^\s*[-*] /m, `${name}: no rule lines in the core (each project fills its own)`);
    assert.match(text, /playbook\.(team|owner)/, `${name} names its config key`);
  }
});

test("agent traps name each command auto mode sends to the user with its prompt-free alternative (story #295)", () => {
  const traps = read("rules", "agent-traps.md").split(/\n(?=- )/);
  const trap = (pattern) => traps.find((one) => pattern.test(one)) || "";
  const alternatives = [[/git reset --hard origin\/<b>/, /git merge origin\/<b>/], [/scratch merge/i, /PR branch/], [/CPU affinity/i, /CPU-cap starter[^]*?\byet\b/]];
  for (const [command, alternative] of alternatives) {
    assert.match(trap(command), /\(prompts\)/, `${command}: a trap marked (prompts)`);
    assert.match(trap(command), alternative, `${command}: its alternative`);
    assert.match(trap(command), /shell-traps/, `${command}: names the hook that prints it`);
  }
});

// story #323's trap lines (29-11), project-neutral: no helper name or test folder of this repository
test("agent traps: a dead pid no process can hold; a load-timing fix covers every spawn of the same hook or probe", () => {
  const traps = read("rules", "agent-traps.md").split(/\n(?=- )/);
  const trap = (pattern) => traps.find((one) => pattern.test(one)) || "";
  assert.match(trap(/`dead pid`/), /a pid no process can hold[^]*never an exited child's pid/);
  assert.doesNotMatch(trap(/`dead pid`/), /deadPid|board3/, "no helper of this repository's own tests");
  assert.match(trap(/`load fix`/), /every test spawn of the same hook or probe \(grep the tests\)[^]*same gap elsewhere[^]*must-fix in that PR/);
});

// story #324 (owner 28-11): how stories and pull requests are named to the user
test("the workflow block names a story #<id> (<short title>) and a pull request PR #<n>", () => {
  assert.match(read("rules", "workflow-block.md"), /`#<id> \(<short title>\)`[^\n]*`PR #<n>`/);
});

test("agents, skills and rules carry no first-project word and no personal path", () => {
  for (const file of coreFiles()) {
    const text = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(text, FIRST_PROJECT, path.relative(ROOT, file));
    assert.doesNotMatch(text, PERSONAL, path.relative(ROOT, file));
  }
});

test("every trickster command, story command, rule and skill the markdown names exists", () => {
  const story = [...STORY, ...require(path.join(ROOT, "scripts", "story", "cli-more.js")).COMMANDS, ...require(path.join(ROOT, "scripts", "story", "cli-cards.js")).COMMANDS, ...require(path.join(ROOT, "scripts", "story", "cli-inbox.js")).COMMANDS];
  const { resolve } = require(path.join(ROOT, "scripts", "lib", "overrides.js"));
  for (const file of coreFiles()) {
    const where = path.relative(ROOT, file);
    const text = fs.readFileSync(file, "utf8");
    for (const [, command, sub] of text.matchAll(/`trickster ([a-z-]+)(?: ([a-z-]+))?/g)) {
      assert.ok(COMMANDS.includes(command), `${where}: trickster ${command}`);
      if (command === "story" && sub) assert.ok(story.includes(sub), `${where}: trickster story ${sub}`);
    }
    for (const [, kind, name] of text.matchAll(/trickster rule (agent|skill|rule):([\w./-]+)/g)) assert.ok(resolve(ROOT, { extensions: [] }, kind, name), `${where}: trickster rule ${kind}:${name}`);
    for (const [, name] of text.matchAll(/\b[Ss]kills? `([\w-]+)`/g)) assert.ok(SKILLS.includes(name) || OPTIONAL_SKILLS.includes(name), `${where}: skill ${name}`);
    for (const [, name] of text.matchAll(/\b[Rr]ules? `([\w-]+)`/g)) assert.ok(RULES.includes(name), `${where}: rule ${name}`);
  }
});

test("overrides with the real core: a project agent and rule win, doctor lists each with the core version", (t) => {
  const config = minimalConfig({ extensions: [
    { kind: "override", replaces: "agent:builder", file: ".claude/agents/builder.md" },
    { kind: "override", replaces: "rule:no-shortcuts", file: "docs/rules/no-shortcuts.md" },
  ] });
  const { main } = project(t, { config });
  for (const file of [".claude/agents/builder.md", "docs/rules/no-shortcuts.md"]) {
    fs.mkdirSync(path.dirname(path.join(main, file)), { recursive: true });
    fs.writeFileSync(path.join(main, file), "Ours.\n");
  }
  const run = (args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: main, encoding: "utf8", windowsHide: true });
  const doctor = run(["doctor"]).stdout;
  assert.match(doctor, new RegExp(`override agent:builder: \\.claude/agents/builder\\.md replaces trickster ${PIN.replace(/\./g, "\\.")} agents/builder\\.md \\(sha256 [0-9a-f]{12}\\)`));
  assert.match(doctor, /override rule:no-shortcuts: docs\/rules\/no-shortcuts\.md replaces trickster .* rules\/no-shortcuts\.md/);
  assert.doesNotMatch(doctor, /override .* refused/);
  assert.equal(run(["rule", "rule:no-shortcuts"]).stdout.trim(), "Ours.");
  assert.match(run(["rule", "agent:tracker"]).stdout, /name: tracker/);
});

test("review: the builder's statuses are the hand-off's; one PR-body path; the worktree of an existing branch; no unbuilt flag", (t) => {
  const { STATUSES } = require(path.join(ROOT, "scripts", "story", "handoffs.js"));
  for (const file of coreFiles()) assert.doesNotMatch(fs.readFileSync(file, "utf8"), /NEEDS_CONTEXT/, `${path.relative(ROOT, file)}: not a hand-off status (${STATUSES.join(", ")})`);
  const builder = read("agents", "builder.md");
  for (const status of STATUSES) assert.match(builder, new RegExp(`(^|[^A-Z_])${status}([^A-Z_]|$)`), status);
  assert.match(builder, /<scratchpad>\/handoff\/<id>-pr-body\.md/);
  const { main } = project(t);
  const rules = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "card", "rules", "builder"], { cwd: main, encoding: "utf8", windowsHide: true }).stdout;
  assert.match(rules, /<scratchpad>\/handoff\/<id>-pr-body\.md/, "the card's rules name the same PR-body file as builder.md");
  assert.match(read("skills", "orchestrate", "job-card.md"), /git worktree add \{\{wt\}\} <branch>/);
  assert.doesNotMatch(read("skills", "hotfix", "SKILL.md"), /--base <live>`\)/, "the ship script's --base comes in phase 5");
});

// ---------- target compare (docs/specs/target-compare.md, story #24)

const REFUSAL = /screen change without an owner-confirmed target picture/;
const PROPERTIES = [/glyph/i, /colou?r/i, /size/i, /row layout/i];

test("compare first: the Chain line names it before the spec-reviewer; feature-spec names the round and ## Compare list", () => {
  // the Chain line is gone since #438 (the brief prints it): notice.md names the compare-first round next to the spec-reviewer
  const notice = read("skills", "orchestrate", "notice.md").replace(/\s+/g, " ");
  assert.doesNotMatch(notice, /- Chain:/);
  assert.match(notice, /`trickster:spec-reviewer`[^.]*compare-first/i);
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /compare first/i); assert.match(rule, /## Compare list/);
  assert.match(rule, /^Targets: /m, "the template has the Targets: line");
  assert.match(read("skills", "orchestrate", "list.md"), /compare.first/i);
  assert.match(read("skills", "orchestrate", "job-card.md"), /## Compare list/);
});

test("visual-only values: test-writer and builder say screenshot-checked against the target, not unit-tested", () => {
  for (const name of ["test-writer", "builder"]) {
    assert.match(read("agents", `${name}.md`), /visual-only[^]*?screenshot/i, name);
  }
});

test("agent rules: the refusal, 'Matches the targets' with the four properties, the picture fallback, the live preview", () => {
  for (const name of ["builder", "test-writer"]) assert.match(read("agents", `${name}.md`), REFUSAL, name);
  for (const name of ["builder", "card-reviewer"]) {
    const text = read("agents", `${name}.md`);
    assert.match(text, /Matches the targets/, name);
    for (const property of PROPERTIES) assert.match(text, property, `${name}: ${property}`);
  }
  const builder = read("agents", "builder.md");
  assert.match(builder, /answers?, else the picture|does not answer[^]*?picture/i, "a silent reference falls back to the picture");
  assert.match(builder, /never BLOCKED/i);
  assert.match(builder, /live preview/i); assert.match(builder, /free port/i);
  assert.match(builder, /dashboard port/i); assert.match(builder, /--restart/);
  assert.match(builder, /30 minutes/); assert.match(builder, /story step/i);
});

test("agent rules: ux-reviewer's early target options and taste only after; spec-reviewer's flag; 40 lines each", () => {
  const ux = read("agents", "ux-reviewer.md");
  assert.match(ux, /before the spec is final/i); assert.match(ux, /without a target/i);
  assert.match(ux, /2-3/); assert.match(ux, /-option-N\.png/); assert.match(ux, /3-5 references/);
  assert.match(ux, /taste ideas only/i);
  assert.match(read("agents", "spec-reviewer.md"), /not buildable: no target/);
  for (const name of ["builder", "card-reviewer", "test-writer", "ux-reviewer", "spec-reviewer"]) {
    assert.ok(read("agents", `${name}.md`).split("\n").length <= 40, name);
  }
});

/** Each spec in `dir` with a Pictures: line or a concrete pictures path and no confirmed Targets: its reason */
function unconfirmed(dir, root) {
  const { readTargets } = require(path.join(ROOT, "scripts", "lib", "ui-targets.js"));
  return fs.readdirSync(dir).filter((name) => name.endsWith(".md")).flatMap((name) => {
    const text = fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n");
    if (!/^Pictures:/m.test(text) && !/docs\/specs\/pictures\/[\w.-]+\.png/.test(text)) return [];
    const { reason } = readTargets(text, root);
    return reason ? [`${name}: ${reason}`] : [];
  });
}

test("in-flight specs: a spec with pictures and no Targets line is caught; every real spec's Targets SHAs match", (t) => {
  const { dir } = project(t);
  const specs = path.join(dir, "specs");
  fs.mkdirSync(specs);
  fs.writeFileSync(path.join(specs, "board.md"), "# Board\n\nPictures: `docs/specs/pictures/board-1.png`\n");
  fs.writeFileSync(path.join(specs, "plain.md"), "# Plain\n\nNo screen.\n");
  const caught = unconfirmed(specs, dir);
  assert.equal(caught.length, 1); assert.match(caught[0], /^board\.md: .*no Targets line/);
  assert.deepEqual(unconfirmed(path.join(ROOT, "docs", "specs"), ROOT), []);
});

test("checks concept (#379): docs/checks.md has PR checks, the local gate and the release run; README and the spec link it; parity row done", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "docs", "checks.md")), "docs/checks.md");
  const headings = read("docs", "checks.md").split("\n").filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim());
  for (const heading of ["PR checks", "The local gate", "The release run"]) assert.ok(headings.includes(heading), heading);
  assert.ok(!headings.some((heading) => /nightly/i.test(heading)), "the nightly run is dropped");
  assert.match(read("README.md"), /\]\((?:\.\/)?docs\/checks\.md(?:#[\w-]+)?\)/);
  assert.match(read("docs", "specs", "trickster.md"), /\]\((?:\.\.\/)?checks\.md(?:#[\w-]+)?\)/);
  assert.match(read("docs", "parity.md"), /^\| Checks concept[^|]*\|[^|]*\| done [^|]*docs\/checks\.md/m);
});

test("README stays short (#424): at most 120 lines, build history lives in CHANGELOG.md", () => {
  assert.ok(read("README.md").split("\n").length <= 121, "README.md is over 120 lines");
  assert.ok(fs.existsSync(path.join(ROOT, "CHANGELOG.md")), "CHANGELOG.md");
});

// ---------- specs map what they touch (docs/specs/one-away-mode.md Part 2, values 9-15, and #444's Reuse decision)

test("feature-spec rule: the template is v2 with Touches (In flight row), Alternatives and non-goals, Rollout, Contract and a required Reuse row filled before the Q&A", () => {
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /<!-- template: spec v2 -->/);
  for (const name of ["Touches", "Alternatives and non-goals", "Rollout", "Contract"]) assert.match(rule, new RegExp(`## ${name}`), name);
  assert.match(rule, /In flight/);
  assert.match(rule, /Reuse[^\n]*required|required[^\n]*Reuse/i);
  assert.match(rule, /Reuse[^\n]*before the Q&A|before the Q&A[^\n]*Reuse/i);
});

test("spec-reviewer: re-runs the Touches greps, returns CHANGES on a missing row or an empty required section, refuses an unjustified new mechanism, checks fixes against current behaviour", () => {
  const text = read("agents", "spec-reviewer.md");
  assert.match(text, /CHANGES/);
  assert.match(text, /grep/i);
  assert.match(text, /Touches/);
  assert.match(text, /caller/i); assert.match(text, /old test/i); assert.match(text, /lane/i);
  assert.match(text, /Touches and Contract/);
  assert.match(text, /no existing one fits/i);
  assert.match(text, /current behaviou?r/i);
});

test("test-writer: the tests-first commit also updates every old test the Touches section lists; a removed feature's test becomes an 'is gone' check", () => {
  const text = read("agents", "test-writer.md");
  assert.match(text, /Touches/);
  assert.match(text, /old test/i);
  assert.match(text, /is gone/i);
});

test("builder: edits no old test but one the Touches section missed (named as a spec miss); runs every selected lane over its whole file list instead of 'Never run'", () => {
  const text = read("agents", "builder.md");
  assert.match(text, /spec miss/i);
  assert.match(text, /every lane/i);
  assert.match(text, /node --test/);
  assert.doesNotMatch(text, /Never run `trickster check`/);
});

test("orchestrate: the security spec pass of a risky route comes after the spec-reviewer and before the test-writer in the chain", () => {
  const notice = read("skills", "orchestrate", "notice.md");
  const chain = /- Risky chain:.*/.exec(notice)[0];
  const at = (name) => chain.indexOf(name);
  assert.ok(at("spec-reviewer") >= 0 && at("security-reviewer") > at("spec-reviewer") && at("security-reviewer") < at("test-writer"), chain);
});
