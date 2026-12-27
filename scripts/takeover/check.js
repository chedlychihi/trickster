// `trickster audit --check` (#1212, value 9): the proof of a take over, one line per open point, exit 1 while one is open.
// Fails closed: what cannot be read is open. Tests: test/install/takeover.test.js, takeover-back.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../install/repo-state");
const { loadConfig, withDefaults, CONFIG_FILE } = require("../lib/config");
const { trustDir, stateDir } = require("../lib/main-checkout");
const { survey, bare, isAside, isTestFile, configParts, localGitHooks, hooksOf, tracked, read, parse, clean, SETTINGS, PLAN_FILE } = require("./survey");
const { load, render, code, uncovered } = require("./plan");
const { remote, prStates, mainBranch } = require("./remote");

const PATH_KINDS = ["agent", "skill", "command", "rules", "plan", "ci", "githooks"];
const STRICT = /^(\.claude\/(settings\.json|settings\.local\.json|agents\/|skills\/|commands\/)|\.mcp\.json$|package\.json$|\.github\/workflows\/|trickster\.config\.json$|\.husky\/|lefthook\.yml$|\.pre-commit-config\.yaml$)|(^|\/)(CLAUDE|AGENTS)\.md$/;
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What the branch must show: { base (a file at the merge base), changed (path → A, M or D) } */
function against(top, main) {
  git(top, ["fetch", "--quiet", "origin"]);
  const found = git(top, ["merge-base", "HEAD", `origin/${main}`]);
  const from = found.status === 0 ? found.stdout.trim() : main;
  const diff = git(top, ["diff", "--name-status", "--no-renames", "-z", from, "--"]);
  if (diff.status !== 0) throw new Error(`cannot compare with ${main}: fetch origin first`);
  const fields = diff.stdout.split("\0").filter(Boolean), changed = new Map();
  for (let at = 0; at < fields.length; at += 2) changed.set(fields[at + 1], fields[at][0]);
  return { changed, base: (file) => { const run = git(top, ["show", `${from}:${file}`]); return run.status === 0 ? run.stdout.replace(/\r\n/g, "\n") : null; } };
}

/** A part trickster has, or a file the facts went to */
function exists(top, to) {
  const root = path.join(__dirname, "..", "..");
  const names = ["agents", "skills", "rules", "scripts", "scripts/hooks"].flatMap((dir) => fs.readdirSync(path.join(root, dir)).map((name) => name.replace(/\.(md|js)$/, "")));
  return Boolean(to) && (names.includes(String(to)) || tracked(top).includes(String(to)));
}

/** Why one row is not done yet, or null */
function openRow(top, row, ctx) {
  const [kind, ...tail] = String(row.id).split(":");
  const rest = tail.join(":"), isPath = PATH_KINDS.includes(kind) && rest !== "prepare";
  const now = ctx.parts.get(row.id), there = isPath ? fs.existsSync(path.resolve(top, rest)) : Boolean(now);
  if (["keep", "yours", "leave"].includes(row.do)) {
    if (kind === "pr" || kind === "issue") return null;
    if (isPath) return rest !== "CLAUDE.md" && (ctx.changed.has(rest) || !there) ? `${row.do}, but changed or gone` : null;
    if (kind === "hook" && now?.script && ctx.changed.has(now.script)) return `${row.do}, but its script ${now.script} changed or is gone`;
    return now?.sha === row.sha ? null : `${row.do}, but changed or gone`;
  }
  if (row.do === "retire") return there ? "still there" : null;
  if (row.do === "replace") return there ? "still there" : exists(top, row.to) ? null : "\"to\" names no trickster part and no file";
  if (row.do === "finish first") {
    const state = ctx.states?.get(Number(rest));
    return !ctx.states || !state ? "not checked: GitHub could not be read" : state === "OPEN" ? `PR #${rest} is still open` : null;
  }
  if (row.do !== "turn into") return "unknown \"do\"";
  if (["agent", "skill", "command"].includes(kind)) {
    const result = require("../extend/cli").check(top, path.posix.basename(rest.replace(/\/SKILL\.md$/, ""), ".md"));
    return result.found.length && !result.faults.length ? null : "extend check does not pass";
  }
  if (kind === "plan") return there ? "the file is still there: its lines become stories, then it goes" : null; // the lines: openLines
  if (kind === "pr" || kind === "issue") return ctx.hasStory(row.story) ? null : "no story yet: trickster audit --stories";
  if (kind === "check") return ctx.lanes.some((lane) => lane.name === (row.to || rest)) ? null : `no lane ${row.to || rest}`;
  return kind === "rules" ? null : "no way to prove \"turn into\" here: use keep, retire or replace";
}

/** Lines that are gone and have no story or reason: of plan files, CLAUDE.md and .gitignore */
function openLines(plan, ctx, top, playbooks) {
  const out = [];
  for (const [file, status] of ctx.changed) {
    if (status === "A") continue;
    const before = ctx.base(file);
    const items = plan.items.filter((item) => item.file === file);
    if (before !== null && (plan.parts.some((row) => row.id === `plan:${file}`) || (status === "D" && items.length))) {
      const lines = uncovered(before, items);
      if (lines.length) out.push(`${file} line ${lines.join(", ")}: no story and no reason`);
    } else if (before !== null && (file === "CLAUDE.md" || file === ".gitignore" || (status === "M" && playbooks.has(file)) || plan.parts.some((row) => row.id === `rules:${file}` && row.do === "turn into"))) {
      const left = new Map();
      for (const line of (read(top, file) ?? "").split(/\r?\n/)) left.set(line, (left.get(line) || 0) + 1);
      const gone = new Set(before.split("\n").flatMap((line, at) => {
        if (!line.trim()) return [];
        const have = left.get(line) || 0;
        left.set(line, have - 1);
        return have > 0 ? [] : [at + 1];
      }));
      const unsaid = uncovered(before, items).filter((line) => gone.has(line));
      if (unsaid.length) out.push(`${file}:${unsaid.join(", ")}: a line is gone and no items entry says where it went`);
    }
  }
  return out;
}

/** A story an item or a set-aside test claims must exist */
function openStories(plan, ctx) {
  const items = plan.items.filter((one) => (one.title || one.story) && !ctx.hasStory(one.story))
    .map((one) => `${clean(one.file)}:${clean(one.lines)}: ${one.story ? `no story ${clean(one.story)}` : "its story is not made yet"}`);
  const gone = plan.broken.filter((one) => ctx.base(bare(one.file)) === null).map((one) => `${clean(one.file)}: set aside, but the base has no such file or folder`);
  return [...items, ...gone, ...plan.broken.filter((one) => !ctx.hasStory(one.story)).map((one) => `${clean(one.file)}: no story for this set-aside test: trickster audit --stories`)];
}

/** Every value the merge base had is still there; more is fine */
const holds = (was, now) => (was && typeof was === "object"
  ? Boolean(now) && typeof now === "object" && (Array.isArray(was) ? was.every((one) => [now].flat().some((other) => holds(one, other))) : Object.keys(was).every((key) => holds(was[key], now[key])))
  : was === now);

/** Every hook, permission, plugin and other key of the merge base's settings is still there, or has a row */
function openSettings(plan, ctx, top) {
  const before = ctx.base(SETTINGS);
  if (before === null) return [];
  const was = parse(before), now = parse(read(top, SETTINGS) ?? "{}");
  const goes = (id) => plan.parts.some((row) => row.id === id && ["retire", "replace"].includes(row.do));
  const out = [];
  const kept = new Set(hooksOf(read(top, SETTINGS) ?? "{}").map((hook) => hook.id));
  for (const hook of hooksOf(before)) if (!kept.has(hook.id) && !goes(hook.id)) out.push(`${SETTINGS}: ${hook.id} is gone without a row`);
  for (const [list, rules] of Object.entries(was.permissions || {})) {
    for (const rule of Array.isArray(rules) ? rules : [rules]) if (![now.permissions?.[list]].flat().includes(rule)) out.push(`${SETTINGS}: permissions.${list} lost ${clean(rule)}`);
  }
  for (const name of Object.keys(was.enabledPlugins || {})) if (!holds(was.enabledPlugins[name], now.enabledPlugins?.[name]) && !goes(`plugin:${name}`)) out.push(`${SETTINGS}: plugin ${clean(name)} is gone without a row`);
  for (const key of Object.keys(was)) if (!["hooks", "permissions", "enabledPlugins"].includes(key) && !holds(was[key], now[key])) out.push(`${SETTINGS}: key ${clean(key)} changed or is gone`);
  return out;
}

/** A removed file or agent still named: open where something would call it, else a note */
function leftOver(ctx, top) {
  const gone = [...ctx.changed].filter(([, status]) => status === "D").map(([file]) => file);
  if (!gone.length) return { open: [], notes: [] };
  const patterns = gone.map((file) => {
    const agent = /^\.claude\/agents\/(.+)\.md$/.exec(file)?.[1];
    const base = path.posix.basename(file);
    const names = agent ? [esc(file.slice(0, -3)), `subagent_type\\W+${esc(agent)}(?![\\w-])`, `@${esc(agent)}(?![\\w-])`, `\`${esc(agent)}\``]
      : [esc(file), ...(base === "SKILL.md" ? [] : [`(?<![\\w./-])${esc(base)}(?![\\w-])`])];
    return { file, pattern: new RegExp(names.join("|")) };
  });
  const open = [], notes = [];
  for (const file of [...tracked(top), ".claude/settings.local.json"]) {
    if (file.startsWith(".trickster-baselines/")) continue;
    (read(top, file) ?? "").split(/\r?\n/).forEach((line, at) => {
      for (const one of patterns) {
        if (one.pattern.test(line)) (STRICT.test(file) ? open : notes).push(`${clean(file)}:${at + 1} still names ${clean(one.file)}`);
      }
    });
  }
  return { open, notes };
}

const EXCLUDE = /--(?:exclude|ignore)[= ]["']?([\w./-]+)["']?/g;
const UNSEEN = /\.(go|rb|java|kt|rs|php|cs|swift|exs|ex|dart|scala|c|cc|cpp|cxx)$/;
// a part of a lane command that only lints or prints the files it names
const NOT_RUN = /^\s*((npx|npm|pnpm|yarn|bunx|exec|run|python3?|-\S+)\s+)*(\S*[\/\\])?((eslint|prettier|tsc|stylelint|biome|oxlint|ruff|flake8|pylint|mypy|pyright|black|py_compile|shellcheck|rubocop|echo|cat|lint(:\S+)?)(\.cmd)?|node(\.exe)?(\s+-\S+)*\s+(--check|-c))(\s|$)/;

/** What the lane commands do not show to run: a note to look at, never an open point, for a command's text proves no run.
 * Named: each test file no command names and nothing sets aside, and each excluded test path without a broken entry.
 * Returns the block for a given mark of a name (plain in the terminal, a code span in the pull request), or null */
function unproven(plan, top, lanes) {
  const all = tracked(top), files = all.filter(isTestFile);
  const named = new Set(), left = [], own = [];
  for (const lane of lanes) {
    const command = lane.testGlob ? require("../lanes/globs").expandLane(top, lane).command : lane.command;
    left.push(...[...command.matchAll(EXCLUDE)].map((hit) => bare(hit[1])).filter((path) => files.some((file) => isAside([{ file: path }], file))));
    const runs = command.replace(EXCLUDE, "").split(/[;&|\n]+/).filter((part) => !NOT_RUN.test(part)).join(" ");
    const words = new Set(runs.split(/\s+/).map((word) => bare(word.replace(/["']/g, ""))));
    const its = files.filter((file) => words.has(file));
    for (const file of its) named.add(file);
    if (!its.length) own.push(`${clean(lane.name)} picks its files itself`);
  }
  const shown = (file) => !isAside(plan.broken, file);
  const out = [...new Set(left)].filter(shown);
  const rest = files.filter((file) => !named.has(file) && !out.includes(file) && shown(file));
  const unseen = all.some((file) => UNSEEN.test(file)) ? ["test files of other languages (Go, Ruby, Java and the like) are not looked at"] : [];
  if (!out.length && !rest.length && !unseen.length) return null;
  // what a command leaves out is always named; only what no command names is grouped by folder, once it is many
  const folders = new Map();
  for (const file of rest) folders.set(path.posix.dirname(file), [...(folders.get(path.posix.dirname(file)) || []), file]);
  const grouped = (its) => its.length > 10 || (rest.length > 20 && its.length > 1);
  return (mark) => {
    const names = [...out.map(mark), ...[...folders].flatMap(([dir, its]) => (grouped(its) ? [`${mark(`${dir}/`)} (${its.length} files)`] : its.map(mark)))];
    return [`not proven to run${names.length ? `, look at them: ${names.join(", ")}` : ""}`, ...(names.length ? own : []), ...unseen].join("; ");
  };
}

/** Each lane approved and green on this commit; the setup check without a fail line */
function openGates(top, lanes, config, env) {
  const out = require("../checks/setup").setupChecks(top, { env }).filter((one) => one.level === "fail").map((one) => `doctor: ${one.text}`);
  const head = git(top, ["rev-parse", "HEAD"]).stdout.trim();
  const runs = require("../lib/runs").read(path.join(stateDir(top, { config }), "runs.jsonl"));
  const { isApproved, approveLine } = require("../lanes/approval");
  for (const lane of lanes) {
    if (!isApproved(trustDir(top), lane.command, config.env.pass, top, lane.testGlob)) out.push(`lane ${lane.name}: not approved: ${approveLine(lane.name, top)} (Claude Code asks you first)`);
    else if (!runs.some((row) => row.kind === "check" && row.sha === head && row.status === "green" && !row.dirty && row.lanes?.includes(lane.name))) out.push(`lane ${lane.name}: no green check on this commit: trickster check --all --no-post`);
  }
  return out;
}

const BRANCH = "chore/trickster-takeover";
const LEFT = "the plugin (README step 3 removes it) and an untracked .trickster/ folder if it came back (step 4: delete it).";
const wayBack = (at, main) => {
  const warn = `  Step 4 deletes your stories. The old plan files hold what stood in them on ${at}, nothing newer.`;
  return ["The way back (README \"Stop or remove\")", "Before the merge:", warn, `  step 2, then step 4; then git switch ${main}, close the pull request and delete the branch.`,
    `  Still there after that: ${LEFT}`,
    "After the merge:", warn, "  steps 1 to 5 as they stand; step 5 is the revert (\"Revert\" on GitHub brings back each file)."].join("\n");
};

/** The GitHub titles of the table's rows: the open ones, and a pull request merged since ("finish first") */
function githubParts(top, env, plan, states) {
  if (!plan.parts.some((row) => /^(pr|issue):/.test(row.id))) return [];
  const merged = [...(states?.titles || [])].map(([number, title]) => ({ id: `pr:${number}`, label: `PR #${number} \`${title.replace(/`/g, "'")}\`` }));
  return [...merged, ...remote(top, env).parts];
}

function check(top, { env, out, err }) {
  const loaded = load(path.join(top, PLAN_FILE));
  if (loaded.error) { err(`trickster audit --check: ${loaded.error}`); return 1; }
  try {
    const plan = loaded.plan, main = mainBranch(top);
    const config = loadConfig(top);
    const ctx = against(top, main);
    const parts = new Map([...configParts(top, (file) => read(top, file)), ...localGitHooks(top, tracked(top))].map((part) => [part.id, part]));
    const store = config && require("../story/store").openStore(top, { config });
    const made = new Set((store?.read().items || []).map((item) => String(item.id)));
    Object.assign(ctx, { parts, lanes: config ? require("../lanes/plan").allLanes(config) : [], hasStory: (story) => made.has(String(story ?? "").replace(/^(#|[a-z]-)/, "")),
      states: plan.parts.some((row) => row.do === "finish first") ? prStates(top, env) : null });
    const open = config ? [] : [`no ${CONFIG_FILE}: setup is not done`];
    for (const file of [SETTINGS, ".mcp.json", "package.json"]) {
      try { if (fs.existsSync(path.join(top, file))) JSON.parse(String(read(top, file)).replace(/^\uFEFF/, "")); } catch { open.push(`${file}: not valid JSON, so its rows are not proven`); }
    }
    for (const row of plan.parts) {
      const why = openRow(top, row, ctx);
      if (why) open.push(`${clean(row.id)}: ${why}`);
    }
    // files changed or gone against the main branch: each has a row, or setup writes it
    const own = new Set([CONFIG_FILE, ".gitignore", "CLAUDE.md", SETTINGS, ".github/workflows/trickster-ci.yml"]);
    const playbooks = new Set(Object.values((config || withDefaults({})).playbook));
    const changed = [...ctx.changed].filter(([file, status]) => status !== "A" && !own.has(file) && !(status === "M" && playbooks.has(file)) && !file.startsWith(".trickster-baselines/")).map(([file]) => file);
    const scripts = hooksOf(ctx.base(SETTINGS) ?? "{}").filter((hook) => plan.parts.some((row) => row.id === hook.id && ["retire", "replace"].includes(row.do)));
    // a row that goes may name its file: an MCP server lives in .mcp.json, a check in package.json
    const rowFiles = new Set(plan.parts.filter((row) => ["retire", "replace"].includes(row.do)).map((row) => (/^mcp:/.test(row.id) ? ".mcp.json" : /^(check:|githooks:prepare$)/.test(row.id) ? "package.json" : null)));
    // a deleted package.json is more than the check or prepare that was retired from it
    const named = changed.filter((file) => (rowFiles.has(file) && !(file === "package.json" && ctx.changed.get(file) === "D")) || scripts.some((hook) => hook.script === file) || plan.items.some((item) => item.file === file && item.lines && (item.title || item.story || item.left))
      || plan.parts.some((row) => String(row.id).endsWith(`:${file}`) && row.do !== "keep" && row.do !== "leave"));
    for (const file of changed) if (!named.includes(file)) open.push(`${clean(file)}: changed or gone without a row that says so`);
    const left = leftOver(ctx, top);
    const look = config ? unproven(plan, top, ctx.lanes) : null;
    open.push(...openStories(plan, ctx), ...openLines(plan, ctx, top, playbooks), ...openSettings(plan, ctx, top), ...left.open);
    if (config) open.push(...openGates(top, ctx.lanes, config, env));
    for (const line of open) out(`open: ${line}`);
    for (const line of [...left.notes, ...(look ? [look(clean)] : [])]) out(`note: ${line}`);
    out(`files changed: ${changed.length}, named in the table: ${named.length}`);
    if (open.length) {
      out([`way back: README "Stop or remove" step 2, then step 4; then git switch ${main} && git branch -D ${BRANCH} (step 4 deletes your stories)`,
        `still there after that: ${LEFT}`, "to go on: settle each \"open:\" line, then trickster audit --check again"].join("\n"));
      return 1;
    }
    out(["ok: every row is done, nothing is gone without a row, each lane is green", "", "For the pull request:", "", render(plan, githubParts(top, env, plan, ctx.states), survey(top).secrets), ...(look ? ["", look(code)] : []), "", wayBack(clean(plan.at), main), "", "How trickster works for you is changed with `/trickster:settings`."].join("\n"));
    return 0;
  } catch (error) { err(`trickster audit --check: ${error.message}`); return 1; }
}

module.exports = { check };
