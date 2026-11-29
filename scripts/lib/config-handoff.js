// The config's `handoff` block (docs/specs/session-checkpoint.md, Settings), in config.js's schema form; config.js sits at
// its line limit, so the keys live here. Every key has a default: no migration. Tests: test/session-checkpoint-lib.test.js.
const SCHEMA = { type: "object", required: [],
  keys: { warnTokens: { type: "integer", min: 1000, max: Infinity }, checkpoint: { type: "boolean" } } };
const DEFAULTS = { warnTokens: 120000, checkpoint: true };

module.exports = { SCHEMA, DEFAULTS };
