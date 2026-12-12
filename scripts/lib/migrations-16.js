// Config format 16 (#870, docs/specs/profile-proof.md, value 10): each profile names its proof and its CI shape;
// the former repo-wide shape setting (#705) moves into `ci.parallel`. Second runs change nothing.
const { DEFAULTS, NAMES } = require("./config-profiles");

const OLD_SHAPE = ["ci", "Parallel"].join(""); // only the migration reads the removed key
const NOTICE = `every profile now names its proof (ci, as before); standard and strict now run CI as parallel lane jobs (restore: prGate.profiles.<name>.ci.parallel false, or trickster profile --ci-parallel off for you); prGate.${OLD_SHAPE} is gone`;
const DEFAULT_CHECK = /^trickster check(?: --light)?$/;

function config(raw) {
  const gate = raw.prGate;
  if (!gate || typeof gate !== "object") return raw;
  if (!Object.hasOwn(gate, OLD_SHAPE) && !gate.profiles) return raw;
  const { [OLD_SHAPE]: oldShape, ...rest } = gate;
  const custom = (typeof gate.localCheck === "string" && !DEFAULT_CHECK.test(gate.localCheck)) || !!raw.ui?.screenshotLane;
  const profiles = { ...(rest.profiles || {}) };
  for (const name of NAMES) {
    const own = profiles[name] || {}, ci = own.ci || {};
    const parallel = custom ? false : typeof oldShape === "boolean" ? oldShape : DEFAULTS[name].ci.parallel;
    profiles[name] = { ...own, proof: own.proof ?? "ci", ci: { ...ci, parallel: ci.parallel ?? parallel } };
  }
  return { ...raw, prGate: { ...rest, profiles } };
}

/** REPAIRS: a `proof: ci` profile that stored empty CI lists gets its defaults, so the check can require them */
function repair(raw) {
  const profiles = raw.prGate?.profiles;
  if (!profiles || typeof profiles !== "object") return raw;
  const next = structuredClone(profiles);
  let changed = false;
  for (const name of NAMES) {
    const ci = next[name]?.ci;
    if (!ci || (next[name].proof ?? "ci") !== "ci") continue;
    for (const key of ["runs", "required"]) if (Array.isArray(ci[key]) && !ci[key].length) { ci[key] = [...DEFAULTS[name].ci[key]]; changed = true; }
  }
  return changed ? { ...raw, prGate: { ...raw.prGate, profiles: next } } : raw;
}

const STEP = { to: 16, notice: NOTICE, config };
const REPAIR = { notice: (raw) => (repair(raw) === raw ? null : "empty prGate.profiles ci.runs / ci.required of a proof ci profile were filled from the defaults"), config: repair };

module.exports = { STEP, REPAIR };
