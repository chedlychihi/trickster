// Preflight workflow writes before setup/update changes anything; only an otherwise canonical file (the fixed text, or
// the older one with a pin commit in it) is rewritten.
const fs = require("node:fs");
const path = require("node:path");
const { writeText } = require("../lib/artifacts");
const { FLOW, generate, historical, limitsOf, publiclyReadable } = require("./ci-workflow");
const { legacy } = require("./ci-workflow-legacy");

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

/** true when the text is generated text (line ends aside): either fixed text, or the older one with a pin commit; the limits may be any valid ones */
function generatedFor(text) {
  // any valid limits, per system or the one number before #699: setup may rewrite it
  const parallel = /^  lanes-ubuntu:$/m.test(text || "");
  const lane = (id) => new RegExp(String.raw`^  ${id}:\n[\s\S]*?^    timeout-minutes: (\d+)$`, "m").exec(text || "")?.[1];
  const [, windows, linux, one] = parallel ? [, lane("lanes-windows"), lane("lanes-ubuntu")]
    : /^    timeout-minutes: (?:\$\{\{ matrix\.os == 'windows-latest' && (\d+) \|\| (\d+) \}\}|(\d+))$/m.exec(text || "") || [];
  const minutes = one ? Number(one) : { linux: Number(linux), windows: Number(windows) };
  const commit = /^          ref: ([0-9a-f]{40})$/m.exec(text || "")?.[1];
  try { return Boolean(one || linux) && ([generate(undefined, minutes), ...historical(minutes)].includes(text) || (commit !== undefined && text === legacy(commit, minutes))); } catch { return false; }
}

function setup(top, config, out) {
  if (config.prGate?.ci !== "github") return () => {};
  const before = read(top), text = generate(undefined, limitsOf(config.prGate));
  if (before.text !== null && before.text !== text && !generatedFor(before.text)) throw new Error(`${FLOW} already exists and differs: left unchanged; restore the generated file before setup`);
  publiclyReadable(top);
  return () => {
    if (read(top).raw !== before.raw) throw new Error(`${FLOW} changed during setup: left unchanged`);
    if (before.text === null) { writeText(workflowPath(top), text); out(`Wrote ${FLOW}: commit it in the setup PR`); }
    else if (before.text !== text) { writeText(workflowPath(top), text); out(`Rewrote ${FLOW}: commit it in the setup PR`); }
  };
}

/** `force`: --workflow; `save()` writes the fixed text over a generated file (the older pinned one included) */
function update(top, config, out, { force = false, defer = false } = {}) {
  if (config.prGate?.ci !== "github") { if (force) out('--workflow: prGate.ci is not "github", no workflow to rewrite'); return { save: () => {}, restore: () => {}, changed: () => false }; }
  const before = read(top);
  const generated = generatedFor(before.text);
  let written;
  return {
    changed: () => written !== undefined,
    save() {
      if (!generated || read(top).raw !== before.raw) { out(`${FLOW}: ${before.text === null ? "absent" : "hand-edited or changed"}; left unchanged, run trickster setup/update`); return; }
      if (defer) return; // step 16 only migrates config; --workflow makes the workflow PR
      const text = generate(undefined, limitsOf(config.prGate));
      if (!force && text !== before.text) { out(`${FLOW}: run trickster update --workflow to write the fixed workflow`); return; }
      if (text !== before.text) { writeText(workflowPath(top), text); written = text; out(`Rewrote ${FLOW}: commit it in a PR`); }
    },
    restore() { if (written && read(top).raw === written) writeText(workflowPath(top), before.raw); },
  };
}

module.exports = { setup, update };
