// A product timeout scaled by TRICKSTER_LOAD_FACTOR (#323): the lanes set it to 3 on a CPU-capped machine.
/** the factor: a number >= 1; unset, empty, below 1 or not a number mean 1 */
function loadFactor(env = process.env) {
  const factor = Number(env.TRICKSTER_LOAD_FACTOR);
  return Number.isFinite(factor) && factor >= 1 ? factor : 1;
}

/** `ms` times the factor, rounded */
const scaled = (ms, env = process.env) => Math.round(ms * loadFactor(env));

module.exports = { loadFactor, scaled };
