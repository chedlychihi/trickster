// The merge journeys' project (test/helpers/merge-train.js) on the GitHub CI route: prGate.ci "github", the generated
// workflow on the base, the saved pin and a fast clock for the CI wait.
const { train } = require("./merge-train");
const { savedPin, publicEnv, flowFiles } = require("./ci-flow");
const { fastClock, NAMES } = require("./ci-clock");

const GITHUB = { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 };

function gtrain(t, prs, { prGate = GITHUB, on, base = {}, ...opts } = {}) {
  const p = train(t, prs, { prGate, base: { ...flowFiles(), ...base }, ...opts });
  savedPin(p.main);
  Object.assign(p.env, publicEnv(), { FAKE_GH_CI: "1" });
  fastClock(p, on);
  return p;
}

module.exports = { gtrain, GITHUB };
