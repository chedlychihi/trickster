// The config's `learn` block (docs/specs/watch-and-learn.md, Settings), in config.js's schema form; config.js sits at
// its line limit, so the keys live here. Every key has a default: no migration. Tests: test/watch-and-learn-lib.test.js.
const int = (min) => ({ type: "integer", min, max: Infinity });

const SCHEMA = { type: "object", required: [],
  keys: { enabled: { type: "boolean" }, minFindings: int(1), maxIdeas: int(1), tokenCap: int(1), timeoutSeconds: int(1) } };
const DEFAULTS = { enabled: true, minFindings: 3, maxIdeas: 3, tokenCap: 12000, timeoutSeconds: 60 };

module.exports = { SCHEMA, DEFAULTS };
