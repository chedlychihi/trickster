// Config and state migrations (spec Flow 7), run by `trickster update` of the newer version: every step whose `to` is
// past the config's `version` migrates the config, past the state's format (<state>/format.json) the state folder.
// A step: { to, notice, config(raw) → raw, state(stateDir) }; `to` counts up to config.js FORMAT, one step per format.
// Tests: test/journeys/update.test.js (its fixture ships a step).
const MIGRATIONS = [];

module.exports = { MIGRATIONS };
