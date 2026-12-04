// prGate.ci / prGate.ciWaitMinutes (docs/specs/ci-route.md, value 1): where the merge gate's checks run, and how long
// a merge waits for GitHub's. config.js spreads the keys and defaults into prGate. Tests: test/ci-route.test.js.
const SCHEMA = { ci: { type: "enum", values: ["local", "github"] }, ciWaitMinutes: { type: "integer", min: 1, max: 120 } };
const DEFAULTS = { ci: "local", ciWaitMinutes: 30 };
// the check names of the generated workflow's matrix
const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];

/** ci "github" needs every generated name required: an empty list, or one edited down to an always-green name, is refused */
function errors(prGate) {
  if (prGate?.ci !== "github") return [];
  return NAMES.filter((name) => !(prGate.requiredChecks || []).includes(name))
    .map((name) => `prGate.requiredChecks: prGate.ci "github" needs ${JSON.stringify(name)}`);
}

module.exports = { SCHEMA, DEFAULTS, NAMES, errors };
