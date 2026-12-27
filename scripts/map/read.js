// The code map's reading (story #314): one table of languages, one reading of the project's files at the
// moment of the question. Nothing is kept, nothing is written. `scan` and `resolve` of the import map are called as they are.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const ImportMap = require("../lanes/import-map");

const MAX_BYTES = 1024 * 1024;
const LEFT_OUT = /(?:\.lock|-lock\.\w+|\.min\.\w+|(?:^|\/)go\.sum)$/; // lock files and minified files
const CODE_WITHOUT_ROW = new Set([".rb", ".php", ".rs", ".kt", ".swift", ".c", ".cc", ".cpp", ".h", ".hpp", ".scala", ".lua", ".sh", ".ps1", ".dart", ".ex", ".clj", ".pl", ".vb", ".fs"]);
const DOCS = /\.(?:md|mdx|rst)$/i;
const isTest = (file) => /(^|\/)tests?\//.test(file) || /(^|\/)(?:[^/]*\.test\.[^/]*|[^/]*_test\.[^/]*|test_[^/]*)$/.test(file);
const word = (re) => (line) => { const found = re.exec(line); return found && found.slice(1).find(Boolean); };

/** The first line of the comment right above line `at` (0-based): `//` or `#` lines, or one block comment */
function commentAbove(lines, at, hash) {
  const mark = hash ? /^#+\s?/ : /^\/\/+\s?/;
  let from = at - 1;
  if (from >= 0 && mark.test(lines[from].trim())) {
    const found = [];
    for (; from >= 0 && mark.test(lines[from].trim()); from -= 1) found.unshift(lines[from].trim().replace(mark, "").trim());
    return found.find(Boolean) || "";
  }
  if (hash || from < 0 || !/\*\/$/.test(lines[from].trim())) return "";
  while (from >= 0 && !/\/\*/.test(lines[from])) from -= 1;
  if (from < 0) return "";
  const body = lines.slice(from, at).map((line) => line.trim().replace(/^\/\*+|\*\/$/g, "").replace(/^\*+\s?/, "").trim());
  return body.find(Boolean) || "";
}

const SCRIPT = "(?:function(?:\\s*\\*\\s*|\\s+)|class\\s+|(?:const|let|var)\\s+";
const jsDef = (extra = "") => word(new RegExp(`^(?:export\\s+(?:default\\s+)?)?(?:declare\\s+)?(?:async\\s+)?${SCRIPT}${extra})([A-Za-z_$][\\w$]*)`));
const jsComputed = (text) => [...text.matchAll(/(?<![.\w$])(?:require|import)\s*\(/g)].some((found) =>
  !/^\s*(?:'[^'\n]*'|"[^"\n]*"|`[^`$\n]*`)\s*[,)]/.test(text.slice(found.index + found[0].length)));
const jsPass = /module\.exports\s*=\s*require\s*\(|\bexport\s*(?:\*|\{[^}]*\})\s*(?:as\s+\w+\s*)?from\b|\.\.\.\s*require\s*\(|\bexports\.\w+\s*=\s*require\s*\(/;
let last = null; // one scan per file: the imports and the paths in pieces read the same text
const scanned = (text) => (last?.text === text ? last.found : (last = { text, found: ImportMap.scan(text) }).found);
const jsImports = (text) => scanned(text).requires;
// a call whose string arguments are the path's pieces: require(path.join(__dirname, "..", "lib", "x.js")) or load("lib", "x.js")
const jsPieces = (text) => scanned(text).runs.filter((run) => run.parts.length > 1).map((run) => run.parts.join("/"));
/** The names a file imports under another name: { esc: safe } / { esc as safe } / from x import esc as safe */
const renamesOf = (text) => new Set([...text.matchAll(/\{([^}]*)\}\s*(?:=\s*(?:await\s+)?require\b|from\b)/g)].flatMap((found) => found[1].split(","))
  .concat([...text.matchAll(/^[ \t]*from[ \t]+\S+[ \t]+import[ \t]+([^\n]*)/gm)].flatMap((found) => found[1].replace(/[()#].*/, "").split(",")))
  .map((one) => /^\s*([\w$]+)\s*(?::|\bas\b)\s*([\w$]+)\s*$/.exec(one)).filter((one) => one && one[1] !== one[2]).map((one) => one[1]));
const NAMES = (list) => list.replace(/[()]/g, "").split(",").map((one) => one.trim().split(/\s*(?::|\bas\b|=)\s*/)[0]).filter(Boolean);
const members = (text, alias) => [alias, ...[...text.matchAll(new RegExp(`(?<![\\w$.])${alias.replace(/\$/g, "\\$")}\\s*\\.\\s*([\\w$]+)`, "g"))].map((found) => found[1])];
/** { spec -> the names one import binds, or null when any word may name it }: destructured names, or what is used through the alias */
function bindsOf(text, specs, patterns) {
  const out = new Map();
  const add = (spec, names) => { if (out.get(spec) !== null) out.set(spec, names ? new Set([...(out.get(spec) || []), ...names]) : null); };
  for (const [re, at] of patterns) for (const found of text.matchAll(re)) add(...at(found));
  for (const spec of specs) if (!out.has(spec)) out.set(spec, null);
  return out;
}
const Q = "(['\"`])(\\.{1,2}[^'\"`\\n]*)\\";
const jsBinds = (text, specs) => bindsOf(text, specs, [
  [new RegExp(`\\{([^}]*)\\}\\s*=\\s*(?:await\\s+)?require\\s*\\(\\s*${Q}2\\s*\\)`, "g"), (m) => [m[3], NAMES(m[1])]],
  [new RegExp(`\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*(?:await\\s+)?require\\s*\\(\\s*${Q}2\\s*\\)`, "g"), (m) => [m[3], members(text, m[1])]],
  [new RegExp(`\\brequire\\s*\\(\\s*${Q}1\\s*\\)\\s*\\.\\s*([\\w$]+)`, "g"), (m) => [m[2], [m[3]]]],
  [/\bimport\s*(?:type\s*)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g, (m) => [m[3], NAMES(m[1])]],
  [/\bimport\s+([\w$]+)\s*(?:,\s*\{([^}]*)\})?\s*from\s*(['"])([^'"]+)\3/g, (m) => [m[4], [...members(text, m[1]), ...(m[2] ? NAMES(m[2]) : [])]]],
  [/\bimport\s*\*\s*as\s+([\w$]+)\s+from\s*(['"])([^'"]+)\2/g, (m) => [m[3], members(text, m[1])]],
]);
const pyBinds = (text, specs) => bindsOf(text, specs, [
  [/^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n]*)/gm, (m) => [m[1], /\*/.test(m[2]) ? null : NAMES(m[2].replace(/#[^\n]*/g, ""))]],
  [/^[ \t]*import[ \t]+([\w.]+)(?:[ \t]+as[ \t]+(\w+))?/gm, (m) => [m[1], members(text, m[2] || m[1].split(".").pop())]],
]);
// the names a JavaScript file hands on: module.exports = { a, b }, exports.a =, module.exports = a, export { a }, export default a
const jsTaken = (text) => new Set([...text.matchAll(/(?:module\.exports|export)\s*(?:=\s*)?\{([^}]*)\}|\bexports\.(\w+)\s*=|module\.exports\s*=\s*(\w+)\s*;|export\s+default\s+(\w+)\s*;/g)]
  .flatMap((found) => (found[1] === undefined ? [found[2] || found[3] || found[4]] : found[1].match(/[\w$]+/g) || [])));
const mods = (...kinds) => `(?:(?:${kinds.join("|")})\\s+)*`;

/** One row per language: byName true when an import is a namespace or a folder, not a file; `def(line)` -> a part's name */
const LANGUAGES = [
  { name: "JavaScript", exts: [".js", ".mjs", ".cjs", ".jsx"], byName: false, hash: false, imports: jsImports, pieces: jsPieces, computed: jsComputed, pass: jsPass,
    taken: jsTaken, binds: jsBinds, skip: /=\s*(?:await\s+)?require\s*\(/, def: jsDef() },
  { name: "TypeScript", exts: [".ts", ".tsx", ".mts", ".cts"], byName: false, hash: false, imports: jsImports, pieces: jsPieces, computed: jsComputed, pass: jsPass,
    taken: jsTaken, binds: jsBinds, skip: /=\s*(?:await\s+)?require\s*\(/, def: jsDef("|abstract\\s+class\\s+|interface\\s+|type\\s+|(?:const\\s+)?enum\\s+") },
  { name: "Python", exts: [".py"], byName: false, hash: true, binds: pyBinds, open: (name) => !name.startsWith("_"), computed: (text) => /\b(?:importlib\.import_module|__import__)\s*\(/.test(text), pass: /^[ \t]*from\s+\S+\s+import\s+\*/m,
    imports: (text) => text.split("\n").flatMap((line) => {
      const from = /^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import\b/.exec(line);
      if (from) return [from[1]];
      const plain = /^[ \t]*import[ \t]+([\w.]+(?:[ \t]*,[ \t]*[\w.]+)*)/.exec(line);
      return plain ? plain[1].split(",").map((one) => one.trim()) : [];
    }),
    def: word(/^(?:async\s+def|def|class)\s+(\w+)|^([A-Z][A-Z0-9_]*)\s*=(?!=)/) },
  { name: "C#", exts: [".cs"], byName: true, hash: false, computed: () => false, pass: null,
    imports: (text) => [...text.matchAll(/^[ \t]*(?:global\s+)?using\s+(?:static\s+)?([\w.]+)\s*;/gm)].map((found) => found[1]),
    def: word(new RegExp(`^[ \\t]*${mods("public", "internal", "private", "protected", "static", "sealed", "abstract", "partial", "readonly", "file")}(?:class|interface|enum|struct|record)\\s+(\\w+)`)) },
  { name: "Java", exts: [".java"], byName: true, hash: false, computed: () => false, pass: null,
    imports: (text) => [...text.matchAll(/^[ \t]*import\s+(?:static\s+)?([\w.]+(?:\.\*)?)\s*;/gm)].map((found) => found[1]),
    def: word(new RegExp(`^[ \\t]*${mods("public", "protected", "private", "abstract", "final", "static", "sealed")}(?:class|interface|enum|record)\\s+(\\w+)`)) },
  { name: "Go", exts: [".go"], byName: true, hash: false, open: (name) => /^[A-Z]/.test(name), computed: () => false, pass: null,
    imports: (text) => {
      const found = [];
      let block = false;
      for (const line of text.split("\n")) {
        if (block) { if (/^\s*\)/.test(line)) block = false; else { const one = /^\s*(?:[\w.]+\s+)?"([^"]+)"/.exec(line); if (one) found.push(one[1]); } continue; }
        const one = /^import\s+(?:[\w.]+\s+)?"([^"]+)"/.exec(line);
        if (one) found.push(one[1]); else if (/^import\s*\(/.test(line)) block = true;
      }
      return found;
    },
    def: word(/^func\s+(\w+)|^type\s+(\w+)|^(?:const|var)\s+(\w+)\s*=/) },
];
for (const row of LANGUAGES) {
  row.parse = (text) => {
    const lines = text.split("\n"), parts = [], taken = row.taken && row.taken(text);
    lines.forEach((line, at) => {
      const name = !(row.skip && row.skip.test(line)) && row.def(line);
      if (name) parts.push({ name, line: at + 1, comment: commentAbove(lines, at, row.hash), exported: taken ? /^export\b/.test(line) || taken.has(name) : !row.open || row.open(name) });
    });
    const imports = row.imports(text);
    return { imports, binds: row.binds ? row.binds(text, imports) : new Map(), parts, renamed: renamesOf(text), pieces: row.pieces ? row.pieces(text) : [], computed: row.computed(text), pass: Boolean(row.pass && row.pass.test(text)) };
  };
}

const rowFor = (file) => LANGUAGES.find((row) => row.exts.includes(path.extname(file).toLowerCase())) || null;

/** The file a JavaScript or TypeScript spec names, else null; a `.js` spec may name a `.ts` file */
function jsTarget(root, files, from, spec, seen) {
  const key = `${path.posix.dirname(from)}|${spec}`; // one answer per folder and spec: resolve looks at the disk
  if (!seen.has(key)) seen.set(key, ImportMap.resolve(root, from, spec));
  const found = seen.get(key);
  if (found && files.has(found)) return found;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec)).replace(/\.[cm]?js$/, "");
  return [".ts", ".tsx", ".mts", ".cts", "/index.ts", "/index.tsx"].map((end) => base + end).find((one) => files.has(one)) || null;
}

/** The file a Python module name (dotted, relative with leading dots) names, else null */
function pyTarget(files, from, spec) {
  const dots = /^\.*/.exec(spec)[0].length, rest = spec.slice(dots).replace(/\./g, "/");
  let dir = path.posix.dirname(from);
  for (let i = 1; i < dots; i += 1) dir = path.posix.dirname(dir);
  const bases = dots ? [dir] : ["", dir];
  for (const base of bases) {
    const at = path.posix.normalize(path.posix.join(base, rest)).replace(/^\.$/, "");
    const hit = [`${at}.py`, path.posix.join(at, "__init__.py")].filter((one) => rest || one.endsWith("__init__.py")).map((one) => one.replace(/^\//, "")).find((one) => files.has(one));
    if (hit) return hit;
  }
  return null;
}

const gitFiles = (root) => [...new Set(execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", timeout: 20000,
  maxBuffer: 256 * 1024 * 1024, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).split("\0").filter(Boolean))];

/**
 * The read map: { tracked, files: Map<file, { row, parts, words, computed, pass, bind }>, importers: Map<file, Set<file>>, docs, notRead,
 * skipped: Map<ext, n>, total, read, partial }. Past `budgetMs` it stops reading and says so (`partial`).
 * shortcut: the identifier set of every file stays in memory, fine to some tens of thousands of files; an index on disk beyond that.
 */
function readProject(root, { now = Date.now, budgetMs = 10000 } = {}) {
  const listed = gitFiles(root);
  const map = { root, tracked: new Set(listed), files: new Map(), importers: new Map(), docs: [], notRead: [], skipped: new Map(), total: 0, read: 0, partial: false };
  const wanted = [];
  for (const file of listed) {
    if (LEFT_OUT.test(file)) continue;
    const row = rowFor(file);
    if (!row) {
      const ext = path.extname(file).toLowerCase();
      if (CODE_WITHOUT_ROW.has(ext)) map.skipped.set(ext, (map.skipped.get(ext) || 0) + 1);
      else if (DOCS.test(file)) map.docs.push(file);
      continue;
    }
    wanted.push([file, row]);
  }
  map.total = wanted.length;
  const start = now();
  for (const [file, row] of wanted) {
    if (now() - start > budgetMs) { map.partial = true; break; }
    let text;
    try {
      const stat = fs.lstatSync(path.join(root, file));
      if (!stat.isFile()) { map.notRead.push(file); continue; } // a link may lead out of the project
      if (stat.size > MAX_BYTES) { map.total -= 1; continue; } // over 1 MB: left out
      text = fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n?/g, "\n");
    } catch { map.notRead.push(file); continue; }
    const { imports, binds, ...found } = row.parse(text);
    map.files.set(file, { row, imports, ...found, pass: found.pass || (path.basename(file) === "__init__.py" && imports.length > 0),
      words: new Set(text.match(/[\w$]+/g)), bind: new Map(), binds });
    map.read += 1;
  }
  const seen = new Map();
  for (const [file, one] of map.files) {
    if (one.row.byName) continue;
    const python = one.row.name === "Python";
    for (const spec of one.imports) {
      const target = python ? pyTarget(map.files, file, spec) : jsTarget(root, map.files, file, spec, seen);
      if (!target || target === file) continue;
      const names = one.binds.get(spec);
      one.bind.set(target, one.bind.get(target) === null || !names ? null : new Set([...(one.bind.get(target) || []), ...names]));
      if (!map.importers.has(target)) map.importers.set(target, new Set());
      map.importers.get(target).add(file);
    }
  }
  return map;
}

module.exports = { LANGUAGES, isTest, rowFor, readProject };
