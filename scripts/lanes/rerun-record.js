// #700 (docs/specs/rerun-failed-tests.md): a red `node --test` lane's failed files, in `<trustDir>/rerun-failed.json`.
// The next check runs them first, and alone when the record is complete and nothing changed.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { sourceVersion } = require("../lib/source");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { testParts, pathProblem } = require("./approval");

/** The record's key: the content, the lane command, the env passed, the system (#704 reads it too) */
const rerunKey = (root, lane, pass = []) => createHash("sha256").update(JSON.stringify([sourceVersion(root, { again: true }).fingerprint, lane.command,
  [...new Set(pass)].sort(), process.platform, process.versions.node.split(".")[0]])).digest("hex");

/** mode "use": read and write; "order" (a forced lane): read and write, never skip; none: null, as is any other lane */
function rerunFor(root, lane, { trust, pass = [], mode }) {
  const parts = mode && testParts(lane.command);
  // plain test paths only: narrowing a command with a glob or a shell word would run something else
  if (!parts || parts.paths.some((one) => pathProblem(root, one, null))) return null;
  const file = path.join(trust, "rerun-failed.json");
  const key = () => rerunKey(root, lane, pass);
  const read = () => {
    try {
      const entry = JSON.parse(fs.readFileSync(file, "utf8"))[lane.name];
      return Array.isArray(entry?.files) ? entry : null;
    } catch { return null; } // none or unreadable: the whole lane
  };
  const narrow = (files) => ({ command: [parts.head, ...files].join(" "),
    ...(lane.args ? { args: [...lane.args.slice(0, -parts.paths.length), ...files] } : {}) });
  let before, whole, only = false;
  return {
    /** todo: the test files the run would take; null: nothing recorded among them, run as is */
    plan(todo) {
      before = key();
      whole = todo.length === parts.paths.length;
      const entry = read();
      const first = todo.filter((one) => entry?.files.includes(one));
      if (!first.length) return null;
      const rest = todo.filter((one) => !first.includes(one));
      const said = `${lane.name}: ${first.length} failed file${first.length > 1 ? "s" : ""}`;
      only = mode === "use" && entry.complete === true && entry.key === before;
      console.log(only ? `${said} only, nothing changed` : `${said} first, then ${rest.length}`);
      return only ? narrow(first) : { parts: [first, rest].filter((files) => files.length).map(narrow) };
    },
    /** cut: a red part stopped the run before the next one */
    save(result, cut) {
      const failed = result.failed || [];
      const files = failed.map((one) => one.file).filter((one) => parts.paths.includes(one));
      // every lane file ran on this content, the run ended by itself and the failure report is all there
      const complete = result.status === "red" && !cut && (whole || only) && !result.reason && !result.error
        && typeof result.code === "number" && failed.whole === true && files.length === failed.length && key() === before;
      fs.mkdirSync(trust, { recursive: true });
      withLock(file, () => {
        const entries = readJson(file, {});
        const keep = files.length ? files : entries[lane.name]?.files;
        if (result.status === "green" || !keep?.length) delete entries[lane.name];
        else entries[lane.name] = { files: keep, key: before, complete: complete && files.length > 0 };
        writeJson(file, entries);
      });
    },
  };
}

module.exports = { rerunFor, rerunKey };
