// prGate.ci / prGate.ciWaitMinutes (docs/specs/ci-route.md, value 1): where the merge gate's checks run, and how long
// a merge waits for GitHub's. config.js spreads the keys and defaults into prGate. Tests: test/ci-route.test.js.
const SCHEMA = { ci: { type: "enum", values: ["local", "github"] }, ciWaitMinutes: { type: "integer", min: 1, max: 120 },
  ciJobMinutes: { type: "integer", min: 5, max: 120 } }; // #751: the generated workflow's timeout-minutes
const DEFAULTS = { ci: "local", ciWaitMinutes: 30, ciJobMinutes: 30 };
// The check names of the generated workflow's matrix, and the exemption list of required-ci-run.md (A13): a generated
// name outside the base's `requiredChecks` never blocks, so a new entry here changes who blocks (a merge-gate change).
const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];

/** ci "github" needs one generated name in the list (the pick); both is accepted, a name outside the two as today */
function errors(prGate) {
  if (prGate?.ci !== "github" || NAMES.some((name) => (prGate.requiredChecks || []).includes(name))) return [];
  return [`prGate.requiredChecks: prGate.ci "github" needs one of ${NAMES.map((name) => JSON.stringify(name)).join(", ")}`];
}

/** "required" (in the base's full list), "non-required" (a generated name outside it, of workflow trickster-ci, linked to
 * this repository's runs) or "other". entry: { name, workflow, link }. No repo "<owner>/<name>" or no list: never non-required */
function kindOf({ name, workflow, link } = {}, list, repo) {
  if (!Array.isArray(list)) return "other";
  if (list.includes(name)) return "required";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return "other";
  const mine = `https://github.com/${repo}/actions/runs/`.toLowerCase();
  return NAMES.includes(name) && workflow === "trickster-ci" && String(link).toLowerCase().startsWith(mine) ? "non-required" : "other";
}

module.exports = { SCHEMA, DEFAULTS, NAMES, errors, kindOf };
