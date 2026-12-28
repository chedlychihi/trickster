// Check profile definitions (#641): optional keys, merged down to each profile's CI keys.
const NAMES = ["quick", "standard", "strict"];
const DEFAULTS = {
  default: "standard",
  quick: { proof: "ci", local: "none", ci: { runs: ["linux"], required: ["linux"], parallel: false }, review: "none" },
  standard: { proof: "ci", local: "affected", ci: { runs: ["linux", "windows"], required: ["linux"], parallel: true }, review: "one" },
  strict: { proof: "ci", local: "full", ci: { runs: ["linux", "windows"], required: ["linux", "windows"], parallel: true }, review: "risky" },
};
const choice = (values) => ({ type: "enum", values });
const object = (keys) => ({ type: "object", keys, required: [] });
const systems = { type: "array", items: { type: "string", test: (value) => ["linux", "windows"].includes(value), says: "unknown CI system" } };
const limit = { type: "integer", min: 5, max: 120 }; // #699: the generated job's timeout-minutes per system
const profile = object({ proof: choice(require("../ship/proof").MODES), local: choice(["full", "affected", "none"]),
  ci: object({ runs: systems, required: systems, parallel: { type: "boolean" }, minutes: object({ linux: limit, windows: limit }), partMinutes: { type: "integer", min: 0 } }), review: choice(["none", "one", "risky"]) });
const SCHEMA = object({ default: choice(NAMES), ...Object.fromEntries(NAMES.map((name) => [name, profile])) });

const DEFAULT_CHECK = /^trickster check(?: --light)?$/;
/** `config`: the whole config; a custom local check or a screenshot lane turns the unstated parallel default off (a lane job never runs them) */
function withDefaults(raw = {}, config = {}) {
  const table = structuredClone(DEFAULTS), custom = !DEFAULT_CHECK.test(config.prGate?.localCheck ?? "trickster check") || config.ui?.screenshotLane;
  table.default = raw.default ?? table.default;
  for (const name of NAMES) table[name] = { ...table[name], ...structuredClone(raw[name]), ci: { ...table[name].ci, ...(custom && { parallel: false }), ...structuredClone(raw[name]?.ci) } };
  // #677 C2: strict's default never names a system outside the stored runs, so no stored config is refused
  if (!raw.strict?.ci?.required) table.strict.ci.required = table.strict.ci.required.filter((one) => table.strict.ci.runs.includes(one));
  return table;
}

/** Cross-key refusals, after the schema has checked the types. */
function errors(gate = {}, raw = {}) {
  const table = withDefaults(gate.profiles);
  const bad = [];
  for (const name of NAMES) {
    const { local, ci, proof } = table[name], at = `prGate.profiles.${name}`;
    for (const system of ci.required) if (!ci.runs.includes(system)) bad.push(`${at}.ci.required: ${system} is outside ci.runs`);
    if (gate.profiles?.[name]?.ci?.parallel === true && ci.parallel && (!/^trickster check(?: --light)?$/.test(gate.localCheck ?? "trickster check") || raw.ui?.screenshotLane)) bad.push(`${at}.ci.parallel: true is refused with a custom prGate.localCheck or ui.screenshotLane (a lane job never runs them); use false`);
    if (proof === "ci" && !ci.runs.length && local === "none") bad.push(`${at}: CI off and local none leave no real test run; choose local affected or full`);
  }
  return bad;
}

/** `trickster update`: one line when a stored strict.ci.required leaves a system of strict.ci.runs out, else null */
function strictNote(raw = {}) {
  const { runs, required } = withDefaults(raw).strict.ci;
  if (runs.every((one) => required.includes(one))) return null;
  return `strict requires only ${required.join(" and ") || "the base's list"}; to require both, store them in prGate.profiles.strict.ci.required`;
}

const LOCAL = { full: "every lane runs on this PC", affected: "the affected lanes run on this PC", none: "nothing runs on this PC" };
const REVIEW = { none: "no review", one: "one review", risky: "review by risk" };
/** A profile's settings in words, with where to change them (docs/specs/setup-sweep.md, value 3) */
const words = (name, { proof, local, ci, review }, pr = ci.runs) => `Check profile ${name}: ${LOCAL[local]}; proof ${proof}, CI shape ${ci.parallel ? "parallel lane jobs" : "one serial job"}; with GitHub CI, ${(ci.runs.length && pr.join(" and ")) || "nothing"} runs and ${ci.required.join(" and ") || "nothing"} blocks; ${REVIEW[review]}. Change it: trickster profile <name> (this clone), prGate.profiles in trickster.config.json (everyone).`;

module.exports = { NAMES, DEFAULTS, SCHEMA, withDefaults, errors, words, strictNote };
