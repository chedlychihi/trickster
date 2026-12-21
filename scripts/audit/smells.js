// Code smells counted per file under runtime.scanRoots (spec switch-part-e, value 1): silent-catch, import-cycle,
// window-child, duplicate-key. `count(files)` -> { "<file>:<kind>": n }, the keys of the codeSmells ratchet.
// Tests: test/unit/audit-smells.test.js.
const path = require("node:path");

const GAP = String.raw`(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*(?:\n|$))*`;
const SILENT = [new RegExp(String.raw`\bcatch\s*(?:\([^)]*\))?\s*\{${GAP}\}`, "g"), new RegExp(String.raw`\.catch\(\s*(?:\(\s*\w*\s*\)|\w+)\s*=>\s*\{${GAP}\}\s*\)`, "g")];
const CHILD = /(?<![\w$])(?:(\w+)\s*\.\s*)?(spawnSync|spawn|execFileSync|execFile|execSync|exec|fork)\s*\(/g;
const PROCESS_OBJECT = /^(?:cp|child_?process|childProcess|child)$/i;
const TAKEN = /\{([^}]*)\}\s*(?:=\s*require\(\s*|from\s*)["'](?:node:)?child_process["']/g;

const silentCatches = (text) => SILENT.reduce((sum, re) => sum + (text.match(re) || []).length, 0);

/** The text between the parenthesis opened just before `from` and its match */
function argumentText(text, from) {
  let depth = 1, i = from;
  for (; i < text.length && depth > 0; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
  }
  return text.slice(from, i);
}

/** The names a file takes from child_process: `const { spawn } = require(...)` or `import { spawn } from ...`;
 * shortcut: a renamed one (`{ spawn: run }`) is not counted, upgrade when a project renames them */
function takenNames(text) {
  const names = new Set();
  for (const match of text.matchAll(TAKEN)) for (const part of match[1].split(",")) names.add(part.split(/:|\bas\b/)[0].trim());
  return names;
}

function windowChildren(text) {
  let count = 0;
  const taken = takenNames(text);
  for (const match of text.matchAll(CHILD)) {
    if (/function\s+$/.test(text.slice(Math.max(0, match.index - 12), match.index))) continue; // a declaration
    if (match[1] && !PROCESS_OBJECT.test(match[1])) continue; // regex.exec(...), obj.fork(...)
    if (!match[1] && !taken.has(match[2])) continue; // a parameter or local of that name, not child_process's
    if (!/windowsHide/.test(argumentText(text, match.index + match[0].length))) count++;
  }
  return count;
}

/** The number of keys given twice in one object of a JSON text */
function duplicateKeys(text) {
  const stack = [];
  let count = 0, i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      const top = stack[stack.length - 1];
      if (top && top.expectKey) {
        const key = text.slice(i + 1, j);
        if (top.keys.has(key)) count++;
        top.keys.add(key);
        top.expectKey = false;
      }
      i = j + 1;
      continue;
    }
    if (ch === "{") stack.push({ keys: new Set(), expectKey: true, object: true });
    else if (ch === "[") stack.push({ object: false });
    else if (ch === "}" || ch === "]") stack.pop();
    else if (ch === "," && stack.length && stack[stack.length - 1].object) stack[stack.length - 1].expectKey = true;
    i++;
  }
  return count;
}

function resolveImport(from, spec, known) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  return [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`, `${base}/index.js`].find((one) => known.has(one));
}

/** Import cycles (strongly connected sets of relative requires), each charged to its first file in path order: [file] */
function importCycles(files) {
  const known = new Set(files.map((one) => one.file));
  const edges = new Map();
  for (const { file, text } of files) {
    if (!/\.(c|m)?js$/.test(file)) continue;
    const targets = new Set();
    for (const m of text.matchAll(/\brequire\(\s*["'](\.[^"']*)["']\s*\)|\bfrom\s+["'](\.[^"']*)["']|\bimport\s+["'](\.[^"']*)["']/g)) {
      const target = resolveImport(file, m[1] || m[2] || m[3], known);
      if (target) targets.add(target);
    }
    edges.set(file, [...targets]);
  }
  const index = new Map(), low = new Map(), on = new Set(), stack = [], cycles = [];
  let next = 0;
  const visit = (node) => {
    index.set(node, next); low.set(node, next++); stack.push(node); on.add(node);
    for (const to of edges.get(node) || []) {
      if (!index.has(to)) { visit(to); low.set(node, Math.min(low.get(node), low.get(to))); }
      else if (on.has(to)) low.set(node, Math.min(low.get(node), index.get(to)));
    }
    if (low.get(node) !== index.get(node)) return;
    const group = [];
    let one;
    do { one = stack.pop(); on.delete(one); group.push(one); } while (one !== node);
    if (group.length > 1 || (edges.get(node) || []).includes(node)) cycles.push(group.sort()[0]);
  };
  for (const node of [...edges.keys()].sort()) if (!index.has(node)) visit(node);
  return cycles;
}

/** files: [{ file, text }] (.js/.cjs/.mjs and .json) -> { "<file>:<kind>": count } of the non-zero counts */
function count(files) {
  const found = {};
  const add = (file, kind, n) => { if (n > 0) found[`${file}:${kind}`] = (found[`${file}:${kind}`] || 0) + n; };
  for (const { file, text } of files) {
    if (/\.json$/.test(file)) add(file, "duplicate-key", duplicateKeys(text));
    else { add(file, "silent-catch", silentCatches(text)); add(file, "window-child", windowChildren(text)); }
  }
  for (const file of importCycles(files)) add(file, "import-cycle", 1);
  return found;
}

module.exports = { count, silentCatches, windowChildren, duplicateKeys, importCycles };
