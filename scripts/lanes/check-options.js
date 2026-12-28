// The options of `trickster check`.
function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--all") result.all = true;
    else if (args[i] === "--light") result.light = true;
    else if (args[i] === "--no-post") result.noPost = true;
    else if (args[i] === "--here") result.here = true;
    else if (args[i] === "--plan") result.plan = true;
    else if (args[i] === "--mechanical") result.mechanical = true; // #996: only the mechanical step
    else if (args[i] === "--story" && args[i + 1] && !args[i + 1].startsWith("--")) result.story = args[++i];
    else if (args[i] === "--part" && args[i + 1] && !args[i + 1].startsWith("--")) result.part = args[++i]; // #1208: judge these spec parts only
    else if (args[i] === "--lane" && args[i + 1] && !args[i + 1].startsWith("--")) result.lane = args[++i];
    else throw new Error(`unknown or incomplete check option ${args[i]}`);
  }
  if (result.all && result.lane) throw new Error("choose --all or --lane <name>");
  if (result.light && (result.all || result.lane)) throw new Error("choose --light, --all or --lane <name>");
  if (result.mechanical) for (const other of ["all", "lane", "light"]) if (result[other]) throw new Error(`--mechanical runs alone: not with --${other}`);
  return result;
}

module.exports = { options };
