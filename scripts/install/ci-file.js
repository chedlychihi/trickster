// Preflight workflow writes before setup/update changes anything; only an otherwise canonical file gets a pin rewrite.
const fs = require("node:fs");
const path = require("node:path");
const { writeText } = require("../lib/artifacts");
const { FLOW, generate, currentPin, publiclyReadable } = require("./ci-workflow");

/** lstat every component, including dangling links/junctions; compare resolved paths for Windows short names. */
function workflowPath(top) {
  const root = fs.realpathSync.native(top);
  let target = top;
  for (const [index, part] of FLOW.split("/").entries()) {
    target = path.join(target, part);
    let stat;
    try { stat = fs.lstatSync(target); } catch (error) { if (error.code === "ENOENT") continue; throw error; }
    if (stat.isSymbolicLink()) throw new Error(`${FLOW}: ${part} is a link or junction; replace it with a real folder/file`);
    const relative = path.relative(root, fs.realpathSync.native(target));
    if (relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) throw new Error(`${FLOW}: path outside the project`);
    if (index < 2 ? !stat.isDirectory() : !stat.isFile()) throw new Error(`${FLOW}: ${part} is not a ${index < 2 ? "folder" : "file"}`);
  }
  return target;
}

function read(top) {
  const file = workflowPath(top);
  try { return fs.readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function setup(top, config, out) {
  if (config.prGate?.ci !== "github") return () => {};
  const before = read(top), text = generate(currentPin(top, config));
  if (before !== null && before !== text) throw new Error(`${FLOW} already exists and differs: left unchanged; restore the generated file before setup`);
  publiclyReadable(top);
  return () => {
    if (read(top) !== before) throw new Error(`${FLOW} changed during setup: left unchanged`);
    if (before === null) { writeText(workflowPath(top), text); out(`Wrote ${FLOW}: commit it in the setup PR`); }
  };
}

function update(top, config, out) {
  if (config.prGate?.ci !== "github") return { save: () => {}, restore: () => {} };
  const before = read(top);
  const commit = /^          ref: ([0-9a-f]{40})$/m.exec(before || "")?.[1];
  const owned = commit && before === generate(commit);
  let written;
  return {
    save(next) {
      if (!owned || read(top) !== before) { out(`${FLOW}: ${before === null ? "absent" : "hand-edited or changed"}; left unchanged, run trickster setup/update`); return; }
      const text = generate(next);
      if (text !== before) { writeText(workflowPath(top), text); written = text; out(`Rewrote the pin in ${FLOW}: commit it in a PR`); }
    },
    restore() { if (written && read(top) === written) writeText(workflowPath(top), before); },
  };
}

module.exports = { setup, update };
