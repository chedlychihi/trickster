// The code map's fourth question, `unused` (#1303): code files nothing names. A false row may get a used file deleted,
// so a row is `unsure` unless nothing speaks against it; the lists below only add reasons. Reads tracked files, writes nothing.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readProject, rowFor, isTest: inTestFolder } = require("./read");

const COVERED = new Set(["JavaScript", "TypeScript", "Python"]);
const OTHER = /\.(?:rb|php|rs|kt|swift|c|cc|cpp|h|hpp|cs|java|go|scala|lua|sh|ps1|dart|ex|clj|pl|vb|fs|vue|svelte)$/i;
const DOCS = /\.(?:md|mdx|rst)$|(?:^|\/)docs\/.*\.(?:txt|html)$/i;
const LEFT_OUT = /(?:^|\/)\.trickster-baselines\/|(?:\.lock|-lock\.\w+|\.min\.\w+)$/; // the ledger names the declined files
const MAX_BYTES = 32 * 1024 * 1024;
const GENERIC = new Set(["index", "utils", "types", "main", "page", "__init__"]);
// run by name: a main guard or a command-line read
const ENTRY = /__name__\s*==\s*["']__main__["']|\bprocess\.argv\b|\bsys\.argv\b|\bargparse\b|\brequire\.main\b|\bimport\.meta\.main\b|\bparseArgs\s*\(/;
// a path put together from pieces: a join-like call, or a line that starts from the file's own folder
const JOINED = /\b(?:join|resolve|joinpath|glob\w*|context|readdir(?:Sync)?|listdir)\s*\((?:[^()]|\([^()]*\)){0,300}\)|^.*__(?:dirname|file__).*$/gm;
// loaded by a name or a folder rule, never by an import
const BY_RULE = [
  [/\.d\.[cm]?ts$/, "type file"],
  [/(?:^|\/)(?:[^/]*\.config\.\w+|\.[^/]*rc\.[cm]?js|conftest\.py|setup\.py|manage\.py)$/, "tool config"],
  [/(?:^|\/)(?:routes?|pages|api|migrations?|plugins?|commands)\//, "route, migration, plugin or command folder"],
  [/(?:^|\/)(?:middleware|instrumentation)\.[jt]s$/, "loaded by its framework"],
  [/(?:^|\/)__main__\.py$/, "entry point"],
  [/(?:^|\/)(?:index\.\w+|__init__\.py)$/, "loaded by its folder's name"],
];

const isTest = (file) => inTestFolder(file) || /(^|\/)(__tests__|e2e|fixtures)\/|\.spec\.[^/]+$/.test(file);
const stemOf = (file) => path.posix.basename(file).replace(/\.[^.]*$/, "").replace(/\.d$/, "");
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (name) => new RegExp(`(?<![\\p{L}\\p{N}_$-])${escape(name)}(?![\\p{L}\\p{N}_$-])`, "u");

/** The folders a computed name in `file` may load from: its own, and every one its relative strings name */
function computedFolders(root, file, text) {
  const own = path.posix.dirname(file);
  const found = [own === "." ? "" : `${own}/`];
  for (const [, spec] of text.matchAll(/["'`](\.{1,2}\/[^"'`$\n]*)/g)) {
    const at = path.posix.normalize(path.posix.join(own, spec)).replace(/\/?$/, "/");
    if (at !== "./" && !at.startsWith("..") && fs.existsSync(path.join(root, at))) found.push(at);
  }
  return found;
}

/** The folder names a joined path in `text` holds */
function joinedNames(text) {
  const found = [];
  for (const [call] of text.matchAll(JOINED)) for (const [, literal] of call.matchAll(/["'`]([^"'`\n]*)/g)) found.push(...literal.split(/[\\/]/));
  return found;
}

/** Whether every other module of `file`'s folder is imported by non-test code: else the folder may be one that is read by name */
function folderImported(modules, importers, file) {
  const others = (modules.get(path.posix.dirname(file)) || []).filter((one) => one !== file);
  return others.length > 0 && others.every((one) => [...(importers.get(one) || [])].some((by) => !isTest(by)));
}

/** What package.json publishes under a pattern or folder: a test of whether `file` is one of them */
function published(root, files) {
  const patterns = [];
  for (const manifest of files.filter((file) => /(^|\/)package\.json$/.test(file))) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(root, manifest), "utf8")); } catch { continue; }
    if (data.private || !data.exports) continue;
    const walk = (value) => {
      if (typeof value === "string" && value.startsWith(".")) patterns.push(new RegExp(`^${path.posix.join(path.posix.dirname(manifest), value).split("*").map(escape).join(".*")}${value.endsWith("/") ? "" : "$"}`));
      else if (value && typeof value === "object") Object.values(value).forEach(walk);
    };
    walk(data.exports);
  }
  return (file) => patterns.some((pattern) => pattern.test(file));
}

/** { rows: [{ file, onlyTest, unsure: reason|null, hash }], notes, partial: null | { read, total } } */
function find(root, { now = Date.now, budgetMs = 90000 } = {}) {
  const start = now();
  const listed = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", timeout: 20000, maxBuffer: 256 * 1024 * 1024, windowsHide: true }).split("\0").filter(Boolean);
  const notes = [], files = [], other = new Map();
  for (const file of listed) {
    let stat = null;
    try { stat = fs.lstatSync(path.join(root, file)); } catch { notes.push(`not read (deleted): ${file}`); continue; }
    if (!stat.isFile()) notes.push(`not read (link or folder): ${file}`);
    else if (stat.size > MAX_BYTES) notes.push(`not read (over 32 MB): ${file}`);
    else files.push(file);
    if (OTHER.test(file) && !COVERED.has(rowFor(file)?.name)) { const ext = path.extname(file).toLowerCase(); other.set(ext, (other.get(ext) || 0) + 1); }
  }
  if (other.size) notes.push(`not covered: ${[...other].map(([ext, n]) => `${n} ${ext} files`).join(", ")}`);
  const late = (read) => ({ rows: [], notes, partial: { read, total: files.length } });

  const map = readProject(root, { now, budgetMs: budgetMs - (now() - start) });
  if (map.partial) return late(map.read);
  const candidates = files.filter((file) => COVERED.has(rowFor(file)?.name) && !isTest(file) && !LEFT_OUT.test(file));
  const seen = new Map(candidates.map((file) => [file, { code: false, test: false, doc: false, bare: false }]));
  const plain = new Map(), odd = [], folders = [], joined = new Set(), modules = new Map();
  for (const file of candidates) {
    const stem = stemOf(file), dir = path.posix.dirname(file), parent = path.posix.basename(dir);
    // a generic name counts by its path only; `a.b` covers a Python dotted import
    const paths = dir === "." ? [] : [`${dir}/${stem}`, `${parent}/${stem}`].flatMap((one) => [one, one.replace(/\//g, ".")]);
    if (!/(?:^|\/)__init__\.py$|\.d\.[cm]?ts$/.test(file)) (modules.get(dir) || modules.set(dir, []).get(dir)).push(file);
    const entry = { file, paths: GENERIC.has(stem) ? paths.map(whole) : [] };
    if (/^[\p{L}\p{N}_$-]+$/u.test(stem)) (plain.get(stem) || plain.set(stem, []).get(stem)).push(entry);
    else odd.push({ ...entry, stem: whole(stem) });
  }

  let read = 0;
  for (const file of files) {
    if (now() - start > budgetMs) return late(read);
    read += 1;
    if (LEFT_OUT.test(file)) continue;
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const kind = isTest(file) ? "test" : DOCS.test(file) ? "doc" : "code";
    if (kind !== "test") joinedNames(text).forEach((name) => joined.add(name));
    if (kind === "code" && map.files.get(file)?.computed) folders.push(...computedFolders(root, file, text));
    const hit = (entry) => {
      if (entry.file === file) return;
      const state = seen.get(entry.file);
      if (kind === "doc" || !GENERIC.has(stemOf(entry.file)) || entry.paths.some((one) => one.test(text))) state[kind] = true;
      else if (kind === "code") state.bare = true;
    };
    for (const word of new Set(text.match(/[\p{L}\p{N}_$-]+/gu))) plain.get(word)?.forEach(hit);
    for (const entry of odd) if (entry.stem.test(text)) hit(entry);
  }

  const exported = published(root, files);
  const rows = [];
  for (const file of candidates) {
    const state = seen.get(file), importers = [...(map.importers.get(file) || [])];
    if (state.code || importers.some((one) => !isTest(one))) continue;
    const onlyTest = state.test || importers.length > 0;
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const reason = BY_RULE.find(([pattern]) => pattern.test(file))?.[1]
      || (text.startsWith("#!") && "shebang: an entry point")
      || (ENTRY.test(text) && "entry point: run by name")
      || (exported(file) && "published by package.json")
      || (folders.some((folder) => file.startsWith(folder)) && "a computed name may load it")
      || (state.bare && "a generic name, found bare")
      || (joined.has(path.posix.basename(path.posix.dirname(file))) && "a joined path names its folder")
      || (state.doc && "a document names it")
      || (onlyTest && "a test may be its purpose")
      || (folderImported(modules, map.importers, file) ? null : "nothing shows its folder is read by import");
    rows.push({ file, onlyTest, unsure: reason });
  }
  return { rows, notes, partial: null };
}

const lineOf = (row) => `${row.file}: ${row.onlyTest ? "only its test uses it" : "unused file"}${row.unsure ? `, unsure (${row.unsure})` : ""}`;

/** The answer in the shape of answers.ask: sure rows first */
function unused(root, options) {
  const { rows: found, notes, partial } = find(root, options);
  const rows = partial ? found : require("../takeover/topics").offered(root, found);
  rows.sort((a, b) => Boolean(a.unsure) - Boolean(b.unsure) || a.file.localeCompare(b.file));
  const head = partial ? [`not finished: ${partial.read} of ${partial.total} read`] : rows.length ? rows.map(lineOf) : ["no unused file found"];
  return { lines: [...head, ...notes], data: { question: "unused", rows, notes, ...(partial ? { partial } : {}) } };
}

module.exports = { find, unused };
