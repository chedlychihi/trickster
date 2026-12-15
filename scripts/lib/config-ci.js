// prGate.ci / prGate.ciWaitMinutes (docs/specs/ci-route.md, value 1): where the merge gate's checks run, and how long
// a merge waits for GitHub's. config.js spreads the keys and defaults into prGate. Tests: test/ci-route.test.js.
// #957: which systems each check runs on (docs/specs/ci-systems.md, value 1); read by lib/ci-systems.js only
const system = { type: "string", test: (value) => ["linux", "windows"].includes(value), says: "unknown CI system" };
const ciSystems = { type: "object", required: [], keys: Object.fromEntries(["build", "pr", "main", "nightly", "merge"].map((key) => [key, { type: "array", items: system }])) };
const SCHEMA = { ciSystems, ci: { type: "enum", values: ["local", "github"] }, ciWaitMinutes: { type: "integer", min: 1, max: 120 },
  ciJobMinutes: { type: "integer", min: 5, max: 120 } }; // #751: the generated job's limit; no default (#699)
const DEFAULTS = { ci: "local", ciWaitMinutes: 30 };
// The check names of the generated workflow's matrix, and the exemption list of required-ci-run.md (A13): a generated
// name outside the base's `requiredChecks` never blocks, so a new entry here changes who blocks (a merge-gate change).
const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];

/** ci "github" needs one generated name in the list (the pick); both is accepted, a name outside the two as today */
function errors(prGate) {
  const empty = Object.entries(prGate?.ciSystems || {}).filter(([, list]) => !list.length).map(([key]) => `prGate.ciSystems.${key}: name linux, windows or both`);
  if (empty.length) return empty;
  const proofs = Object.values(require("./config-profiles").withDefaults(prGate?.profiles)).filter((one) => one && typeof one === "object").map((one) => one.proof);
  if (prGate?.ci !== "github" || NAMES.some((name) => (prGate.requiredChecks || []).includes(name)) || proofs.every((proof) => proof !== "ci")) return [];
  return [`prGate.requiredChecks: prGate.ci "github" needs one of ${NAMES.map((name) => JSON.stringify(name)).join(", ")}`];
}

/** "required" (in the base's full list), "non-required" (a generated name outside it, of workflow trickster-ci, linked to
 * this repository's runs) or "other". entry: { name, workflow, link }. No repo "<owner>/<name>" or no list: never non-required */
function kindOf({ name, workflow, link } = {}, list, repo) {
  if (!Array.isArray(list)) return "other";
  if (list.includes(name)) return "required";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return "other";
  const mine = `https://github.com/${repo}/actions/runs/`.toLowerCase();
  // a lane job of the parallel form (value 4): non-required when its system's result job is not in the list
  const lane = /^lane [\w.-]+ \((ubuntu|windows)-latest\)$/.exec(name || "");
  const named = NAMES.includes(name) || (lane && !list.includes(`check (${lane[1]}-latest)`));
  return named && workflow === "trickster-ci" && String(link).toLowerCase().startsWith(mine) ? "non-required" : "other";
}

// #677 C1, C3: on a GitHub-route merge a strict profile also requires the systems of its `ci.required`
const KEY = "(strict: prGate.profiles.strict.ci.required)";
const RUN_OF = { linux: NAMES[0], windows: NAMES[1] };
/** The generated names `profile` adds to the base's list */
const strictAdds = (prGate, { name, knobs }) => (name !== "strict" ? [] : knobs.ci.required.filter((one) => !prGate.prRuns || prGate.prRuns.includes(one)).map((one) => RUN_OF[one]).filter((one) => !prGate.requiredChecks.includes(one)));
/** `gate` with `added` in the one list every check reader takes (kindOf unchanged) */
const requiring = (gate, added) => ({ ...gate, config: { ...gate.config, prGate: { ...gate.config.prGate, requiredChecks: [...gate.config.prGate.requiredChecks, ...added] } } });
/** A refusal that names a run only strict asks for says which key asks for it */
const keyed = (text, added) => (added.some((one) => String(text).includes(one)) ? `${text} ${KEY}` : text);

module.exports = { SCHEMA, DEFAULTS, NAMES, errors, kindOf, strictAdds, requiring, keyed, KEY };
