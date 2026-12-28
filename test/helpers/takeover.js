// Shared by the takeover journeys (#1212, docs/features/install-and-update.md): a made-up project with a grown workflow of its own, a
// bare repository as its "GitHub" origin (no network), a fake gh, and a plan file built from what `audit --json` found.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, DEV_CHANNEL, minimalConfig, projectTemplate, saveCopy, gitIn } = require("./project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const BRANCH = "chore/trickster-takeover";
const AT = "2026-12-23";

const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8");

// A program of the project: it leaves a line in <dir>/ran.log when anything starts it
const planted = (name) => `require("node:fs").appendFileSync(require("node:path").join(__dirname, ${JSON.stringify(name.includes("/") ? "../../../ran.log" : "../ran.log")}), ${JSON.stringify(`${name}\n`)});\n`;
const hook = (program) => ({ hooks: [{ type: "command", command: `node ${program}` }] });
const SETTINGS = {
  hooks: {
    PreToolUse: [{ matcher: "Bash", ...hook(".claude/hooks/block-main.js") }],
    PostToolUse: [{ matcher: "Edit", ...hook(".claude/hooks/format.js") }],
  },
};
const PLAN_MD = "# Plan\n\nWhat we want this winter.\n\n- [ ] export invoices\n- [ ] new login\n- keep the old colours\n";
const TODO_MD = "- [ ] refunds\n";
const FILES = {
  "CLAUDE.md": "# Shop\n\nThe shop sells bikes.\nPrices are in euro.\n",
  ".claude/agents/api-tester.md": "---\nname: api-tester\ndescription: tests the API\n---\nTest it.\n",
  ".claude/agents/code-reviewer.md": "---\nname: code-reviewer\ndescription: reviews code\n---\nReview it.\n",
  ".claude/skills/release-notes/SKILL.md": "---\nname: release-notes\ndescription: writes notes\n---\nWrite them.\n",
  ".claude/commands/old-sync.md": "Run scripts/gone.sh.\n",
  ".claude/settings.json": `${JSON.stringify(SETTINGS, null, 2)}\n`,
  ".claude/hooks/block-main.js": planted("x/y/block-main"),
  ".claude/hooks/format.js": planted("x/y/format"),
  ".mcp.json": JSON.stringify({ mcpServers: { "tickets-server": { command: "node" } } }),
  ".github/workflows/deploy.yml": "on: push\njobs: {}\n",
  "package.json": JSON.stringify({ name: "shop", scripts: { test: "node run-tests.js", prepare: "node scripts/prepare.js" } }, null, 2),
  "run-tests.js": "process.exit(0);\n",
  "scripts/prepare.js": planted("x/prepare"),
  "docs/plan.md": PLAN_MD,
  "TODO.md": TODO_MD,
  ".gitignore": "node_modules/\n.claude/settings.local.json\n",
};

const pull = (number, title, extra = {}) => ({ number, title, state: "OPEN", author: { login: "t" }, headRefName: `feature/pr-${number}`, headRefOid: "a".repeat(40),
  baseRefName: "main", isDraft: false, mergeable: "MERGEABLE", updatedAt: "2026-12-20T10:00:00Z", files: [{ path: "src/a.js" }], statusCheckRollup: [], ...extra });
const TEN = ["Invoice export", "New login", "Cart page", "Search", "Mail", "Stock", "Coupons", "Reports", "Profile", "Footer"].map((title, at) => pull(at + 1, title));

let template;
const dispose = () => template?.dispose();

/** The grown project on main, pushed; `files` adds or replaces files (null removes one) */
function grown(t, { files = {}, prs = TEN } = {}) {
  template ||= projectTemplate({ config: null });
  const p = template.copy(t);
  for (const [name, text] of Object.entries({ ...FILES, ...files })) if (text !== null) put(p.main, name, text);
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "the project's own workflow");
  p.remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "clone", "-q", "--bare", p.main, p.remote);
  p.git("remote", "add", "origin", p.remote); // a local path counts as GitHub only with TRICKSTER_TEST_ORIGIN (repo-state.js)
  p.git("fetch", "-q", "origin");
  p.git("remote", "set-head", "origin", "main");
  p.ghFile = path.join(p.dir, "github.json");
  p.prs = (list) => fs.writeFileSync(p.ghFile, JSON.stringify(list));
  p.prs(prs);
  p.env = (extra = {}) => ({ ...process.env, TRICKSTER_GH: GH, FAKE_GH_FILE: p.ghFile, GH_CONFIG_DIR: path.join(p.dir, "gh"), GH_TOKEN: "", GITHUB_TOKEN: "",
    CLAUDE_PROJECT_DIR: p.main, TRICKSTER_TEST_ORIGIN: "1", ...extra });
  p.cli = (args, extra) => {
    const run = spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: p.env(extra) });
    return { status: run.status, stdout: run.stdout || "", text: `${run.stdout}\n${run.stderr}` };
  };
  p.audit = (...args) => p.cli(["audit", ...args]);
  return p;
}

/** The parts `audit --json` found: every object with a string id */
function parts(p) {
  const run = p.audit("--json");
  let parsed = null;
  try { parsed = JSON.parse(run.stdout); } catch { /* asserted below */ }
  assert.ok(parsed, `audit --json printed no JSON: ${run.text}`);
  const found = [];
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.id === "string") found.push(value);
    Object.values(value).forEach(walk);
  };
  walk(parsed);
  assert.ok(found.length, "audit --json names no part with an id");
  return found;
}
const partOf = (list, name) => {
  const one = list.find((part) => (name.startsWith("pr:") ? part.id === name : part.id.includes(name)));
  assert.ok(one, `no part for ${name} in: ${list.map((part) => part.id).join(", ")}`);
  return one;
};

/** A plan file with a row for every part; `rows` overrides by name (part of the id, or pr:<n>) */
function planFor(p, found, rows = {}, extra = {}) {
  const chosen = new Map(Object.entries(rows).map(([name, row]) => [partOf(found, name).id, row]));
  return { at: AT, base: gitIn(p.main, "rev-parse", "HEAD").trim(), items: [], broken: [], ...extra,
    parts: found.map(({ id, sha }) => ({ id, sha, do: id.startsWith("pr:") ? "leave" : "keep", why: "in doubt", ...chosen.get(id) })) };
}

// every line of text of the two plan files, each with a story to make or a reason
const items = () => [
  { file: "docs/plan.md", lines: "1-3", left: "explanation" },
  { file: "docs/plan.md", lines: "5-5", title: "export invoices" },
  { file: "docs/plan.md", lines: "6-6", title: "new login" },
  { file: "docs/plan.md", lines: "7-7", left: "a taste, no task" },
  { file: "TODO.md", lines: "1-1", title: "refunds" },
];
const ROWS = {
  "code-reviewer": { do: "replace", to: "card-reviewer", why: "card-reviewer does it" },
  "old-sync": { do: "retire", why: "it calls scripts/gone.sh, which is gone" },
  "block-main": { do: "replace", to: "git-guard", why: "trickster refuses both its cases" },
  "docs/plan.md": { do: "turn into", to: "stories", why: "its lines are items" },
  "TODO.md": { do: "turn into", to: "stories", why: "its lines are items" },
  "pr:1": { do: "finish first", why: "green, the user's" },
};

/** The takeover branch with trickster set up, one lane and the plan file (the rows not yet done) */
function startBranch(p, rows = ROWS) {
  const found = parts(p);
  const plan = planFor(p, found, rows, { items: items() });
  p.git("switch", "-q", "-c", BRANCH, "origin/main");
  const lane = { name: "unit", command: "node run-tests.js", files: ["src/**", "run-tests.js"] };
  put(p.main, "trickster.config.json", minimalConfig({ ...DEV_CHANNEL, branches: { base: "main", live: "main" }, lanes: [lane] }));
  put(p.main, ".gitignore", `${FILES[".gitignore"]}.trickster/\n`);
  put(p.main, ".claude/settings.json", `${JSON.stringify({ ...SETTINGS, enabledPlugins: { "trickster@trickster": true } }, null, 2)}\n`);
  p.plan = plan;
  p.savePlan = () => put(p.main, ".trickster-baselines/takeover.json", `${JSON.stringify(p.plan, null, 2)}\n`);
  p.savePlan();
  return p;
}
function commitAll(p, message) {
  p.git("add", "-A");
  p.git("commit", "-q", "--allow-empty", "-m", message);
}

/** The stories the plan's items name, made as `--stories` would leave them */
function makeStories(p) {
  assert.equal(p.cli(["story", "clone", "a"]).status, 0);
  const store = require("../../scripts/story/store").openStore(p.main);
  for (const item of p.plan.items.filter((one) => one.title)) {
    let id;
    store.change((list) => {
      const added = require("../../scripts/story/stories").addStory(list, { title: item.title, stage: "inbox" });
      id = added.item.id;
      return added;
    });
    item.story = `a-${id}`;
  }
  p.savePlan();
}

/** Applies every row of ROWS, approves the lane and runs it: the branch as the user would merge it */
function applyRows(p) {
  p.git("rm", "-q", ".claude/agents/code-reviewer.md", ".claude/commands/old-sync.md", "docs/plan.md", "TODO.md");
  const settings = JSON.parse(read(p.main, ".claude/settings.json"));
  delete settings.hooks.PreToolUse;
  put(p.main, ".claude/settings.json", `${JSON.stringify(settings, null, 2)}\n`);
  p.prs(TEN.map((one) => (one.number === 1 ? { ...one, state: "MERGED", mergedAt: "2026-12-23T08:00:00Z" } : one)));
}
async function setUp(p) {
  saveCopy(p.main);
  await require("../../scripts/lib/git-hooks").installGitHooks(p.main, { out: () => {} });
}
function prove(p) {
  commitAll(p, "take over");
  for (const args of [["approve", "--all"], ["check", "--all", "--no-post"]]) {
    const run = p.cli(args);
    assert.equal(run.status, 0, `fixture: ${args.join(" ")}: ${run.text}`);
  }
}

module.exports = { AT, BRANCH, PLAN_MD, FILES, TEN, ROWS, pull, put, read, grown, dispose, parts, partOf, planFor, items, startBranch, commitAll, makeStories, applyRows, setUp, prove };
