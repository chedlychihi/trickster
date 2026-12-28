// The config's `merge` block: the catch-up after a
// merge ("Spec values", story #742: syncMax, syncScope, syncTimeoutSeconds). config.js spreads
// it in. Every key has a default: no FORMAT bump. Tests: test/unit/parallel-builds-config.test.js.
const int = (min) => ({ type: "integer", min, max: Infinity });
const SCHEMA = { merge: { type: "object", required: [], keys: { syncMax: int(1),
  syncScope: { type: "enum", values: ["touching", "all", "none"] }, syncTimeoutSeconds: int(1),
  behindOk: { type: "enum", values: ["off", "clean"] } } } };
const DEFAULTS = { merge: { syncMax: 6, syncScope: "touching", syncTimeoutSeconds: 60, behindOk: "off" } };

module.exports = { SCHEMA, DEFAULTS };
