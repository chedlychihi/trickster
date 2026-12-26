// `trickster audit` (#1212, docs/specs/take-over.md, table 1 of take-over-data.md): what a project's own workflow holds.
// Tracked files and git only: no project command runs, nothing is written. Every name from the project is data: cleaned
// by `clean`, never followed. Tests: test/install/takeover.test.js, test/install/takeover-secrets.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { git } = require("../install/repo-state");
const { analyse, sweep } = require("../install/analyse");
const { ownHooks } = require("../lib/git-hooks");
const { loadConfig, withDefaults, CONFIG_FILE } = require("../lib/config");
const { RULES, SIZE_CAP, scanText, isEnvFile, hitLine } = require("../checks/secrets");
const Own = require("../lib/own-agents");

const SETTINGS = ".claude/settings.json";
const PLAN_FILE = ".trickster-baselines/takeover.json";
const SETUP_WRITES = ["CLAUDE.md", SETTINGS]; // a key in one of these stops the run (value 3)
const RULE_FILE = /(^|\/)(CLAUDE\.md|AGENTS\.md|CONTRIBUTING\.md|\.cursorrules)$|^\.cursor\/rules\/|^\.github\/copilot-instructions\.md$/;
const CI_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$|^(\.gitlab-ci\.yml|\.circleci\/config\.yml|azure-pipelines\.yml|bitbucket-pipelines\.yml|Jenkinsfile)$/;
const HOOK_FILE = /^(\.husky\/[^_/.][^/]*|lefthook\.yml|\.pre-commit-config\.yaml)$/;

const holdsSecret = (text) => RULES.some(([, pattern]) => pattern.test(text));
/** Foreign text as one printable value: no control characters, no secret, 200 characters at most */
const clean = (text) => {
  const line = String(text ?? "").replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
  if (holdsSecret(line)) return "(hidden: holds a secret)";
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
};
const hash = (text) => crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 16);
/** A name as the inside of a code span: no backtick can close it */
const span = (text) => `\`${clean(text).replace(/`/g, "'")}\``;
/** A part's label from its id alone, so --plan and --check name it the same. PR and issue titles come from GitHub */
function labelOf(id) {
  const [kind, ...tail] = String(id).split(":"), rest = tail.join(":");
  const name = /^\.claude\/(?:agents|commands)\/(.+)\.md$/.exec(rest)?.[1] ?? /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(rest)?.[1] ?? rest;
  if (kind === "hook") return `hook ${span(rest.split(":").slice(2).join(":"))}`;
  if (kind === "githooks") return rest === "prepare" ? "`prepare` script" : /^(\.husky\/|lefthook|\.pre-commit)/.test(rest) ? "git hook" : "git hooks folder";
  const fixed = { rules: "rules for agents", ci: "CI file", plan: "plan file" }[kind];
  return fixed || `${{ mcp: "MCP server", plugin: "plugin", check: "check" }[kind] || kind} ${span(name)}`;
}
const PREPARE = "sets core.hooksPath: each install turns trickster's git hooks off until the next session starts, which chains them again; a branch without trickster's config chains nothing";
// #1326: what a new pull request or issue starts from is never a plan, open boxes or not
const TEMPLATE = /^(?:(?:docs|\.github)\/)?(?:pull_request_template|issue_template)(?:\.[^/]*)?(?:\/|$)/i;
/** A path as broken[] and lane commands mean it: no leading ./, no trailing slash */
const bare = (file) => String(file).replace(/^\.\//, "").replace(/\/+$/, "");
/** Is this file set aside, by itself or by a folder of broken[]? */
const isAside = (broken, file) => broken.some((one) => bare(file) === bare(one.file) || bare(file).startsWith(`${bare(one.file)}/`));
// A test file, for the take over and for doctor: a test or spec name (JS, TS, Python), else a script under test/ or
// __tests__/ (node's and jest's defaults). Fixtures never; a helper only by its name
const TEST_NAME = /(^|[._/-])(test|spec)\.[cm]?[jt]sx?$|(^|\/)(test_[^/]*|[^/]*_test)\.py$/;
const TEST_FOLDER = /(^|\/)(test|__tests__)\/(?!(.*\/)?helpers\/).*\.[cm]?[jt]sx?$/;
const isTestFile = (file) => !/(^|\/)(__)?fixtures(__)?\//.test(file) && (TEST_NAME.test(file) || TEST_FOLDER.test(file));
const parse = (text) => { try { return JSON.parse(String(text).replace(/^\uFEFF/, "")) || {}; } catch { return {}; } };

/** Every tracked file, never cut */
const tracked = (top) => git(top, ["ls-files", "-z", "--cached"]).stdout.split("\0").filter(Boolean);

/** A tracked file's text, or null: gone, not a plain file, too big or binary */
function read(top, file) {
  const full = path.join(top, file);
  const stat = fs.lstatSync(full, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > SIZE_CAP) return null;
  const bytes = fs.readFileSync(full);
  return bytes.includes(0) ? null : bytes.toString("utf8");
}

/** The program a hook command starts: a file's name, else its first word. Never the command line */
function programOf(command) {
  const words = String(command).split(/\s+/).map((word) => word.replace(/["']/g, "")).filter(Boolean);
  const file = words.find((word) => /\.([cm]?js|ts|sh|py|ps1|cmd|bat|rb)$/i.test(word));
  return { script: file ? file.replace(/^(\$\{?CLAUDE_PROJECT_DIR\}?|%CLAUDE_PROJECT_DIR%)[\\/]/, "").replace(/\\/g, "/").replace(/^\.\//, "") : null,
    name: clean(path.posix.basename((file || words.find((word) => !word.includes("=")) || "?").replace(/\\/g, "/"))) };
}

/** The Claude Code hooks of a settings text: [{ id, event, matcher, name, script, entry }] */
function hooksOf(text) {
  const out = [], seen = new Map();
  for (const [event, groups] of Object.entries(parse(text).hooks || {})) {
    for (const group of Array.isArray(groups) ? groups : []) {
      for (const one of group?.hooks || []) {
        const { name, script } = programOf(one?.command ?? one?.type ?? "");
        const key = `hook:${clean(event)}:${clean(group.matcher || "*")}:${name}`;
        seen.set(key, (seen.get(key) || 0) + 1);
        out.push({ id: seen.get(key) > 1 ? `${key}#${seen.get(key)}` : key, event: clean(event), matcher: clean(group.matcher || "*"), name, script, entry: JSON.stringify([event, group.matcher, one]) });
      }
    }
  }
  return out;
}

/** The parts a settings file, .mcp.json and package.json hold */
function configParts(top, at) {
  const parts = [];
  for (const hook of hooksOf(at(SETTINGS) ?? "{}")) {
    parts.push({ id: hook.id, kind: "hook", file: SETTINGS, script: hook.script, sha: hash(`${hook.entry}\n${hook.script ? at(hook.script) : ""}`),
      label: labelOf(hook.id), found: `${hook.event}, ${hook.matcher}` });
  }
  const { mcpServers, plugins } = sweep(top);
  const servers = parse(at(".mcp.json") ?? "{}").mcpServers || {};
  for (const name of mcpServers) parts.push({ id: `mcp:${clean(name)}`, kind: "mcp", file: ".mcp.json", sha: hash(JSON.stringify(servers[name])), label: labelOf(`mcp:${clean(name)}`), found: ".mcp.json" });
  for (const name of plugins) parts.push({ id: `plugin:${clean(name)}`, kind: "plugin", file: SETTINGS, sha: hash(name), label: labelOf(`plugin:${clean(name)}`), found: SETTINGS });
  const scripts = parse(at("package.json") ?? "{}").scripts || {};
  const checks = new Map(analyse(top, { home: require("node:os").homedir() }).lanes.map((lane) => [lane.name, lane.command]));
  for (const name of Object.keys(scripts)) if (/^(lint|build)(:|$)/.test(name)) checks.set(name, `npm run ${name}`);
  for (const [name, command] of checks) {
    const script = command === "npm test" ? scripts.test : scripts[command.replace(/^npm run /, "")];
    parts.push({ id: `check:${clean(name)}`, kind: "check", file: "package.json", sha: hash(script ?? command), label: labelOf(`check:${clean(name)}`), found: clean(command) });
  }
  return parts;
}

/** The faults of an own agent or skill against trickster's form (#1198), and a name a core one has */
function formNote(top, name) {
  const faults = require("../extend/cli").check(top, name).faults.length;
  const core = Own.takenNames().includes(name) || fs.existsSync(path.join(__dirname, "..", "..", "skills", name));
  return `${faults ? `, ${faults} faults against trickster's form` : ""}${core ? ", same name as a core one" : ""}`;
}

/** The parts that are one file each */
function fileParts(top, files) {
  const parts = [];
  const config = loadConfig(top) || withDefaults({});
  const own = new Set([CONFIG_FILE, ".github/workflows/trickster-ci.yml", ...Object.values(config.playbook)]);
  for (const file of files) {
    if (own.has(file) || file.startsWith(".trickster")) continue;
    const text = read(top, file);
    if (text === null) continue;
    const size = `${Buffer.byteLength(text)} B`;
    const shown = clean(file);
    const add = (kind, found) => parts.push({ id: `${kind}:${shown}`, kind, file, sha: hash(text), label: labelOf(`${kind}:${shown}`), found });
    const agent = /^\.claude\/agents\/(.+)\.md$/.exec(file)?.[1], skill = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(file)?.[1], command = /^\.claude\/commands\/(.+)\.md$/.exec(file)?.[1];
    const lines = text.split(/\r?\n/);
    const boxes = lines.flatMap((line, at) => (/^\s*[-*]\s+\[ \]/.test(line) ? [at + 1] : []));
    if (agent) add("agent", `${shown}, ${size}${formNote(top, agent)}`);
    else if (skill) add("skill", `${shown}, ${size}${formNote(top, skill)}`);
    else if (command) add("command", `${shown}, ${size}`);
    else if (file.startsWith(".claude/")) continue;
    else if (RULE_FILE.test(file)) add("rules", `${shown}, ${size}`);
    else if (CI_FILE.test(file)) add("ci", `${shown}${startsOn(lines)}`);
    else if (HOOK_FILE.test(file)) add("githooks", shown);
    else if (TEMPLATE.test(file)) continue;
    else if ((/(todo|plan|roadmap|backlog|tasks|status)[^/]*$/i.test(file) && /(\.(md|txt|org|rst)|(^|\/)[^./]+)$/i.test(file)) || (/\.md$/i.test(file) && boxes.length)) {
      add("plan", `${shown}, ${lines.filter((line) => line.trim()).length} lines of text${boxes.length ? `, open boxes on lines ${boxes.slice(0, 30).join(", ")}` : ""}`);
    }
  }
  return parts;
}
const startsOn = (lines) => {
  const at = lines.findIndex((line) => /^["']?on["']?:/.test(line));
  if (at < 0) return "";
  const inline = lines[at].replace(/^[^:]*:/, "").trim();
  const below = [];
  for (const line of lines.slice(at + 1)) { if (/^\S/.test(line)) break; const key = /^  ([\w-]+):/.exec(line)?.[1]; if (key) below.push(key); }
  return `, starts on ${clean(inline || below.join(", "))}`;
};

/** Git hooks outside the tracked files (.git/hooks, a configured folder), and a `prepare` script that switches them */
function localGitHooks(top, files) {
  const parts = [];
  const config = loadConfig(top) || withDefaults({});
  const { stateDir } = require("../lib/main-checkout");
  const own = ownHooks(top, path.join(stateDir(top, { config }), "githooks"));
  if (own.path && !files.some((file) => file.startsWith(".husky/") && path.resolve(top, own.path).startsWith(path.resolve(top, ".husky")))) {
    parts.push({ id: `githooks:${clean(own.path.replace(/\\/g, "/"))}`, kind: "githooks", sha: hash(own.names.join()), label: labelOf("githooks:folder"), found: `${clean(own.path)}: ${clean(own.names.join(", "))}` });
  }
  const prepare = String(parse(read(top, "package.json") ?? "{}").scripts?.prepare || "");
  if (/hooksPath|husky|lefthook|pre-commit/.test(prepare)) {
    parts.push({ id: "githooks:prepare", kind: "githooks", sha: hash(prepare), label: labelOf("githooks:prepare"), found: PREPARE });
  }
  return parts;
}

/** Docs no secret scan read (#1298): a tracked link, or a file `read` gives no text for (too big, binary as UTF-16 is) */
function unscanned(top, files) {
  const links = new Set(git(top, ["ls-files", "-s", "-z"]).stdout.split("\0").filter((row) => row.startsWith("120000 ")).map((row) => row.slice(row.indexOf("\t") + 1)));
  return files.filter((file) => /(\.mdc?|(^|\/)\.cursorrules)$/i.test(file) && (links.has(file) || read(top, file) === null)).map(clean);
}

/** { parts, secrets, stopped, notes, unscanned }: secrets are `file:line: rule` of every tracked file, never their text */
function survey(top) {
  const files = tracked(top);
  const secrets = [], stopped = [];
  for (const file of files) {
    const hits = isEnvFile(file) ? [{ file, line: 1, rule: "env-file" }] : scanText(file, read(top, file) ?? "");
    for (const hit of hits) (SETUP_WRITES.includes(file) ? stopped : secrets).push(hit);
  }
  const at = (file) => read(top, file);
  const parts = [...fileParts(top, files), ...localGitHooks(top, files), ...configParts(top, at)];
  const notes = hooksOf(at(".claude/settings.local.json") ?? "{}").filter((hook) => hook.script)
    .map((hook) => `note: .claude/settings.local.json (private) has a hook that calls ${hook.name}: keep that script`);
  return { parts, secrets: secrets.map((hit) => ({ file: clean(hit.file), where: clean(hitLine(hit)) })), stopped: stopped.map(hitLine), notes, unscanned: unscanned(top, files) };
}

module.exports = { survey, bare, isAside, isTestFile, labelOf, PREPARE, configParts, localGitHooks, hooksOf, tracked, read, parse, clean, holdsSecret, SETTINGS, PLAN_FILE };
