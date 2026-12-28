// #1184: what one command writes, removes or moves, read from its words (own-folders.js judges the paths).
const { program, writeTargets, PARAM_VALUES } = require("./git-flags-parse");

const COPY = { cp: "cp", copy: "cp", install: "cp", cpi: "copy-item", "copy-item": "copy-item" }; // only the target counts
const CONTENT = new Set(["set-content", "add-content", "out-file", "new-item", "sc", "ac", "ni", "tee-object"]); // the value is data
const REMOVE = new Set(["rm", "rmdir", "rd", "del", "erase", "ri", "remove-item", "unlink", "shred", "rimraf"]);
const MOVE = new Set(["mv", "move", "ren", "rename", "mi", "rni", "move-item", "rename-item"]);
const OTHER = new Set(["tee", "truncate", "touch", "ln", "clear-content", "clc", "xcopy", "robocopy"]);
// switches and target parameters; with any other one (an abbreviation) a cmdlet's values cannot be told from its targets
const PLAIN_PARAMS = /^-(?:path|literalpath|filepath|destination|name|force|recurse|passthru|confirm|whatif|nonewline|append|noclobber|container|verbose|debug)$/i;

/** The paths among a command's arguments: parameter values that are data left out */
function pathsOf(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const inline = /^(-\w+)[:=](.*)$/.exec(args[i]);
    if (PARAM_VALUES.has((inline?.[1] ?? args[i]).toLowerCase())) { if (!inline) i++; }
    else if (inline) out.push(inline[2]);
    else if (!args[i].startsWith("-")) out.push(args[i]);
  }
  return out;
}

const literal = (text) => /^[\p{L}\p{N}._*-]+$/u.test(text || ""); // a list of what may stand, never of what may not
/** Only this form narrows a removal to a name: `find <path…> -name <pattern> [-type x] -delete | -exec rm <flags> {} +` */
function findName(args) {
  const found = /^(?:(?![-!(]|\\\()[^\0]*\0)*?(?:-type\0\w\0)?-i?name\0([^\0]*)\0(?:-type\0\w\0)?(?:-delete|-exec(?:dir)?\0rm(?:\0(?:-[rRfvi]+|\{\}|\+|\\;|;))*)\0$/.exec(args.map((one) => `${one}\0`).join(""));
  return found && literal(found[1]) ? [found[1]] : undefined;
}
function filterName(args) { // exactly one -Filter or -Include, and no list anywhere
  const at = args.flatMap((one, i) => (/^-(?:filter|include)$/i.test(one) ? [i + 1] : []));
  return at.length === 1 && literal(args[at[0]]) && !args.some((one) => one.includes(",")) ? [args[at[0]]] : undefined;
}

/** [{ words, holder, names }] the write targets of one command; ps: typed in PowerShell, where an alias takes abbreviations too */
function targetsOf(name, args, ps) {
  const unknown = (one) => /^-[a-z]/i.test(one) && !PLAIN_PARAMS.test(one.split(":")[0]) && !PARAM_VALUES.has(one.split(":")[0].toLowerCase());
  if ((ps || name.includes("-")) && (COPY[name] || CONTENT.has(name)) && args.some(unknown)) return [{ words: pathsOf(args), holder: false }];
  if (COPY[name]) return [{ words: writeTargets(COPY[name], args), holder: false }];
  if (CONTENT.has(name)) {
    const named = args.findIndex((one) => /^-name$/i.test(one));
    const found = writeTargets("set-content", named < 0 ? args : args.filter((one, at) => at !== named && at !== named + 1));
    return [{ words: named < 0 ? found : [`${found[0] || "."}/${args[named + 1]}`], holder: false }];
  }
  if (REMOVE.has(name)) return [{ words: pathsOf(args), holder: true }];
  if (MOVE.has(name)) {
    const words = pathsOf(args), to = args.some((one) => /^(?:-destination|-newname|-t|--target-directory)(?:[:=]|$)/i.test(one));
    // the destination is written into, every source is moved itself
    const at = to ? args.findIndex((one) => /^(?:-destination|-newname|-t|--target-directory)(?:[:=]|$)/i.test(one)) : -1;
    const destination = to ? /[:=](.*)$/.exec(args[at])?.[1] ?? args[at + 1] : words.length > 1 ? words.at(-1) : undefined;
    const sources = [...words];
    if (destination !== undefined) sources.splice(sources.lastIndexOf(destination), 1);
    return [{ words: sources, holder: true }, { words: destination === undefined ? [] : [destination], holder: false }];
  }
  if (OTHER.has(name)) return [{ words: pathsOf(args), holder: false }];
  if (name === "dd") return [{ words: args.filter((one) => /^of=/i.test(one)).map((one) => one.slice(3)), holder: false }];
  if ((name === "sed" || name === "perl") && args.some((one) => /^(?:-[a-hj-zE0-9]*i|--in-place)/.test(one))) {
    const scripted = (one) => /^-[a-zA-Z]*[eEf]$/.test(one);
    const rest = args.filter((one, at) => !one.startsWith("-") && !scripted(args[at - 1] || ""));
    return [{ words: args.some(scripted) ? rest : rest.slice(1), holder: false }];
  }
  if (name === "find" && args.some((one, at) => one === "-delete" || (/^-exec(?:dir)?$/.test(one) && REMOVE.has(program(args[at + 1]))))) {
    const rest = args.filter((one) => !/^-[HLP]$/.test(one));
    const end = rest.findIndex((one) => /^[-!]/.test(one));
    const starts = rest.slice(0, end < 0 ? rest.length : end);
    return [{ words: starts.length ? starts : ["."], holder: true, names: findName(args) }];
  }
  return [];
}

module.exports = { targetsOf, pathsOf, filterName, REMOVE };
