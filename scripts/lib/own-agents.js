// #1198 (docs/specs/own-agents.md): a project's own agents, `extensions` kind `agent`. The one reader of the entries:
// every gate reads the fetched base's, never the branch's. Tests: test/unit/own-agents.test.js,
// test/story/own-agents-verdict.test.js, test/merge/own-agents-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");

const NAME = /^[a-z][a-z0-9-]*$/;
/** The entry's keys, in config.js's schema form */
const SCHEMA = { type: "object", required: ["name"], keys: {
  name: { type: "string", test: (value) => NAME.test(value), says: "must be a lowercase word like command-tester (letters, digits, -)" },
  files: { type: "array", items: { type: "string" } },
  result: { type: "enum", values: ["report", "stop"] },
} };
/** trickster's own agents: no entry takes such a name, and reading the base for one is never needed */
const coreAgents = () => fs.readdirSync(path.join(__dirname, "..", "..", "agents")).map((file) => file.replace(/\.md$/, ""));
const fileOf = (name) => `.claude/agents/${name}.md`;
const entriesOf = (config) => (config?.extensions || []).filter((one) => one.kind === "agent")
  .map((one) => ({ name: one.name, file: fileOf(one.name), files: one.files?.length ? one.files : null, result: one.result || "report" }));
const stopNames = (config) => entriesOf(config).filter((one) => one.result === "stop").map((one) => one.name);

/** The head of an agent or skill file as { key: value }; {} without one */
function headOf(text) {
  const found = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(String(text ?? ""));
  const pairs = (found?.[1] || "").split(/\r?\n/).map((line) => /^([A-Za-z_-]+):\s*(.*?)\s*$/.exec(line)).filter(Boolean);
  return Object.fromEntries(pairs.map(([, key, value]) => [key, value.replace(/^(["'])(.*)\1$/, "$2")]));
}

/** The fetched base's config (no fetch here); null when it cannot be read */
function baseConfig(root, config, opts) {
  try { return require("../ship/context").baseGate(root, config.branches.base, { fetch: false, ...opts }).config; } catch { return null; }
}

const REVIEWERS = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer"];
let shipped;
/**
 * `config` with its agent entries replaced by the base's, for `role` (none: always). A core role needs no own entry,
 * so the base is not read for one
 */
function configFor(root, config, role) {
  shipped ??= new Set([...coreAgents(), "codex", "isolation-reviewer", "general-purpose"]);
  if (role && shipped.has(role)) return config;
  const theirs = (baseConfig(root, config)?.extensions || []).filter((one) => one.kind === "agent");
  return { ...config, extensions: [...(config.extensions || []).filter((one) => one.kind !== "agent"), ...theirs] };
}

/** Why `agent` (with its plugin prefix) may not speak under its name, else null */
function spoofRefusal(root, config, agent) {
  const at = agent.lastIndexOf(":"), prefix = at < 0 ? null : agent.slice(0, at), role = agent.slice(at + 1);
  if (prefix === "trickster") return null;
  if (prefix) return `${agent} is another plugin's agent: only trickster's own ${role}, its override or a placed agent of this project records a verdict`;
  if (!REVIEWERS.includes(role)) return null;
  const override = require("./overrides").loadOverrides(root, config).active.some((one) => one.kind === "agent" && one.name === role);
  if (override) return null;
  const folder = path.join(root, ".claude", "agents");
  let files = [];
  try { files = fs.readdirSync(folder, { recursive: true }).filter((file) => String(file).endsWith(".md")); } catch { /* no own agents */ }
  const own = files.find((file) => { try { return headOf(fs.readFileSync(path.join(folder, String(file)), "utf8")).name === role; } catch { return false; } });
  return own ? `.claude/agents/${String(own).replace(/\\/g, "/")} says \`name: ${role}\`: a core name records a verdict only from trickster's own agent or its override` : null;
}

/** A file of the fetched base, or null */
function onBase(root, base, file) {
  const { git } = require("../ship/context");
  try { return git(root, "show", `${require("./branches").remoteBase(base)}:${file}`); } catch { return null; }
}

/** Why a placed agent is not started: its file, here or on the base, says an effort above medium */
function effortRefusal(root, config, role) {
  if (configFor(root, config, role) === config) return null;
  const base = baseConfig(root, config), entry = entriesOf(base).find((one) => one.name === role);
  if (!entry) return null;
  let here = null;
  try { here = fs.readFileSync(path.join(root, entry.file), "utf8"); } catch { /* the base's file decides */ }
  const high = [here, onBase(root, base.branches.base, entry.file)].map((text) => headOf(text).effort).find((effort) => effort && !["low", "medium"].includes(effort.toLowerCase()));
  return high ? `Effort ${high} in ${entry.file} is above medium: a placed agent runs on low or medium.` : null;
}

module.exports = { SCHEMA, coreAgents, fileOf, entriesOf, stopNames, headOf, baseConfig, configFor, spoofRefusal, onBase, effortRefusal };
