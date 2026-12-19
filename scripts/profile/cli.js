// `trickster profile`: inspect or choose the clone's or a story's check profile. Gates adopt it in b2/b3.
const { execFileSync } = require("node:child_process");
const Profile = require("../lib/profile");
const { NAMES } = require("../lib/config-profiles");
const Ci = require("./ci");

function parse(args) {
  const options = {};
  if (args[0] === "--ci") return { ci: args.slice(1), story: null };
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (arg === "--story" || arg === "--proof" || arg === "--ci-parallel") {
      if (options.clear && arg !== "--story") { (options.unset ??= []).push(arg === "--proof" ? "proof" : "parallel"); continue; }
      if (Object.hasOwn(options, arg) || !args[at + 1] || args[at + 1].startsWith("--")) throw new Error(`${arg}: supply one value`);
      options[arg] = args[++at];
    } else if (arg === "--clear" && !options.clear) {
      if (at !== 0) throw new Error("usage: the profile name or --clear must be the first argument");
      options.clear = true;
    } else if (!arg.startsWith("--") && options.name === undefined) {
      if (at !== 0) throw new Error("usage: the profile name or --clear must be the first argument");
      options.name = arg;
    }
    else throw new Error(`unexpected argument ${JSON.stringify(arg)}`);
  }
  if (options.unset && new Set(options.unset).size !== options.unset.length) throw new Error("--clear: each option once");
  if (options.name && !NAMES.includes(options.name)) throw new Error(`unknown profile ${JSON.stringify(options.name)}; choose ${NAMES.join(", ")}`);
  if (options.name && options.clear) throw new Error("choose a profile name or --clear");
  return { name: options.name, story: options["--story"] ?? null, clear: !!options.clear, proof: options["--proof"], parallel: options["--ci-parallel"], unset: options.unset || [] };
}

/** The values of --proof and --ci-parallel (checked after the agent refusal, which holds for every value) */
function knobValues({ proof, parallel }) {
  const set = {};
  if (proof !== undefined) {
    if (!require("../ship/proof").MODES.includes(proof)) throw new Error(`--proof ${JSON.stringify(proof)}: choose ci, local or train`);
    set.proof = proof;
  }
  if (parallel !== undefined) {
    if (!["on", "off"].includes(parallel)) throw new Error(`--ci-parallel ${JSON.stringify(parallel)}: choose on or off`);
    set.parallel = parallel === "on";
  }
  return set;
}

/** Describe the actual knobs lowered by this choice, including custom definitions. */
function looser(table, from, to) {
  const a = table[from], b = table[to], changes = [];
  for (const [key, order] of [["local", ["none", "affected", "full"]], ["review", ["none", "one", "risky"]]]) {
    if (order.indexOf(a[key]) > order.indexOf(b[key])) changes.push(`${key}: ${a[key]} -> ${b[key]}`);
  }
  for (const key of ["runs", "required"]) if (a.ci[key].some((system) => !b.ci[key].includes(system))) {
    changes.push(`ci ${key}: ${a.ci[key].join(", ") || "off"} -> ${b.ci[key].join(", ") || "off"}`);
  }
  return changes;
}

function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const started = Date.now();
  try {
    const options = parse(args);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
    const config = Ci.configOf(root, !!options.ci || !(options.name || options.clear || options.proof !== undefined || options.parallel !== undefined));
    const { stateDir, trustDir } = require("../lib/main-checkout");
    const dir = stateDir(root, { config }), trust = trustDir(root);
    if (options.ci) { // #957: the owner's alone, refused before GitHub is asked anything
      const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(dir, started, ["profile", ...args], undefined, true);
      if (agent) throw new Error("only the owner chooses which systems CI runs; an agent may only print");
      if (require("../lib/workflow-mode").currentMode(root, config) === "Away") throw new Error("Away holds this change: run it when you are back");
      Ci.change(root, config, options.ci, out);
      return 0;
    }
    if (options.story != null) {
      if (!/^\d+$/.test(options.story) || !Profile.storyOf(dir, options.story)) throw new Error(`unknown story id ${JSON.stringify(options.story)}`);
      options.story = Number(options.story);
    }
    const table = config.prGate.profiles;
    let result;
    if (options.name || options.clear || options.proof !== undefined || options.parallel !== undefined) {
      // Profile choices retain agent attribution regardless of how long a suspended call took to resume.
      const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(dir, started, ["profile", ...args]);
      if (agent && (options.proof !== undefined || options.parallel !== undefined || options.unset.length)) throw new Error("only the owner chooses a proof or the CI shape; an agent may not use --proof or --ci-parallel");
      result = Profile.change(trust, { ...options, set: knobValues(options), dir, table, agent, warn: err });
    }
    const state = Profile.readState(trust, dir, err);
    const chosen = result?.to || Profile.current(table.default, state, options.story, err);
    const knobs = table[chosen.name];
    const shape = require("../ship/proof").settle({ gate: config.prGate, table, chosen: chosen.name, done: chosen.name, overrides: Profile.overridesOf(state, options.story) });
    out(`profile: ${chosen.name} (source: ${chosen.source}) · proof ${shape.proof} · parallel ${shape.parallel ? "on" : "off"}`);
    out(`local: ${knobs.local}`);
    out(`ci runs: ${knobs.ci.runs.join(", ")}`);
    out(`ci required: ${knobs.ci.required.join(", ")}`);
    out(`review: ${knobs.review}`);
    out(`proof: ${shape.proof} (${shape.proofWhy})`);
    out(`parallel: ${shape.parallel ? "on" : "off"} (${shape.parallelWhy})`);
    if (result?.kept) out(`overrides kept: the later name keeps them (clear one with --clear --proof or --clear --ci-parallel)`);
    if (!result) Ci.show(root, config).forEach((line) => out(line));
    const changes = result ? looser(table, result.from.name, result.to.name) : [];
    if (changes.length) out(`looser: ${changes.join("; ")}. Restore with trickster profile ${result.from.name}${options.story == null ? "" : ` --story ${options.story}`}`);
    return 0;
  } catch (error) { err(`trickster profile: ${error.message}`); return 1; }
}

module.exports = { main };
