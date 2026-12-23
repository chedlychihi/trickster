// Clone settings: owner writes, every caller can inspect. The command's module repeats the owner check for script callers.
const { execFileSync } = require("node:child_process");
const Settings = require("../lib/settings");
const USAGE = "trickster set <key> <value> | set --unset <key> | set --reset | unset <key> | settings [--json] | settings|set --ready [<set>] [<id>=<option> …] [--json]";

const topOf = (cwd) => execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "pipe"] }).trim();

/** #1211: `settings --ready` shows (also before git and a config exist), `set --ready` writes, for the owner only */
function ready(verb, words, { cwd, out }) {
  const Ready = require("./ready");
  if (verb === "set") {
    if (!words.length) throw new Error(USAGE);
    const root = topOf(cwd);
    require("../lib/switches").requireOwner(root, { args: ["clone-set", "--ready", ...words], refusal: "only the owner changes clone settings: an agent may only print them" });
    return Ready.run(root, words, { write: true, out });
  }
  let root = cwd;
  try { root = topOf(cwd); } catch (error) { if (error.status !== 128) throw error; } // 128: no git yet, the shipped defaults
  const rest = words.filter((word) => word !== "--json");
  if (rest.length === words.length) return Ready.run(root, rest, { write: false, out });
  out(JSON.stringify(Ready.json(root, rest), null, 2));
  return 0;
}

function main(verb, args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  try {
    let options;
    if (args[0] === "--ready" && (verb === "settings" || verb === "set")) return ready(verb, args.slice(1), { cwd, out });
    if (verb === "settings") {
      if (args.length && !(args.length === 1 && args[0] === "--json")) throw new Error(USAGE);
    } else if (verb === "unset" && args.length === 1 && !args[0].startsWith("--")) options = { key: args[0], clear: true };
    else if (verb === "set" && args.length === 1 && args[0] === "--reset") options = { reset: true };
    else if (verb === "set" && args.length === 2 && args[0] === "--unset") options = { key: args[1], clear: true };
    else if (verb === "set" && args.length === 2 && !args[0].startsWith("--")) options = { key: args[0], value: Settings.parseValue(args[1]) };
    else throw new Error(USAGE);
    const root = topOf(cwd);
    if (options) {
      const changed = Settings.change(root, { ...options, args: [`clone-${verb}`, ...args] });
      out(options.reset ? "clone settings reset" : options.clear ? `${changed.key}: unset` : `${changed.key} ${JSON.stringify(changed.value)} (clone)`);
    } else if (args[0] === "--json") out(JSON.stringify(Settings.details(root), null, 2));
    else {
      Settings.lines(root).forEach((line) => out(line));
      const lib = require("../lib/config");
      out(require("../story/builder-check").placeOf(root, lib.loadConfig(root) || lib.withDefaults({})).line);
    }
    return 0;
  } catch (error) { err(error.message); return 1; }
}

module.exports = { main };
