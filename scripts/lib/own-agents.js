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
  return high ? `${entry.file} says effort ${high}, above medium: a placed agent runs on low or medium.` : null;
}

const lower = (value) => String(value).toLowerCase();
const stops = (entry) => entry.result === "stop";
const touches = (entry, file) => !entry.files || entry.files.some((one) => require("../story/route").matches(lower(one), lower(file)));
const factsOf = (store, story) => {
  const refs = [String(story.id), require("../story/clone").refOf(story.id, store.clone())];
  return { refs, list: require("../story/facts").readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story))) };
};

/**
 * The entries of `base` (the base's config) that the change from origin/<branch> to `head` asks for; an unread diff asks
 * for every `stop` one. A change of the config and .claude/ only asks for none, so an entry can always be taken out
 */
function asked(root, base, branch, head) {
  const entries = entriesOf(base);
  if (!entries.length) return [];
  let files;
  try {
    files = require("../ship/context").git(root, "diff", "--name-only", "--no-renames", "-z", `${require("./branches").remoteBase(branch)}...${head}`).split("\0").filter(Boolean);
  } catch { return entries.filter(stops); }
  if (files.every((file) => file === "trickster.config.json" || file.startsWith(".claude/"))) return [];
  return entries.filter((entry) => files.some((file) => touches(entry, file)));
}

/**
 * Does the APPROVED of `entry` stand at `head`: at that sha, carried over commits that touch none of its files (approval
 * carry on), or the owner's round-cap accept of that head (`list`: the story's facts)
 */
function standing(root, base, list, refs, entry, head) {
  const { latestAccept, holds } = require("../ship/accept");
  const accept = latestAccept(list, refs);
  if (accept && accept.by !== "orchestrator" && holds(root, base, accept.data?.sha, head)) return true;
  const last = list.findLast((one) => one.kind === "verdict" && one.data?.role === entry.name);
  const sha = lower(last?.data.sha);
  if (!last || require("../story/facts").verdictAt(list, refs, entry.name, sha) !== "APPROVED") return false;
  if (sha === head) return true;
  if (require("./switches").get(root, "approvalCarry").value !== "on") return false;
  const delta = require("../ship/approval-carry").deltaSince(root, base.branches.base, sha, head);
  return delta !== null && !delta.some((file) => touches(entry, file));
}

/** An agent that only reports has run once any of its runs on the story ended */
const ran = (list, entry) => list.some((one) => one.kind === "agent-stopped" && one.data?.role === entry.name);
const told = new Set();

/** Why the merge of `pr` waits for placed agents (value 6 and 7), `base`: the base's config; a `report` one that did not run is only printed */
function refusals(root, base, store, story, pr) {
  const head = lower(pr.headRefOid), lines = [];
  const need = asked(root, base, pr.baseRefName || base.branches.base, head);
  const { list, refs } = need.length && story ? factsOf(store, story) : { list: [], refs: [] };
  for (const entry of need) {
    if (!stops(entry)) {
      const line = `${entry.name} did not run`, key = `${pr.number} ${line}`;
      if (!ran(list, entry) && !told.has(key)) { told.add(key); console.log(line); }
    } else if (!story) {
      lines.push(`PR #${pr.number} changes files that ${entry.name} reads, and its APPROVED needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}`);
    } else if (onBase(root, base.branches.base, entry.file) === null) {
      lines.push(`PR #${pr.number}: #${story.id} needs ${entry.name}, but its file is gone: take its entry out in a PR of its own`);
    } else if (!standing(root, base, list, refs, entry, head)) {
      lines.push(`PR #${pr.number}: #${story.id} needs ${entry.name}'s APPROVED at ${head.slice(0, 7)}: start it with trickster next ${story.id}`);
    }
  }
  return lines;
}

/** `trickster next`'s lines: each placed agent the story's branch asks for, until it answered */
function nextLines(store, item) {
  const branch = item.link?.branch;
  if (!branch || item.stage === "done") return [];
  const base = baseConfig(store.root, store.config);
  if (!entriesOf(base).length) return [];
  const { headOf: localHead } = require("../hooks/review-gate");
  let head = localHead(store, branch);
  if (!head) try { head = require("../ship/context").git(store.root, "rev-parse", "--verify", "--quiet", require("./branches").remoteBase(branch)); } catch { return []; }
  const need = asked(store.root, base, base.branches.base, head);
  if (!need.length) return [];
  const { list, refs } = factsOf(store, item);
  const answered = (entry) => (stops(entry)
    ? standing(store.root, base, list, refs, entry, head) || list.some((one) => one.kind === "verdict" && one.data?.role === entry.name && lower(one.data.sha) === head)
    : ran(list, entry));
  const brief = require("../story/cards").brief({ id: item.id, branch });
  return need.filter((entry) => !answered(entry)).map((entry) => `also start ${entry.name}${stops(entry) ? " (stops the merge)" : ""} with: ${brief}${stops(entry) ? `. Record its result with: trickster verdict <APPROVED|CHANGES> --sha ${head}` : ""}`);
}

module.exports = { REVIEWERS, asked, standing, refusals, nextLines, stops, SCHEMA, coreAgents, fileOf, entriesOf, stopNames, headOf, baseConfig, configFor, spoofRefusal, onBase, effortRefusal };
