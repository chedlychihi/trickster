// The config's `handoff` block (docs/specs/session-checkpoint.md, Settings), in config.js's schema form; config.js sits at
// its line limit, so the keys live here. Every key has a default; #384's warnPercent replaced warnTokens (migration
// `to: 6`). Tests: test/session-checkpoint-lib.test.js.
const SCHEMA = { type: "object", required: [],
  keys: { warnPercent: { type: "integer", min: 1, max: 100 }, checkpoint: { type: "boolean" } } };
const DEFAULTS = { warnPercent: 40, checkpoint: true };

module.exports = { SCHEMA, DEFAULTS };
