// The import map (#677 part 2a, docs/specs/gates-read-profile-parts.md A1, A2, A4, A5, A8, A9): which test files a
// changed file reaches, by a regex scan with no parser. `only` is what a GitHub-route `check --light` runs (part 2b).
// Comments are scanned too: a false edge only adds tests.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { matches } = require("./plan");
const { testParts } = require("./approval");
const { CONFIG_FILE } = require("../lib/config");

const MANIFESTS = new Set(["package.json", ".claude-plugin/plugin.json", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"]);
const JS = /\.[cm]?js$/;
// `require` is grouped so this file does not mark itself opaque
const SPEC = /(?:(?:require)(?:\.resolve)?\s*\(|\bimport\s*\(|\bfrom\b|\bimport\b)\s*(['"`])(\.{1,2}(?:\/[^'"`\n]*)?)\1/g;
const CALL = /(?<![.\w$])(?:require|import)\(/g;
// shortcut: no tokenizer, a quote inside a regex literal can hide the literals after it on that line, a parser when a miss shows
const LITERAL = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\\n]|\\.)*`/g;

/** A call whose argument holds no quote at all, however deeply its parentheses nest */
function dynamic(text, from) {
  for (let at = from, depth = 1; at < text.length && !"'\"`".includes(text[at]); at += 1) {
    if (text[at] === "(") depth += 1;
    else if (text[at] === ")" && !(depth -= 1)) return Boolean(text.slice(from, at).trim());
  }
  return false;
}

/** One file's raw edges: relative specs, runs of string literals (`open`: a non-literal follows), and `opaque` */
function scan(text) {
  const requires = [...text.matchAll(SPEC)].map((found) => found[2]);
  const opaque = [...text.matchAll(CALL)].some((found) => dynamic(text, found.index + found[0].length));
  const runs = [];
  let run = null;
  const close = () => {
    if (!run) return;
    const after = text.slice(run.end, run.end + 200);
    run.open = /^\s*,\s*[^\s\])},]/.test(after);
    run.array = /\[\s*$/.test(text.slice(Math.max(0, run.start - 200), run.start)) && /^\s*,?\s*\]/.test(after);
    run.here = /__dirname\s*,\s*$/.test(text.slice(Math.max(0, run.start - 200), run.start));
    runs.push(run);
    run = null;
  };
  for (const found of text.matchAll(LITERAL)) {
    const value = found[0].slice(1, -1);
    if (found[0][0] === "`" && value.includes("${")) { close(); continue; }
    if (run && !/^\s*,\s*$/.test(text.slice(run.end, found.index))) close();
    if (!run) run = { parts: [], start: found.index };
    run.parts.push(value);
    run.end = found.index + found[0].length;
  }
  close();
  return { requires, runs, opaque };
}

/** The file a relative spec of `from` names, else its bare path; null outside the repository */
function resolve(root, from, spec) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  if (base === ".." || base.startsWith("../")) return null;
  const isFile = (one) => { try { return fs.statSync(path.join(root, one)).isFile(); } catch { return false; } };
  return [base, `${base}.js`, `${base}.json`, path.posix.join(base, "index.js"), `${base}.cjs`, `${base}.mjs`].find(isFile) || base;
}

/** Walks the tests' edges: Map<test, Map<reached file, first hop>> and the opaque files; throws past 20 seconds */
function walk(root, tests, { now = Date.now } = {}) {
  const started = now();
  const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", timeout: 5000, maxBuffer: 64 * 1024 * 1024,
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).split("\0").filter(Boolean));
  const below = new Map(), top = new Set();
  for (const file of tracked) {
    const parts = file.split("/");
    if (parts.length > 1) top.add(parts[0]);
    for (let i = 1; i < parts.length; i += 1) {
      const folder = parts.slice(0, i).join("/");
      if (!below.has(folder)) below.set(folder, []);
      if (JS.test(file)) below.get(folder).push(file);
    }
  }
  const known = new Map(), opaque = new Set();
  const edges = (file) => {
    if (known.has(file)) return known.get(file);
    if (now() - started > 20000) throw new Error("over 20 seconds");
    const next = new Set();
    known.set(file, next);
    if (!JS.test(file)) return next;
    let text;
    try { text = fs.readFileSync(path.join(root, file), "utf8"); } catch (error) { if (error.code === "ENOENT") return next; throw error; }
    const found = scan(text);
    if (found.opaque) opaque.add(file);
    for (const spec of found.requires) { const one = resolve(root, file, spec); if (one && fs.existsSync(path.join(root, one))) next.add(one); }
    const folder = (name) => { for (const one of below.get(name) || []) next.add(one); };
    for (const { parts, open, array, here } of found.runs) {
      if (here) { // from the file's own folder
        const near = path.posix.join(path.posix.dirname(file), ...parts).replace(/\/+$/, "");
        if (tracked.has(near)) next.add(near);
        if (open) folder(near);
        continue;
      }
      for (const one of parts) if (one.includes("/") && tracked.has(one)) next.add(one);
      const joined = parts.join("/").replace(/\/+$/, "");
      if (tracked.has(joined)) next.add(joined);
      if (open) folder(joined);
      // a list of top-level names (the helper that copies the tree), not path segments such as ["scripts", "lib"]
      if (array && parts.every((one) => top.has(one) || tracked.has(one))) parts.forEach((one) => top.has(one) && folder(one));
    }
    return next;
  };
  const reached = new Map();
  for (const test of tests) {
    const hops = new Map(), queue = [test];
    for (let i = 0; i < queue.length; i += 1) {
      for (const next of edges(queue[i])) {
        if (next === test || hops.has(next)) continue;
        hops.set(next, i ? hops.get(queue[i]) : next);
        queue.push(next);
      }
    }
    reached.set(test, hops);
  }
  return { reached, opaque };
}

/** { <test>: { files: reached files, opaque: files with a dynamic require among the test and those } } */
function closure(root, tests) {
  const { reached, opaque } = walk(root, tests);
  return Object.fromEntries([...reached].map(([test, hops]) => [test,
    { files: [...hops.keys()], opaque: [test, ...hops.keys()].filter((file) => opaque.has(file)) }]));
}

/** A5 without A5.3: per lane, `full` (the reason the whole lane runs) or the planned test files with theirs */
function select(lanes, files, { reached, opaque }, { fallback, configLanes }) {
  const picked = lanes.map((lane) => ({ name: lane.name, tests: testParts(lane.command)?.paths, globs: lane.files || [], full: null, only: new Map() }));
  const whole = (lane, why) => { lane.full ||= why; };
  const add = (lane, test, why) => { if (!lane.only.has(test)) lane.only.set(test, why); };
  for (const file of files) {
    const covered = picked.filter((lane) => matches(file, lane.globs));
    const holders = picked.filter((lane) => lane.tests?.includes(file));
    const config = file === CONFIG_FILE || MANIFESTS.has(file);
    for (const lane of holders) add(lane, file, "changed");
    if (file === CONFIG_FILE) for (const lane of picked) if (!configLanes || configLanes.includes(lane.name)) whole(lane, `${file}: config`);
    if (!covered.length && !holders.length) {
      for (const lane of picked) if (lane.name === fallback && file !== CONFIG_FILE) whole(lane, `${file}: no lane owns it`);
      continue;
    }
    for (const lane of covered) {
      if (holders.includes(lane)) continue;
      if (config || !JS.test(file)) { whole(lane, `${file}: ${config ? "config" : "not a JS file"}`); continue; }
      if (file.startsWith("test/helpers/")) { whole(lane, `${file}: helper edit`); continue; } // #710: its lane runs whole
      if (covered.length > 1) { whole(lane, `${file}: shared by ${covered.length} lanes`); continue; }
      if (!lane.tests) continue;
      const hits = lane.tests.filter((test) => reached.get(test).has(file));
      if (!hits.length) whole(lane, `${file}: no test imports it`);
      else if (hits.length * 2 > lane.tests.length) whole(lane, `${file}: wide (${hits.length} of ${lane.tests.length})`);
      else for (const test of hits) {
        const hop = reached.get(test).get(file);
        add(lane, test, hop === file ? `imports ${file}` : `reaches ${file} through ${hop}`);
      }
    }
  }
  for (const lane of picked) {
    if (!lane.tests || lane.full) continue;
    // the map cannot know what a pattern holds, so such a lane is never narrowed
    if (lane.tests.some((test) => /[*?[{]/.test(test))) { whole(lane, "a listed test is a pattern"); continue; }
    if (!lane.only.size) { whole(lane, "no changed file"); continue; }
    for (const test of lane.tests) {
      const dynamic = [test, ...reached.get(test).keys()].find((file) => opaque.has(file));
      if (dynamic) add(lane, test, `dynamic require in ${dynamic}`);
    }
  }
  return picked;
}

/** A9's block, at most 20 files a lane; `lanes` holds each listed lane's whole file list for the run record, `only`
 * the lanes the plan runs a subset of */
function block(picked, changed, planOnly) {
  const planned = (lane) => (lane.full ? lane.tests : lane.tests.filter((test) => lane.only.has(test)));
  const listed = picked.filter((lane) => lane.tests);
  const count = (of) => listed.reduce((sum, lane) => sum + of(lane).length, 0);
  const lines = [`affected: ${changed} changed files, ${count(planned)} of ${count((lane) => lane.tests)} test files in ${picked.length} lanes${planOnly ? " (plan only: the lanes run in full)" : ""}`];
  for (const lane of picked) {
    if (!lane.tests) { lines.push(`  ${lane.name}: whole lane (no test list)`); continue; }
    if (lane.full) { lines.push(`  ${lane.name}: all ${lane.tests.length} files   ${lane.full}`); continue; }
    const tests = planned(lane), shown = tests.slice(0, 20);
    const width = Math.max(...shown.map((test) => test.length));
    lines.push(`  ${lane.name}: ${tests.length} of ${lane.tests.length} files`);
    for (const test of shown) lines.push(`    ${test.padEnd(width)}   ${lane.only.get(test)}`);
    if (tests.length > shown.length) lines.push(`    + ${tests.length - shown.length} more`);
  }
  const lists = (of) => Object.fromEntries(of.map((lane) => [lane.name, planned(lane)]));
  return { lines, lanes: lists(listed), only: lists(listed.filter((lane) => planned(lane).length < lane.tests.length)) };
}

/** The plan of `lanes` (expanded, as selected) for the changed `files`; never throws (A8) */
function affected(root, lanes, files, options = {}) {
  try {
    const map = walk(root, [...new Set(lanes.flatMap((lane) => testParts(lane.command)?.paths || []))], options);
    return block(select(lanes, files, map, options), files.length, options.planOnly ?? true);
  } catch (error) {
    return { lines: [`import map not built (${String(error.message).split("\n")[0]}): running the selected lanes in full`] };
  }
}

module.exports = { MANIFESTS, scan, resolve, closure, affected };
