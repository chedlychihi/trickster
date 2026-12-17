// Which lanes a changed test helper reaches (#710, docs/specs/helper-lanes.md). Its own scan over the files under test/,
// not the import map's folder edges: a helper edit selects only the lanes whose tests load it, and when that is not
// certain every lane the globs select runs, with the reason.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { scan, resolve } = require("./import-map");
const { expandLane } = require("./globs");
const { matches } = require("./plan");
const { testParts } = require("./approval");

const HELPERS = "test/helpers/";
const CALL = /(?<![.\w$])(?:require|import)\(/g;
const PLAIN = /^\s*(['"`])[^'"`\n]*\1\s*[,)]/;
const NAMED = /(?:^|\/)helpers\/([^\s'"`]+)/;
// a name only compared (`file === "test/helpers/x.js"`) is not loaded or run
const COMPARED = /[!=]==?\s*(['"`])[^'"`\n]*\1|(['"`])[^'"`\n]*\2\s*[!=]==?/g;
const CODE = /\.(?:[cm]?js|json|ya?ml|sh|ps1|cmd)$/;
// shortcut: a comment is a line starting with `//`, `/*` or `*`; a trailing comment still makes edges, a tokenizer when a miss shows

const uncommented = (text) => text.split("\n").map((line) => (/^\s*(?:\/\/|\/\*|\*)/.test(line) ? "" : line)).join("\n");

/** One test-tree file's edges: the tracked files it names, `all` (it lists the helper folder, or builds a path) */
function edgesOf(root, file, text, tracked) {
  const code = uncommented(text);
  const { requires, runs } = scan(code);
  const found = new Set();
  const add = (name) => { if (tracked.has(name)) found.add(name); };
  for (const spec of requires) { const one = resolve(root, file, spec); if (one) add(one); }
  let all = false;
  for (const { parts, array } of runs) {
    for (const part of parts) if (part.startsWith(".")) { const one = resolve(root, file, part); if (one) add(one); }
    // a helper names a sibling by its bare name, with or without .js (`join(__dirname, "name.js")`)
    if (file.startsWith(HELPERS)) for (const part of parts) { const near = path.posix.join(path.posix.dirname(file), part); add(near); add(`${near}.js`); }
    const joined = parts.join("/");
    if (!array && /(?:^|\/)helpers\/*$/.test(joined)) all = true; // a list of globs names no file it loads
    for (const one of [joined, ...parts]) {
      const named = NAMED.exec(one);
      if (named) { add(`${HELPERS}${named[1]}`); add(`${HELPERS}${named[1]}.js`); }
    }
  }
  // opaque: a require whose argument is computed and quotes a `helpers` piece on its line
  const opaque = [...code.matchAll(CALL)].some((call) => {
    // shortcut: an odd quote count before the call means it sits in a string (a fixture's text), never opaque
    const before = code.slice(code.lastIndexOf("\n", call.index), call.index);
    if (["'", '"', "`"].some((quote) => before.split(quote).length % 2 === 0)) return false;
    const rest = code.slice(call.index + call[0].length).split("\n")[0], plain = PLAIN.exec(rest);
    const piece = rest.replace(/helpers['"`]?\s*[,/]\s*['"`]?[\w.-]+\.js/g, ""); // a piece followed by a file name is no gap
    return (!plain || plain[0].includes("${")) && /(['"`])[^'"`]*\bhelpers\b[^'"`]*\1/.test(piece);
  });
  return { found, all: all || opaque };
}

/** `reach(file)`: null for a file that is no helper; else { lanes } the tests reach, or { lanes: [], reason } (every lane runs) */
function helperReach(root, lanes, { now = Date.now } = {}) {
  let state;
  const build = () => {
    const started = now();
    const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", timeout: 5000, maxBuffer: 64 * 1024 * 1024,
      windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).split("\0").filter(Boolean));
    if (![...tracked].some((file) => file.startsWith(HELPERS))) return null;
    const known = new Map();
    const edges = (file) => {
      if (known.has(file)) return known.get(file);
      if (now() - started > 20000) throw new Error("over 20 seconds");
      let one = { found: new Set(), all: false };
      if (/\.[cm]?js$/.test(file) && file.startsWith("test/")) {
        try { one = edgesOf(root, file, fs.readFileSync(path.join(root, file), "utf8"), tracked); } catch (error) { if (error.code !== "ENOENT") throw error; }
      }
      known.set(file, one);
      return one;
    };
    const reached = lanes.map((lane) => {
      const listed = testParts(expandLane(root, lane).command)?.paths;
      if (!listed) return { name: lane.name, all: true, files: new Set() };
      // a test the PR adds under the lane's globs counts too: the tree judged is the tree scanned
      const tests = [...new Set([...listed, ...[...tracked].filter((file) => /\.test\.js$/.test(file) && matches(file, lane.files || []))])];
      const files = new Set(tests), queue = [...tests];
      let all = false;
      for (let i = 0; i < queue.length; i += 1) {
        const one = edges(queue[i]);
        all ||= one.all;
        for (const next of one.found) if (!files.has(next)) { files.add(next); queue.push(next); }
      }
      return { name: lane.name, all, files };
    });
    const outside = [...tracked].filter((file) => !file.startsWith("test/") && !file.startsWith("docs/") && CODE.test(file))
      .map((file) => { try { const text = uncommented(fs.readFileSync(path.join(root, file), "utf8")).replace(COMPARED, ""); return text.includes("helpers") ? { file, text } : null; } catch { return null; } }).filter(Boolean);
    if (now() - started > 20000) throw new Error("over 20 seconds");
    return { tracked, reached, outside };
  };
  return (file) => {
    if (!file.startsWith(HELPERS)) return null;
    if (state === undefined) { try { state = build(); } catch (error) { state = { error: String(error.message).split("\n")[0] }; } }
    if (state === null) return null;
    const keep = (why) => ({ lanes: [], reason: why });
    if (state.error) return keep(`${file}: scan stopped (${state.error})`);
    if (!/\.js$/.test(file) || !state.tracked.has(file) || !fs.existsSync(path.join(root, file))) return keep(`${file} is deleted, renamed or not a .js file`);
    const name = file.slice(HELPERS.length).replace(/\.js$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const outside = state.outside.find((one) => new RegExp(`helpers/${name}(?![\\w-])`).test(one.text));
    if (outside) return keep(`code outside test/ names ${file}: ${outside.file}`);
    const names = state.reached.filter((lane) => lane.all || lane.files.has(file)).map((lane) => lane.name);
    const opaque = state.reached.filter((lane) => lane.all && !lane.files.has(file)).map((lane) => lane.name);
    return names.length ? { lanes: names, opaque } : keep(`no test reaches ${file}`);
  };
}

module.exports = { helperReach };
