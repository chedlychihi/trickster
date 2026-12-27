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
/** The names no entry takes: trickster's agents and the roles with no file there. Read when asked: a copy may lack the folder */
function takenNames() {
  const folder = path.join(__dirname, "..", "..", "agents");
  const shipped = fs.existsSync(folder) ? fs.readdirSync(folder).map((file) => file.replace(/\.md$/, "")) : [];
  return [...new Set([...shipped, ...REVIEWERS, "codex", "general-purpose"])];
}
const fileOf = (name) => `.claude/agents/${name}.md`;
const entriesOf = (config) => (config?.extensions || []).filter((one) => one.kind === "agent")
  .map((one) => ({ name: one.name, file: fileOf(one.name), files: one.files?.length ? one.files : null, result: one.result || "report" }));
const stopNames = (config) => entriesOf(config).filter((one) => one.result === "stop").map((one) => one.name);

/** The head of an agent or skill file as { key: value }; {} without one */
function headOf(text) {
  const found = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(String(text ?? ""));
  const pairs = (found?.[1] || "").split(/\r?\n/).map((line) => /^(["']?)([A-Za-z_-]+)\1\s*:\s*(.*?)\s*$/.exec(line)).filter(Boolean);
  return Object.fromEntries(pairs.map(([, , key, value]) => [key, value.replace(/^(["'])(.*)\1$/, "$2")]));
}

const REVIEWERS = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer"];

/** Whose verdicts decide: the shipped three and the project's own that stop */
const reviewersOf = (config) => ["card-reviewer", "security-reviewer", "ux-reviewer", ...stopNames(config)];

/** The roles whose start must name one story (#707): the reviewers plus spec-reviewer, test-writer, builder and codex */
const gatedRoles = (config) => [...reviewersOf(config), "spec-writer", "spec-reviewer", "test-writer", "builder", "codex"];

module.exports = { gatedRoles, reviewersOf, REVIEWERS, SCHEMA, takenNames, fileOf, entriesOf, stopNames, headOf };
