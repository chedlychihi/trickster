// Preflight workflow writes before setup/update changes anything; only an otherwise canonical file gets a pin rewrite.
const fs = require("node:fs");
const path = require("node:path");
const { writeText } = require("../lib/artifacts");
const { withDefaults } = require("../lib/config");
const { FLOW, generate, limitsOf, currentPin, savedPinList, publiclyReadable } = require("./ci-workflow");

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
  let raw = null;
  try { raw = fs.readFileSync(file, "utf8"); } catch (error) { if (error.code !== "ENOENT") throw error; }
  // Git may check out canonical LF blobs as CRLF. Keep the checkout bytes for race checks and rollback.
  return { raw, text: raw === null ? null : raw.replace(/\r\n/g, "\n") };
}

/** The commit a file is generated text for (line ends aside), or undefined */
function generatedFor(text) {
  const commit = /^          ref: ([0-9a-f]{40})$/m.exec(text || "")?.[1];
  // any valid limits, per system or the one number before #699: setup may rewrite it
  const [, windows, linux, one] = /^    timeout-minutes: (?:\$\{\{ matrix\.os == 'windows-latest' && (\d+) \|\| (\d+) \}\}|(\d+))$/m.exec(text || "") || [];
  try { return commit && text === generate(commit, one ? Number(one) : { linux: Number(linux), windows: Number(windows) }) ? commit : undefined; } catch { return undefined; }
}

function setup(top, config, out) {
  if (config.prGate?.ci !== "github") return () => {};
  const before = read(top), text = generate(currentPin(top, config), limitsOf(config.prGate));
  if (before.text !== null && before.text !== text && !generatedFor(before.text)) throw new Error(`${FLOW} already exists and differs: left unchanged; restore the generated file before setup`);
  publiclyReadable(top);
  return () => {
    if (read(top).raw !== before.raw) throw new Error(`${FLOW} changed during setup: left unchanged`);
    if (before.text === null) { writeText(workflowPath(top), text); out(`Wrote ${FLOW}: commit it in the setup PR`); }
    else if (before.text !== text) { writeText(workflowPath(top), text); out(`Rewrote the pin in ${FLOW}: commit it in the setup PR`); }
  };
}

/** `force`: --workflow; `save(next, { config })`: `config` when this update wrote the config (the held pin must read it) */
function update(top, config, out, { force = false, version = "" } = {}) {
  if (config.prGate?.ci !== "github") { if (force) out('--workflow: prGate.ci is not "github", no workflow to rewrite'); return { save: () => {}, restore: () => {}, changed: () => false }; }
  const before = read(top);
  const commit = generatedFor(before.text);
  let written;
  return {
    changed: () => written !== undefined,
    save(next, { config: configWritten = false } = {}) {
      if (!commit || read(top).raw !== before.raw) { out(`${FLOW}: ${before.text === null ? "absent" : "hand-edited or changed"}; left unchanged, run trickster setup/update`); return; }
      const held = config.channel === "dev" && !force && !configWritten && commit !== next && savedPinList(top, withDefaults(config)).find((one) => one.commit === commit);
      if (held) { out(`${FLOW}: left on the pin of trickster ${held.version} (commit ${commit.slice(0, 12)}); this clone is on ${version}. To move it: trickster update --workflow, then commit it in a PR`); return; }
      const text = generate(next, limitsOf(config.prGate));
      if (text !== before.text) { writeText(workflowPath(top), text); written = text; out(`Rewrote the pin in ${FLOW}: commit it in a PR`); }
    },
    restore() { if (written && read(top).raw === written) writeText(workflowPath(top), before.raw); },
  };
}

module.exports = { setup, update };
