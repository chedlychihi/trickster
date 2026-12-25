// `trickster show [--story <id> | --detect]` (#1317, docs/specs/allow-questions.md value 1): the settings in one read that
// no ask rule matches: the lines of switch, work and profile under their names. Test: test/unit/show.test.js.
const USAGE = "trickster show: usage: trickster show [--story <id> | --detect]";

function main(args, io = {}) {
  const { out = console.log, err = console.error } = io;
  if (args.length === 1 && args[0] === "--detect") return require("../install/setup").main(args, io);
  if (args.length && !(args.length === 2 && args[0] === "--story")) { err(USAGE); return 1; }
  let code = 0;
  for (const [name, words] of [["switch", []], ["work", []], ["profile", args]]) {
    out(`[${name}]`);
    code = Math.max(code, require(`../${name}/cli`).main(words, { ...io, out, err }));
  }
  return code;
}

module.exports = { main };
