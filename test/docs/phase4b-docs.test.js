// early: reads every agent, skill and rule
// Phase 4b (docs/specs/trickster.md, Order 4): the core agents, skills and process rules as markdown, project-neutral.
// Each exists with its frontmatter, stays short, names no first-project word or personal path, and every trickster
// command, rule and skill it names exists; the playbooks are the mechanism with empty content; an override of a core
// agent or rule is listed by doctor (the Rules unit test, with the real core files).
const test = require.main === module ? require("node:test") : () => {}; // #996: the mechanical step requires this file for `mechanical` only
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const AGENTS = ["explore-cheap", "researcher", "spec-reviewer", "builder", "card-reviewer", "ci-fixer", "docs-checker", "pr-shipper", "retro", "test-writer", "tracker", "ux-reviewer", "prompt-reader", "security-reviewer", "qa-runner", "module-reviewer", "screens-checker", "spec-writer"];
const SKILLS = ["checkup", "extend", "references", "session-end", "where", "ci-failure", "docs-check", "feature-build", "hotfix", "orchestrate", "pr-format", "project-cleanup", "retro", "reuse-first", "ship-a-branch", "sync", "worktree", "codex", "setup", "update", "ux-research", "assess", "regroup", "recap", "questions", "settings", "test-audit"];
const RULES = ["lens-windows-process", "lens-performance", "feature-spec", "no-shortcuts", "agent-reports", "doc-templates", "team-playbook", "owner-playbook", "playbook-loop", "playbook-homes", "collaborating", "agent-traps", "workflow", "workflow-block", "test-quality", "story-writing", "web-design", "ux-references", "visual-templates", "screens", "component-sheet", "screen-look", "screen-drafting", "screen-building", "taste", "design-probe", "review-buckets", "chat-messages", "colour-system", "motion-system"];
// Skills a core file may name that trickster does not ship: personal tools, suggested only (spec round 2)
const OPTIONAL_SKILLS = ["ui-ux-pro-max", "humanizer"];
const COMMANDS = ["map", "--version", "references", "setup", "approve", "lanes", "switch", "set", "unset", "settings", "merge", "check", "story", "hook", "dashboard", "doctor", "update", "import", "rule", "codex", "worktree", "shot", "traps", "profile", "work", "extend", "verdict", "tests", "next", "cleanup", "agents", "ship", "first-push", "init", "changes", "audit", "runs", "palette", "show", "tools"];
const STORY = ["list", "clone", "add", "set", "show", "log", "done", "undo", "delete", "move", "step", "step-done", "step-undo", "task", "tick", "untick", "note", "note-answered", "picture", "merge", "fact", "watch", "pr-name", "release-import", "check", "learn", "lessons", "status", "spec-ready", "drawings", "track", "look-shown", "refact", "sweep", "can-start", "points"];

// The first project's words and its owner's folders, spelled in pieces (test/unit/phase1-hooks.test.js does the same)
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


/** #996: a `trickster <verb>` in a changed markdown file that COMMANDS lacks: [{ file, problem, fix }] (root: the project to read) */
function mechanical(root, files) {
  return files.filter((file) => file.endsWith(".md") && /^(agents|skills|rules|docs)\//.test(file) && fs.existsSync(path.join(root, file))).flatMap((file) => {
    const verbs = new Set([...fs.readFileSync(path.join(root, file), "utf8").matchAll(/`trickster ([a-z-]+)/g)].map((hit) => hit[1]));
    return [...verbs].filter((verb) => !COMMANDS.includes(verb)).map((verb) => ({ file, problem: `${file}: trickster ${verb} is not a known command`, fix: `add "${verb}" to COMMANDS in test/docs/phase4b-docs.test.js` }));
  });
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

test("the core skills: each SKILL.md with its name; a 'Use when' description, in the menu a short first sentence; every file of a skill 90 lines at most", () => {
  for (const name of SKILLS) {
    const head = frontmatter(read("skills", name, "SKILL.md"));
    assert.equal(head.name, name);
    // #1190: a command of the menu says first, in a short sentence, what it does; the exact eight: short-menu.test.js
    assert.match(head.description, head["user-invocable"] === "false" ? /^Use (when|before|at|whenever)\b/ : /^(?!Use )[^.]{1,59}\./, name);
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

// story #992 (owner 17-12): an agent that stops while it waits for CI wakes the main conversation with no news
test("agent traps: wait for CI in the foreground and report once, never stop to wait", () => {
  const trap = read("rules", "agent-traps.md").split(/\n(?=- )/).find((one) => /`waiting stop`/.test(one)) || "";
  assert.match(trap, /gh pr checks <n> --watch[^]*foreground[^]*report once/);
});

// story #324, then #1090 (docs/specs/title-first.md, Behaviour 3): how stories and pull requests are named to the user
test("the workflow block and the chat messages rule give the form table, title first", () => {
  for (const name of ["workflow-block", "chat-messages"]) {
    const text = read("rules", `${name}.md`);
    assert.match(text, /^\|.*\(#(<\w+>|\d+)\).*\|$/m, `${name}: a table row shows the title, then the story number`);
    assert.match(text, /^\|.*\(PR (<\w+>|\d+)\).*\|$/m, `${name}: a table row shows the title, then the PR number`);
    assert.doesNotMatch(text, /#(<id>|\d+) \([<a-z]/, `${name}: no number-first form`);
  }
});

test("agents, skills and rules carry no first-project word and no personal path", () => {
  for (const file of coreFiles()) {
    // the product's own repository address is no first-project word (#1172 value 18)
    const text = fs.readFileSync(file, "utf8").replaceAll(`github.com/${require(path.join(ROOT, "hooks", "pinned.js")).OWNER}/trickster`, "");
    assert.doesNotMatch(text, FIRST_PROJECT, path.relative(ROOT, file));
    assert.doesNotMatch(text, PERSONAL, path.relative(ROOT, file));
  }
});

// #1001: the verb that records a refused fact line again is told to the main conversation, so a core text names it
test("a core text names `trickster story refact` and the story CLI knows the verb", { timeout: 60000 }, () => {
  assert.ok(coreFiles().some((file) => /`trickster story refact\b/.test(fs.readFileSync(file, "utf8"))), "no agent, skill or rule names trickster story refact");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "refact"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 30000 });
  assert.doesNotMatch(run.stderr, /unknown command/);
});

test("every trickster command, story command, rule and skill the markdown names exists", () => {
  const story = [...STORY, "line", "move", ...require(path.join(ROOT, "scripts", "story", "cli-more.js")).COMMANDS, ...require(path.join(ROOT, "scripts", "story", "cli-cards.js")).COMMANDS, ...require(path.join(ROOT, "scripts", "story", "cli-inbox.js")).COMMANDS];
  const { resolve } = require(path.join(ROOT, "scripts", "lib", "overrides.js"));
  assert.deepEqual(mechanical(ROOT, coreFiles().map((file) => path.relative(ROOT, file).replace(/\\/g, "/"))), []);
  for (const file of coreFiles()) {
    const where = path.relative(ROOT, file);
    const text = fs.readFileSync(file, "utf8");
    for (const [, command, sub] of text.matchAll(/`trickster ([a-z-]+)(?: ([a-z-]+))?/g)) {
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
  const builder = read("agents", "builder.md");
  for (const status of STATUSES) assert.match(builder, new RegExp(`(^|[^A-Z_])${status}([^A-Z_]|$)`), status);
  assert.match(builder, /PARTIAL: DONE_WITH_CONCERNS, NEEDS_CONTEXT: BLOCKED/, "the report words that are no hand-off status are mapped to one (#830)");
  assert.match(builder, /<handoff-dir>\/<id>-pr-body\.md/);
  const { main } = project(t);
  const rules = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "card", "rules", "builder"], { cwd: main, encoding: "utf8", windowsHide: true }).stdout;
  const folder = require(path.join(ROOT, "scripts", "story", "handoff-folder.js")).handoffDir(main, require(path.join(ROOT, "scripts", "lib", "config.js")).loadConfig(main));
  assert.ok(rules.replace(/\\/g, "/").includes(`${folder.replace(/\\/g, "/")}/<id>-pr-body.md`), "the card's rules resolve the same profile PR-body folder as builder.md (#873)");
  assert.match(read("skills", "orchestrate", "job-card.md"), /git worktree add \{\{wt\}\} <branch>/);
  assert.doesNotMatch(read("skills", "hotfix", "SKILL.md"), /--base <live>`\)/, "the ship script's --base comes in phase 5");
});

test("first check green (#1282): whole-project tests carry `early:`, and a pull request opens green, never by hand around the ship", () => {
  assert.match(read("rules", "test-quality.md"), /`early:`/);
  assert.match(read("skills", "ship-a-branch", "SKILL.md"), /opens green|draft until [^.]*green/i);
  assert.match(read("skills", "ci-failure", "SKILL.md"), /`early:`/);
});

module.exports = { mechanical };
