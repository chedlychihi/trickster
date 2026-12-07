// `trickster switch [<name> [<value>|--clear]]`: list, print, set or clear the clone's owner switches (#749, docs/specs/local-gate-switch.md).
// Only bin/trickster.js calls main; the owner's proof is Claude Code's Allow prompt on the verb, as for `trickster profile`.
const { execFileSync } = require("node:child_process");
const Switches = require("../lib/switches");

const USAGE = "trickster switch: usage: trickster switch [<name> [<value>|--clear]]";
const fail = (text) => Object.assign(new Error(text), { plain: true });

function parse(args) {
  if (!args.length) return {};
  if (args[0].startsWith("--")) throw fail(USAGE);
  const row = Switches.SWITCHES.find((one) => one.name === args[0]);
  if (!row && Switches.SWITCHES.some((one) => one.name === args[1])) throw fail(USAGE); // the name is the first argument
  if (!row) throw fail(`trickster switch: unknown switch "${args[0]}"; choose ${Switches.SWITCHES.map((one) => one.name).join(", ")}`);
  if (args.length > 2) throw fail(`trickster switch: unexpected argument "${args[2]}"`);
  if (args.length === 1) return { row };
  if (args[1] === "--clear") return { row, clear: true };
  if (args[1].startsWith("--")) throw fail(`trickster switch: unexpected argument "${args[1]}"`);
  try { return { row, value: Switches.parseValue(row, args[1]) }; } catch (error) { throw fail(`trickster switch: ${error.message}`); }
}

function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const started = Date.now();
  try {
    const options = parse(args);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
    const config = require("../lib/config-base").loadBaseConfig(root);
    if (!options.row) { Switches.list(root, config).forEach((line) => out(line)); return 0; }
    if (options.clear || options.value !== undefined) {
      const dir = require("../lib/main-checkout").stateDir(root, { config });
      const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(dir, started, [], Infinity);
      const { from, to, row } = Switches.change(root, { dir, name: options.row.name, value: options.value, clear: options.clear, agent });
      out(Switches.switchLine(root, row.name));
      if (to !== row.default) out(`looser: ${row.looser}. Restore with trickster switch ${row.name} --clear`);
      return 0;
    }
    out(Switches.switchLine(root, options.row.name));
    return 0;
  } catch (error) { err(error.plain ? error.message : `trickster switch: ${error.message}`); return 1; }
}

module.exports = { main };
