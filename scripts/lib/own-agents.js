// #1198 (docs/specs/own-agents.md): a project's own agents, `extensions` kind `agent`: the one reader of the entries.
// Requires nothing of trickster, so config.js and the risky list load it; the gates that ask for an agent: own-gates.js.
// Tests: test/unit/own-agents.test.js.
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

const REVIEWERS = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer"];

module.exports = { REVIEWERS, SCHEMA, coreAgents, fileOf, entriesOf, stopNames, headOf };
