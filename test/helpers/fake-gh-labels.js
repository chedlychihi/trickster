// Label calls made by ship after the PR exists (#870). Other fake gh routes stay unchanged.
const fs = require("node:fs");
module.exports = (args, file) => {
  const read = (name, fallback) => fs.existsSync(name) ? JSON.parse(fs.readFileSync(name, "utf8")) : fallback;
  if (args[0] === "label") {
    const labels = read(`${file}.labels`, []);
    if (args[1] === "list") process.stdout.write(JSON.stringify(labels.map((name) => ({ name }))));
    else if (args[1] === "create" && !labels.includes(args[2])) fs.writeFileSync(`${file}.labels`, JSON.stringify([...labels, args[2]]));
    return true;
  }
  const add = args.indexOf("--add-label"), remove = args.indexOf("--remove-label");
  if (args[0] !== "pr" || args[1] !== "edit" || (add < 0 && remove < 0)) return false;
  const prs = read(file, []), pr = prs.find((one) => String(one.number) === args[2]);
  if (!pr) throw new Error("PR does not exist");
  const labels = pr.labels || [];
  pr.labels = add >= 0 ? [...new Set([...labels, args[add + 1]])] : labels.filter((name) => name !== args[remove + 1]);
  fs.writeFileSync(file, JSON.stringify(prs));
  return true;
};
