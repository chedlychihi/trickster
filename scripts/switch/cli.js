// `trickster switch [<name> [<value>|--clear]]`: list, print, set or clear the clone's owner switches (#749).
// Only bin/trickster.js calls main; the owner's proof is their own terminal or the chat words (#998).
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
  try {
    const options = parse(args);
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
    const config = require("../lib/config-base").loadBaseConfig(root);
    if (!options.row) { Switches.list(root, config).forEach((line) => out(line)); return 0; }
    if (options.clear || options.value !== undefined) {
      const { from, to, row } = Switches.change(root, { name: options.row.name, value: options.value, clear: options.clear, args: ["switch", ...args] }); // change() checks the caller itself
      out(Switches.switchLine(root, row.name));
      if (to !== row.default) out(`${row.stricter ? "stricter" : "looser"}: ${row.looser}. Restore with trickster switch ${row.name} --clear`);
      const note = require("../ship/auto-merge").riskyNote({ root, config }, row.name, to);
      if (note) out(note);
      return 0;
    }
    out(Switches.switchLine(root, options.row.name));
    return 0;
  } catch (error) { err(error.plain ? error.message : `trickster switch: ${error.message}`); return 1; }
}

module.exports = { main };
