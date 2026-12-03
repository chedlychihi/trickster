// Project playbooks (#647): inspect both paths before writing either; never follow links or replace an existing file.
const fs = require("node:fs");
const path = require("node:path");

const missingLine = (file) => `Playbook missing: ${file}: run trickster update`;
const NOTES = {
  team: "Working rules shared by every person, clone and agent go here, one rule per line under its topic.",
  owner: "The owner's own workflow goes here, one rule per line under its topic; shared working rules go in the team playbook.",
};

function destination(root, file) {
  const refuse = (why) => { throw new Error(`Playbook path refused: ${file}: ${why}; nothing written to this path`); };
  const parts = file.replace(/\\/g, "/").split("/");
  if (path.isAbsolute(file) || path.win32.isAbsolute(file) || /[:\0]/.test(file) || parts.includes("..")) refuse("must name a relative file inside the project");
  const names = parts.filter((part) => part && part !== ".");
  if (!names.length) refuse("must name a file inside the project");
  let at = root;
  let exists = false;
  for (const [index, name] of names.entries()) {
    at = path.join(at, name);
    let stat;
    try { stat = fs.lstatSync(at); } catch (error) {
      if (error.code === "ENOENT") continue;
      refuse(error.message);
    }
    if (!stat) continue;
    if (stat.isSymbolicLink()) refuse("a component is a link or junction");
    const relative = path.relative(root, fs.realpathSync.native(at));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) refuse("resolves outside the project");
    const last = index === names.length - 1;
    if (last ? !stat.isFile() : !stat.isDirectory()) refuse(last ? "must be a regular file" : "a parent is not a directory");
    if (last) exists = true;
  }
  return { target: at, exists };
}

/** Missing configured playbooks, freshly read from disk; `create` writes their template outlines exclusively.
 * Both destinations are checked before any directory or file is created. An interrupted run resumes from disk. */
function playbooks(root, config, { create = false } = {}) {
  const top = fs.realpathSync.native(root);
  const missing = ["team", "owner"].filter((kind) => config.playbook?.[kind]).map((kind) => {
    const file = config.playbook[kind];
    return { kind, file, ...destination(top, file) };
  }).filter((one) => !one.exists);
  if (create) {
    // Read every outline before creating either file; template prose describes the mechanism, not this project's rules.
    const outlines = missing.map(({ kind }) => {
      const template = fs.readFileSync(path.join(__dirname, "..", "..", "rules", `${kind}-playbook.md`), "utf8");
      const [title, ...headings] = template.split(/\r?\n/).filter((line) => /^##? /.test(line));
      return `${title}\n\n${NOTES[kind]}\n\n${headings.join("\n\n")}\n`;
    });
    for (const [index, one] of missing.entries()) {
      if (destination(top, one.file).exists) continue;
      fs.mkdirSync(path.dirname(one.target), { recursive: true });
      destination(top, one.file); // check new parents too, before the exclusive create
      try { fs.writeFileSync(one.target, outlines[index], { flag: "wx" }); } catch (error) {
        if (error.code !== "EEXIST") throw error;
        destination(top, one.file); // a competing regular file is kept; a link is refused
      }
    }
  }
  return missing.map(({ kind, file }) => ({ kind, file }));
}

module.exports = { playbooks, missingLine };
