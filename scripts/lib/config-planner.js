// The planner's config key (docs/specs/spec-aware-planner.md, "Settings", story #326): `planner.sharedFiles`, paths that
// never count as a plan-time clash or a card-save overlap. Optional with a default, so no FORMAT bump. lib/config.js
// spreads both parts in. Tests: test/specs.test.js.
const SCHEMA = { planner: { type: "object", keys: { sharedFiles: { type: "array", items: { type: "string" } } }, required: [] } };
const DEFAULTS = { planner: { sharedFiles: ["README.md", "CHANGELOG.md"] } };

module.exports = { SCHEMA, DEFAULTS };
