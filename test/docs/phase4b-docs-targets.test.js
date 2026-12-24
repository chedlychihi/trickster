// early: checks every documentation target
// Split of phase4b-docs.test.js (#634, 260-line limit): phase4b-docs-targets.
// Phase 4b (docs/specs/trickster.md, Order 4): the core agents, skills and process rules as markdown, project-neutral.
// Each exists with its frontmatter, stays short, names no first-project word or personal path, and every trickster
// command, rule and skill it names exists; the playbooks are the mechanism with empty content; an override of a core
// agent or rule is listed by doctor (the Rules unit test, with the real core files).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const AGENTS = ["explore-cheap", "researcher", "spec-reviewer", "builder", "card-reviewer", "ci-fixer", "docs-checker", "pr-shipper", "retro", "test-writer", "tracker", "ux-reviewer", "prompt-reader", "security-reviewer", "qa-runner", "module-reviewer", "screens-checker"];
const SKILLS = ["checkup", "references", "session-end", "where", "windows-shell", "ci-failure", "docs-check", "feature-build", "hotfix", "orchestrate", "pr-format", "project-cleanup", "retro", "reuse-first", "ship-a-branch", "skills", "sync", "worktree", "codex", "setup", "update", "module-review", "ux-research", "assess"];
const RULES = ["lens-windows-process", "lens-performance", "feature-spec", "no-shortcuts", "agent-reports", "doc-templates", "team-playbook", "owner-playbook", "playbook-loop", "collaborating", "agent-traps", "workflow", "workflow-block", "test-quality", "story-writing", "web-design", "ux-references", "visual-templates", "screens", "component-sheet", "screen-drafting", "screen-building", "taste", "design-probe", "review-buckets"];
// Skills a core file may name that trickster does not ship: personal tools, suggested only (spec round 2)
const OPTIONAL_SKILLS = ["ui-ux-pro-max", "humanizer"];
const COMMANDS = ["--version", "references", "setup", "approve", "merge", "check", "story", "hook", "dashboard", "doctor", "update", "import", "rule", "codex", "worktree", "shot", "traps", "profile", "tests"];
const STORY = ["list", "clone", "add", "set", "show", "log", "done", "undo", "delete", "move", "step", "step-done", "step-undo", "task", "tick", "untick", "note", "note-answered", "picture", "merge", "fact", "watch", "pr-name", "release-import", "check", "learn", "lessons", "spec-ready"];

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

test("agent rules: ux-reviewer's runs (draft read, Improve, Keep, no Findings run (#1181); no 2-3 options, no taste ideas, #892); spec-reviewer's flag; 40 lines each", () => {
  const ux = read("agents", "ux-reviewer.md");
  assert.match(ux, /before the spec is final/i); assert.match(ux, /without a target/i);
  for (const phrase of ["Improve:", "Keep:"]) assert.ok(ux.includes(phrase), phrase);
  assert.doesNotMatch(ux, /Findings:/);
  assert.doesNotMatch(ux, /2-3 (target )?options/i); assert.doesNotMatch(ux, /-option-N\.png/);
  assert.doesNotMatch(ux, /taste ideas/i);
  assert.match(read("agents", "spec-reviewer.md"), /not buildable: no target/);
  for (const name of ["builder", "card-reviewer", "test-writer", "ux-reviewer", "spec-reviewer"]) {
    assert.ok(read("agents", `${name}.md`).split("\n").length <= 40, name);
  }
});

/**
 * Each spec in `dir` with a Pictures: line or a concrete pictures path and no confirmed Targets: its reason. Only the line's
 * form (#1252): pictures are not in git, and GitHub's checkout has no history to find an old one in
 */
function unconfirmed(dir, root) {
  const { readTargets, targetEntries } = require(path.join(ROOT, "scripts", "lib", "ui-targets.js"));
  return fs.readdirSync(dir).filter((name) => name.endsWith(".md")).flatMap((name) => {
    const text = fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n");
    if (!/^Pictures:/m.test(text) && !/docs\/specs\/pictures\/[\w.-]+\.png/.test(text)) return [];
    if (/^Targets: none\b/m.test(text)) return []; // #1252: it says it has no screen; a picture path in it is an example
    const entries = targetEntries(text);
    const reason = entries === undefined ? readTargets(text, root).reason // no Targets line: words only, or refused
      : !entries ? "no owner-confirmed Targets line" : entries.some((one) => !one.picture) && "no confirmed pictures in Targets line";
    return reason ? [`${name}: ${reason}`] : [];
  });
}

test("in-flight specs: a spec with pictures and no Targets line is caught; every real spec's Targets line has the form", (t) => {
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

test("feature-spec rule: the template is v3 with Touches (In flight row), Alternatives and non-goals, Design probe, Rollout, Contract and a required Reuse row filled before the Q&A", () => {
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /<!-- template: spec v4 -->/); // v4 adds Use cases and User journeys (#896), v3 Design probe (#675)
  for (const name of ["Touches", "Alternatives and non-goals", "Design probe", "Rollout", "Contract"]) assert.match(rule, new RegExp(`## ${name}`), name);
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

// ---------- the front door a friend meets (docs/specs/friends-release.md, journey front-door, #451)

test("front door: the problem form sets feedback and warns, before any field, that everyone can read it", { timeout: 120000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, ".github", "ISSUE_TEMPLATE", "problem.yml")), ".github/ISSUE_TEMPLATE/problem.yml");
  const form = read(".github", "ISSUE_TEMPLATE", "problem.yml").replace(/\r\n/g, "\n");
  for (const key of ["name", "description", "body"]) assert.match(form, new RegExp(`^${key}:`, "m"), `GitHub shows no form without ${key}`);
  assert.match(form, /^labels:\s*(?:\[\s*|\n\s*-\s*)?["']?feedback\b/m);
  const warning = form.search(/^(?!\s*#).*Everyone can read this\. Take out names, paths and secrets\./m);
  const field = form.search(/^\s*-\s*type:\s*(?:input|textarea)\b/m);
  assert.ok(warning > form.search(/^body:/m) && field > warning, "the warning is on the form, above its fields");
});

test("front door: README and onboarding name no private repository; the README installs #main first, #stable only once it exists", { timeout: 120000 }, () => {
  for (const file of [["README.md"], ["docs", "onboarding.md"]]) {
    assert.doesNotMatch(read(...file), /private\s+repository/i, file.join("/"));
    // #1212: friends install from main today; stable is named only in its own "once it exists" section
    assert.doesNotMatch(read(...file).replace(/^### The release, once it exists$[^]*?(?=^###? )/m, ""), /trickster#stable\b|`stable`/, file.join("/"));
  }
  const readme = read("README.md");
  const main = readme.indexOf("trickster#main --scope"), release = readme.indexOf("### The release, once it exists"), stable = readme.indexOf("trickster#stable --scope project");
  assert.ok(main > 0 && main < release && release < stable, "main first, then the release section with stable");
});

test("front door: each claude command of the README is alone in its own code block; .gitignore changes only after .trickster/ is deleted", () => {
  const text = read("README.md");
  const blocks = [...text.matchAll(/^ *```sh\n([^]*?)^ *```$/gm)].map((one) => one[1].trim());
  const commands = text.split("\n").map((line) => line.trim()).filter((line) => /^`?claude plugin /.test(line));
  assert.equal(commands.length, 6);
  for (const command of commands) assert.ok(blocks.includes(command), `not alone in a code block: ${command}`);
  const remove = text.slice(text.indexOf("### Stop or remove"));
  const deleted = remove.indexOf("delete `.trickster/`");
  assert.ok(deleted > 0 && deleted < remove.indexOf("`.gitignore`"), "stories stay ignored until they are deleted");
});
