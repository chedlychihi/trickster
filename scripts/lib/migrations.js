// Config and state migrations (spec Flow 7), run by `trickster update` of the newer version: every step whose `to` is
// past the config's `version` migrates the config, past the state's format (<state>/format.json) the state folder.
// A step: { to, notice, config(raw) → raw, state(stateDir) }; `to` counts up to config.js FORMAT, one step per format.
// Tests: test/journeys/update.test.js (its fixture ships a step).
// REPAIRS: { notice(raw) → text | null, config(raw) → raw } run by every update whatever the format (a second run
// changes nothing): a config the format allowed that a later check refuses. Tests: test/extensions-review.test.js.
const MIGRATIONS = [];

const FACT_KINDS = require("../story/facts").KINDS;
/** The endsWith of the config's stage extensions that is no core fact kind and no fact extension */
function unknownEnds(raw) {
  const extensions = Array.isArray(raw.extensions) ? raw.extensions : [];
  const facts = new Set(extensions.filter((one) => one?.kind === "fact").map((one) => one.name));
  const ends = extensions.filter((one) => one?.kind === "stage" && typeof one.endsWith === "string").map((one) => one.endsWith);
  return [...new Set(ends.filter((name) => !FACT_KINDS.includes(name) && !facts.has(name)))];
}
const REPAIRS = [{
  notice: (raw) => { const names = unknownEnds(raw); return names.length ? `a stage's endsWith is a fact kind now: added the fact extension ${names.join(", ")}` : null; },
  config: (raw) => { const names = unknownEnds(raw); return names.length ? { ...raw, extensions: [...raw.extensions, ...names.map((name) => ({ kind: "fact", name }))] } : raw; },
}];

module.exports = { MIGRATIONS, REPAIRS };
