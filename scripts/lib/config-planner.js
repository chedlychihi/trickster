// The planner's config keys (docs/specs/spec-aware-planner.md, "Settings", story #326; docs/specs/parallel-builds.md,
// "Spec values", story #742): `planner.sharedFiles`, paths that never count as a plan-time clash or a start overlap;
// `overlap` (refuse | warn: only the start check and the ship-time undeclared-change line), `overlapGranularity` (file | folder),
// `requireTouches` (a card with no Touches is refused) and `groupSmall` (the refusal offers the shared branch).
// Optional with defaults, so no FORMAT bump. lib/config.js spreads both parts in. Tests: test/specs.test.js, test/parallel-builds-config.test.js.
const SCHEMA = { planner: { type: "object", required: [], keys: {
  sharedFiles: { type: "array", items: { type: "string" } },
  overlap: { type: "enum", values: ["refuse", "warn"] },
  overlapGranularity: { type: "enum", values: ["file", "folder"] },
  requireTouches: { type: "boolean" },
  groupSmall: { type: "boolean" } } } };
const DEFAULTS = { planner: { sharedFiles: ["README.md", "CHANGELOG.md"], overlap: "refuse", overlapGranularity: "file", requireTouches: true, groupSmall: true } };

module.exports = { SCHEMA, DEFAULTS };
