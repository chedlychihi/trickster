// Linux and Windows per check (docs/specs/ci-systems.md, #957): the one reader of which systems each check runs on
// (default, then the config's prGate.ciSystems, then the repository variable) and of what a merge waits for.
const { execFileSync } = require("node:child_process");
const { ghRun } = require("./gh");
const { words } = require("./config-profiles");

const SYSTEMS = ["linux", "windows"];
const CHECKS = ["build", "pr", "main", "nightly"];
const KEYS = [...CHECKS, "merge"];
const VARIABLE = "TRICKSTER_CI_SYSTEMS";
const RUN_OF = { linux: "check (ubuntu-latest)", windows: "check (windows-latest)" };
const DEFAULT = { build: ["linux"], pr: ["linux"], main: SYSTEMS, nightly: SYSTEMS };
const FLOW = ".github/workflows/trickster-ci.yml";
const ordered = (list) => SYSTEMS.filter((one) => list.includes(one));
const valid = (list) => Array.isArray(list) && list.length > 0 && list.every((one) => SYSTEMS.includes(one));

/** The variable's text → { value: the checks it sets, note: why it is not used }. Blank is a missing variable; one bad part drops all */
function parse(text) {
  const broken = { value: {}, note: `${VARIABLE} on GitHub is broken and not used: the config counts` };
  if (!String(text ?? "").trim()) return { value: {}, note: "" };
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object" && !Array.isArray(value) && Object.entries(value).every(([key, list]) => KEYS.includes(key) && valid(list))) return { value, note: "" };
  } catch { return broken; } // not JSON
  return broken;
}

function chosen(config, value, key) {
  if (value[key]) return { systems: ordered(value[key]), source: "GitHub" };
  const own = config.prGate.ciSystems?.[key];
  return own ? { systems: ordered(own), source: "config" } : null;
}

function systemsFor({ config, variable, check }) {
  const { value, note } = parse(variable);
  return { ...(chosen(config, value, check) || { systems: [...DEFAULT[check]], source: "default" }), note };
}

/** The systems of `merge` that `pr` runs; none of them: every system `pr` runs. Never empty */
function mergeSystems({ config, variable }) {
  const { value, note } = parse(variable);
  const named = SYSTEMS.filter((one) => (config.prGate.requiredChecks || []).includes(RUN_OF[one]));
  const wanted = chosen(config, value, "merge") || { systems: named, source: "default" };
  const pr = systemsFor({ config, variable, check: "pr" }).systems;
  const both = pr.filter((one) => wanted.systems.includes(one));
  return { systems: both.length ? both : pr, source: wanted.source, note };
}

/** The variable's value in `repo`, undefined when there is none (GitHub's 404 alone); anything else throws */
function readVariable(root, repo) {
  let why;
  try {
    const run = ghRun(["api", `repos/${repo}/actions/variables/${VARIABLE}`], { cwd: root, timeout: 15000 });
    if (run.status !== 0 && /HTTP 404/.test(run.stderr)) return undefined;
    if (run.status === 0) {
      const { value } = JSON.parse(run.stdout);
      if (typeof value === "string") return value;
    }
    why = String(run.stderr || "no value in GitHub's answer").trim().split(/\r?\n/)[0];
  } catch (error) { why = error.message; }
  throw new Error(`the GitHub variable ${VARIABLE} was not read (${why.replace(/[\x00-\x1f\x7f-\x9f]/g, "")})`);
}

/** The first of `branches` that has the workflow file, when that file is from before this story (it reads no systems, so it
 * runs what it did before), else "" */
function older(root, ...branches) {
  const show = (ref) => execFileSync("git", ["show", `${ref}:${FLOW}`], { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  for (const branch of branches) for (const ref of [`refs/remotes/origin/${branch}`, `refs/heads/${branch}`]) {
    try { return show(ref).includes(`vars.${VARIABLE}`) ? "" : branch; } catch { continue; } // no such ref or file
  }
  return "";
}

/** `gate` as `check` ("merge", or "build" for a draft) waits: the systems' names in requiredChecks, `prRuns` for strict's adds.
 * A list that names no system, with no set choice, stays as it is */
function apply(gate, variable, check = "merge") {
  const { config } = gate, list = config.prGate.requiredChecks, names = Object.values(RUN_OF);
  const { systems } = check === "merge" ? mergeSystems({ config, variable }) : systemsFor({ config, variable, check });
  const set = list.some((one) => names.includes(one)) || chosen(config, parse(variable).value, check);
  const requiredChecks = set ? [...list.filter((one) => !names.includes(one)), ...systems.map((one) => RUN_OF[one])] : list;
  const prRuns = systemsFor({ config, variable, check: "pr" }).systems;
  return { ...gate, config: { ...config, prGate: { ...config.prGate, requiredChecks, prRuns } } };
}

/** apply() for a merge: reads the variable now; unreadable or broken refuses, since the config may ask for less than the owner chose */
function atMerge(root, repo, gate, base) {
  if (gate.config.prGate.ci !== "github" || older(root, base)) return gate;
  const variable = readVariable(root, repo);
  if (parse(variable).note) throw new Error(`the GitHub variable ${VARIABLE} is broken: nothing merged. Set it again, or take it away with profile --ci default`);
  return apply(gate, variable);
}

/** The check profile's line, naming the systems `pr` runs (value 3) */
const profileLine = (name, config) => words(name, config.prGate.profiles[name], systemsFor({ config, check: "pr" }).systems);

module.exports = { SYSTEMS, CHECKS, KEYS, VARIABLE, RUN_OF, FLOW, profileLine, parse, systemsFor, mergeSystems, readVariable, older, apply, atMerge };
