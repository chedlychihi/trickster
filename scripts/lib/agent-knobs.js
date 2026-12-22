// Agents per work profile (#1101, docs/specs/agents-per-profile.md): the kinds of trickster's agents with their shipped
// model and effort (equal to the agents' files, a test), and the setting `work.profiles.<name>.agents.<kind>`.
const MODELS = ["haiku", "sonnet", "opus", "fable"];
const EFFORTS = ["low", "medium"];
const SHIPPED = Object.fromEntries([
  ["sonnet", "medium", ["builder", "test-writer", "card-reviewer", "ci-fixer", "pr-shipper", "screens-checker", "module-reviewer"]],
  ["opus", "medium", ["security-reviewer", "spec-reviewer", "ux-reviewer"]],
  ["sonnet", "low", ["docs-checker", "researcher", "retro"]],
  ["haiku", "low", ["explore-cheap", "prompt-reader", "qa-runner", "tracker"]],
].flatMap(([model, effort, kinds]) => kinds.map((kind) => [kind, { model, effort }])));

const most = (kind) => (kind === "builder"
  ? { type: "custom", check: (_, at) => [`${at}: the builders' number is work.profiles.<name>.builders`] }
  : { type: "integer", min: 1, max: 8 });
const one = (kind) => ({ type: "object", required: [], keys: { model: { type: "enum", values: MODELS }, effort: { type: "enum", values: EFFORTS }, most: most(kind) } });
const SCHEMA = { type: "object", required: [], keys: Object.fromEntries(Object.keys(SHIPPED).map((kind) => [kind, one(kind)])),
  test: (value) => Object.keys(value).every((kind) => Object.hasOwn(SHIPPED, kind)), says: `the kinds are ${Object.keys(SHIPPED).join(", ")}` };

/** The lines that say what to start with, so the first start is right: one per set kind (`only`: that kind's alone) */
function startLines(agents, only) {
  return Object.entries(agents || {}).filter(([kind, set]) => (!only || kind === only) && (set?.model || set?.effort))
    .map(([kind, set]) => `start ${kind} with ${[set.model && `model: ${set.model}`, set.effort && `effort: ${set.effort}`].filter(Boolean).join(", ")}`);
}

module.exports = { MODELS, EFFORTS, SHIPPED, SCHEMA, startLines };
