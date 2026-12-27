// Tests naming changed files (#1400): exact paths, or an exact folder and a quoted base name.
// Unproven roots, folder walks and helper reads are reported; they never select a whole lane.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const { scan } = require("./import-map");
const { expandLane } = require("./globs");
const { testParts } = require("./approval");
const { VERSION_FILES } = require("../lib/source");
const { shared } = require("./cache");
const { mergeBase, matches } = require("./plan");

const helper = (file) => /(?:^|\/)helpers\//.test(file);
// most literals are no path at all: only the ones normalize would change pay for it
const normal = (name) => /\\|\/\/|\/$|(^|\/)\.\.?(\/|$)|^$/.test(name) ? path.posix.normalize(name.replace(/\\/g, "/")).replace(/\/$/, "") : name;
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", timeout: 5000,
  maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });

/** Version-only changes do not add readers; unreadable or missing versions still do. */
function versionOnly(root, base, file) {
  if (!VERSION_FILES.includes(file)) return false;
  try {
    const before = JSON.parse(git(root, "show", `${mergeBase(root, base)}:${file}`));
    const after = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
    if (typeof before.version !== "string" || typeof after.version !== "string" || before.version === after.version) return false;
    delete before.version; delete after.version;
    return isDeepStrictEqual(before, after);
  } catch { return false; } // No proof of a version-only change means it is scanned.
}

/** Lazy input of makePlan: one scan of the judged tree, no partial result after a scan failure. */
function readersOf(root, lanes, { now = Date.now, base = "main" } = {}) {
  let state;
  const versions = new Map();
  const build = () => {
    const started = now();
    const withinTime = () => { if (now() - started > 20000) throw new Error("over 20 seconds"); };
    const tracked = git(root, "ls-files", "-z").split("\0").filter(Boolean);
    const folders = new Map();
    const isFile = (file) => {
      const folder = path.posix.dirname(file);
      if (!folders.has(folder)) {
        let entries;
        try { entries = fs.readdirSync(path.join(root, folder), { withFileTypes: true }); }
        catch (error) { if (error.code !== "ENOENT") throw error; entries = []; }
        folders.set(folder, new Set(entries.filter((one) => one.isFile()).map((one) => one.name)));
      }
      return folders.get(folder).has(path.posix.basename(file));
    };
    const locate = (from, spec) => {
      const at = normal(path.posix.join(path.posix.dirname(from), spec));
      if (at.startsWith("../") || !helper(at)) return null;
      return [at, `${at}.js`, `${at}.json`, `${at}/index.js`, `${at}.cjs`, `${at}.mjs`].find(isFile);
    };
    const known = new Map();
    const inspect = (file) => {
      withinTime();
      if (known.has(file)) return known.get(file);
      const text = fs.readFileSync(path.join(root, file), "utf8").split("\n")
        .map((line) => /^\s*(?:\/\/|\/\*|\*)/.test(line) ? "" : line).join("\n");
      const result = { paths: new Set(), names: new Set(), anchored: new Set(), exports: new Map() };
      known.set(file, result);
      const roots = new Map([["__dirname", path.posix.dirname(file)]]);
      for (const found of text.matchAll(/\bconst\s*\{([^}]+)\}\s*=\s*require\(\s*(["'])([^"']+)\2\s*\)/g)) {
        if (!found[3].startsWith(".")) continue;
        const target = locate(file, found[3]);
        if (!target) continue;
        const exported = inspect(target).exports;
        for (const field of found[1].split(",")) {
          const [name, local = name] = field.trim().split(/\s*:\s*/);
          if (exported.has(name)) roots.set(local, exported.get(name));
        }
      }
      const defaults = [...text.matchAll(/[(,]\s*([\w$]+)\s*=\s*([\w$]+)\s*(?=[,)])/g)];
      let nextDefault = 0;
      const bindDefaults = (until) => {
        while (nextDefault < defaults.length && defaults[nextDefault].index < until) {
          const [, name, value] = defaults[nextDefault++];
          if (roots.has(value)) roots.set(name, roots.get(value));
          else roots.delete(name);
        }
      };
      const parsed = scan(text);
      // a required JSON file is a read; required code is the lane globs' and the import map's
      for (const spec of parsed.requires) if (spec.endsWith(".json")) result.anchored.add(path.posix.join(roots.get("__dirname"), spec));
      for (const run of parsed.runs) {
        bindDefaults(run.start);
        const before = text.slice(Math.max(0, run.start - 300), run.start);
        const head = before.trimEnd(); // the lookbehind: without it this scan is quadratic in every word
        const anchor = head.endsWith(",") ? /(?<![\w$])[\w$]+$/.exec(head.slice(0, -1).trimEnd())?.[0] : undefined;
        const parts = run.parts.map((part) => part.replace(/\\/g, "/"));
        parts.forEach((part) => { result.names.add(part); result.paths.add(normal(part)); });
        result.paths.add(normal(parts.join("/")));
        if (roots.has(anchor)) {
          const at = normal(path.posix.join(roots.get(anchor), ...parts));
          if (!run.open) result.anchored.add(at);
          const binding = /\bconst\s+([\w$]+)\s*=\s*(?:fs\.realpathSync(?:\.native)?\(\s*)?(?:path\.)?(?:join|resolve)\(\s*[\w$]+\s*,\s*$/.exec(before);
          if (binding && !run.open) roots.set(binding[1], at);
        }
      }
      bindDefaults(Infinity);
      // scan intentionally drops interpolated templates; only a leading ${NAME}/ has an exact suffix.
      for (const found of text.matchAll(/`\$\{([\w$]+)\}\/([^`\n$]+)`/g)) {
        result.paths.add(normal(found[2]));
        if (roots.has(found[1])) result.anchored.add(normal(path.posix.join(roots.get(found[1]), found[2])));
      }
      for (const found of text.matchAll(/module\.exports\s*=\s*\{([^}]+)\}/g)) {
        for (const field of found[1].split(",")) {
          const [name, value = name] = field.trim().split(/\s*:\s*/);
          if (roots.has(value)) result.exports.set(name, roots.get(value));
        }
      }
      return result;
    };
    const listed = lanes.map((lane) => {
      withinTime();
      // Execution still expands and validates paths; discovery shares this one tracked snapshot.
      // a file deleted and not yet staged is still tracked: it is no test
      const paths = lane.testGlob ? tracked.filter((file) => matches(file, [].concat(lane.testGlob)) && isFile(file)) : null;
      const tests = testParts(paths ? [testParts(lane.command)?.head || lane.command, ...paths].join(" ") : lane.command)?.paths;
      return { name: lane.name, files: lane.files || [], tests: tests && !tests.some((file) => /[*?[{]/.test(file)) ? [...new Set(tests)].sort() : null };
    });
    for (const lane of listed) for (const file of lane.tests || []) inspect(file);
    const helpers = tracked.filter((file) => helper(file) && /\.[cm]?js$/.test(file) && isFile(file));
    helpers.forEach(inspect);
    withinTime();
    return { listed, known, helpers };
  };
  return (files) => {
    if (!files.length) return { readers: {}, readLines: [] };
    try {
      if (!state) state = build();
      const outside = new Set(); // lanes reading a changed file their own saved green does not cover
      const readers = {}, readLines = state.listed.filter((lane) => !lane.tests).map((lane) => `readers unknown: ${lane.name}`);
      const reads = (one, file) => file.includes("/")
        ? one.anchored.has(file) || one.paths.has(file) || (one.paths.has(path.posix.dirname(file)) && one.names.has(path.posix.basename(file)))
        : one.anchored.has(file);
      const may = (one, file) => one.paths.has(file) || (file.includes("/") && one.paths.has(path.posix.dirname(file)));
      for (const file of files) {
        if (!versions.has(file)) versions.set(file, versionOnly(root, base, file));
        if (versions.get(file)) continue;
        const unsure = new Set();
        for (const lane of state.listed) for (const test of lane.tests || []) {
          const one = state.known.get(test);
          if (reads(one, file)) {
            (readers[lane.name] ||= new Set()).add(test);
            // a listed test is left out of a cached lane's file key
            if (!shared(file) && (lane.tests.includes(file) || !matches(file, lane.files))) outside.add(lane.name);
          } else if (may(one, file)) unsure.add(test);
        }
        if (unsure.size) readLines.push(`may read ${file}: ${unsure.size} test files ${file.includes("/") ? `build paths under ${path.posix.dirname(file)}/` : "name it without a proven repository root"} (${[...unsure].slice(0, 3).join(", ")})`);
        const helped = state.helpers.filter((test) => reads(state.known.get(test), file) || may(state.known.get(test), file));
        if (helped.length) readLines.push(`may read ${file}: ${helped.length} test helper files name it (${helped.slice(0, 3).join(", ")})`);
      }
      return { readers: Object.fromEntries(Object.entries(readers).map(([name, tests]) => [name, [...tests].sort()])), readLines, outside: [...outside] };
    } catch (error) {
      // unread: the plan stands, and every run of it is red (readerRuns)
      const unread = `reads not scanned: ${String(error.message).split("\n")[0]}`;
      return { readers: {}, readLines: [unread], unread };
    }
  };
}

/** Extra runs retain their own approved command; profile subsets keep both sets of files. */
function readerRuns(root, plan, available, only = {}) {
  if (plan.unread) throw new Error(`${plan.unread}; which tests read the change is unknown, so no lane ran. Run it again, or trickster check --all`);
  const extras = [];
  for (const [name, files] of Object.entries(plan.readers || {})) {
    if (!files.length) continue;
    if (plan.lanes.some((lane) => lane.name === name)) {
      if (only[name]) only[name] = [...new Set([...only[name], ...files])].sort();
      // A lane key covers its globs: only a text outside them forbids an older green.
      if (plan.outside?.includes(name)) plan.forced = [...new Set([...(plan.forced || []), name])];
      else delete plan.readers[name];
    } else extras.push({ ...expandLane(root, available.find((lane) => lane.name === name)), readerFiles: files });
  }
  return extras;
}

module.exports = { readersOf, readerRuns };
