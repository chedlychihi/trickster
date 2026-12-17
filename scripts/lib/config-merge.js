// The config's `merge` block: the merge train (docs/specs/merge-train.md: trainMax, trainWaitMinutes, trainRebuilds) and the catch-up after a
// merge (docs/specs/parallel-builds.md, "Spec values", story #742: syncMax, syncScope, syncTimeoutSeconds). config.js spreads
// both parts in. Every key has a default: no FORMAT bump. Tests: test/parallel-builds-config.test.js.
const int = (min) => ({ type: "integer", min, max: Infinity });
const SCHEMA = { merge: { type: "object", required: [], keys: { trainMax: int(1), trainWaitMinutes: int(1), trainRebuilds: int(0), syncMax: int(1),
  syncScope: { type: "enum", values: ["touching", "all", "none"] }, syncTimeoutSeconds: int(1),
  behindOk: { type: "enum", values: ["off", "clean"] } } } };
const DEFAULTS = { merge: { trainMax: 6, trainWaitMinutes: 15, trainRebuilds: 2, syncMax: 6, syncScope: "touching", syncTimeoutSeconds: 60, behindOk: "off" } };

module.exports = { SCHEMA, DEFAULTS };
