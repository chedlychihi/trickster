// Clone settings: owner writes, every caller can inspect. The command's module repeats the owner check for script callers.
const { execFileSync } = require("node:child_process");
const Settings = require("../lib/settings");
const USAGE = "trickster set <key> <value> | set --unset <key> | set --reset | unset <key> | settings [--json]";

function main(verb, args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  try {
    let options;
    if (verb === "settings") {
      if (args.length && !(args.length === 1 && args[0] === "--json")) throw new Error(USAGE);
    } else if (verb === "unset" && args.length === 1 && !args[0].startsWith("--")) options = { key: args[0], clear: true };
    else if (verb === "set" && args.length === 1 && args[0] === "--reset") options = { reset: true };
    else if (verb === "set" && args.length === 2 && args[0] === "--unset") options = { key: args[1], clear: true };
    else if (verb === "set" && args.length === 2 && !args[0].startsWith("--")) options = { key: args[0], value: Settings.parseValue(args[1]) };
    else throw new Error(USAGE);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "pipe"] }).trim();
    if (options) {
      const changed = Settings.change(root, { ...options, args: [`clone-${verb}`, ...args] });
      out(options.reset ? "clone settings reset" : options.clear ? `${changed.key}: unset` : `${changed.key} ${JSON.stringify(changed.value)} (clone)`);
    } else if (args[0] === "--json") out(JSON.stringify(Settings.details(root), null, 2));
    else Settings.lines(root).forEach((line) => out(line));
    return 0;
  } catch (error) { err(error.message); return 1; }
}

module.exports = { main };
