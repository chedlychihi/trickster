// Tests naming changed files (#1400): whole file names, plus the folder name when the file name is repeated.
// Folder walks, helper reads and frequent root names without a repository-folder hint are reported.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const { expandLane } = require("./globs");
const { testParts } = require("./approval");
const { VERSION_FILES } = require("../lib/source");
const { shared } = require("./cache");
const { mergeBase, matches } = require("./plan");

const helper = (file) => /(?:^|\/)helpers\//.test(file);
const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", timeout: 5000,
  maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
const word = (text, name) => {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1))
    if (!/[\w-]/.test(text[at - 1] || " ") && !/[\w-]/.test(text[at + name.length] || " ")) return true;
  return false;
};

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
  const build = (withinTime) => {
    const tracked = git(root, "ls-files", "-z").split("\0").filter(Boolean);
    const names = new Map(), folders = new Map(), known = new Map();
    for (const file of tracked) {
      const name = path.posix.basename(file);
      names.set(name, (names.get(name) || 0) + 1);
    }
    const isFile = (file) => {
      const folder = path.posix.dirname(file);
      if (!folders.has(folder)) {
        let entries;
        try { entries = fs.readdirSync(path.join(root, folder), { withFileTypes: true }); }
        catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error; entries = []; }
        folders.set(folder, new Set(entries.filter((one) => one.isFile()).map((one) => one.name)));
      }
      return folders.get(folder).has(path.posix.basename(file));
    };
    const listed = lanes.map((lane) => {
      withinTime();
      // Discovery shares one tracked snapshot; execution still validates and approves the command.
      const valid = (file) => /^test\/[\w./-]+\.test\.js$/.test(file) && isFile(file);
      const parts = testParts(lane.command);
      const paths = lane.testGlob ? tracked.filter((file) => matches(file, [].concat(lane.testGlob)) && isFile(file)) : null;
      const tests = parts && !parts.paths.every(valid) ? null : testParts(paths ? [parts?.head || lane.command, ...paths].join(" ") : lane.command)?.paths;
      return { name: lane.name, files: lane.files || [], tests: tests?.length && tests.every(valid)
        ? [...new Set(tests)].sort() : null };
    });
    const tests = [...new Set(listed.flatMap((lane) => lane.tests || []))];
    const helpers = tracked.filter((file) => helper(file) && /\.[cm]?js$/.test(file) && isFile(file));
    for (const file of new Set([...tests, ...helpers])) {
      withinTime();
      // raw text, comments too: stripping them can drop real code, a comment only adds a run
      const text = fs.readFileSync(path.join(root, file), "utf8");
      known.set(file, { text, root: /\b(?:__dirname|ROOT)\b/.test(text),
        walk: /\b(?:readdir(?:Sync)?|walk\w*|list\w*|glob\w*|copyTree)\b|ls-files|recursive\s*:\s*true/.test(text) });
    }
    return { listed, known, tests, helpers, names };
  };
  return (files) => {
    if (!files.length) return { readers: {}, readLines: [] };
    try {
      const started = now();
      const withinTime = () => { if (now() - started > 20000) throw new Error("over 20 seconds"); };
      if (!state) state = build(withinTime);
      const outside = new Set(); // lanes reading a changed file their own saved green does not cover
      const readers = {}, readLines = state.listed.filter((lane) => !lane.tests).map((lane) => `readers unknown: ${lane.name}`);
      const report = (file, tests, why) => {
        if (tests.size) readLines.push(`may read ${file}: ${tests.size} ${why} (${[...tests].sort().slice(0, 3).join(", ")})`);
      };
      for (const file of files) {
        withinTime();
        if (!versions.has(file)) versions.set(file, versionOnly(root, base, file));
        if (versions.get(file)) continue;
        const name = path.posix.basename(file), folder = path.posix.dirname(file), parent = path.posix.basename(folder), top = file.split("/")[0];
        const named = (one) => word(one.text, name) && (folder === "." || (state.names.get(name) || 0) < 2 || word(one.text, parent));
        const walks = (one) => folder !== "." && one.walk && word(one.text, top);
        const naming = new Set(state.tests.filter((test) => named(state.known.get(test))));
        const ext = path.posix.extname(name), stem = name.slice(0, name.length - ext.length);
        // `${stem}.js`: a name built in the test. Common stems, so it is only printed.
        const built = (one) => ext !== "" && ['"', "'", "`"].some((quote) => one.text.includes(quote + stem + quote)) &&
          one.text.includes(ext) && (folder === "." || word(one.text, parent));
        const frequentRoot = folder === "." && naming.size > 40;
        const unsure = new Set();
        for (const lane of state.listed) for (const test of lane.tests || []) {
          withinTime();
          const one = state.known.get(test);
          if (naming.has(test) && (!frequentRoot || one.root)) {
            (readers[lane.name] ||= new Set()).add(test);
            // A listed test is left out of a cached lane's file key.
            if (!shared(file) && (lane.tests.includes(file) || !matches(file, lane.files))) outside.add(lane.name);
          } else if (naming.has(test) || walks(one)) unsure.add(test);
        }
        report(file, unsure, frequentRoot ? "test files name it without a repository folder" : `test files walk or list ${top}/`);
        report(file, new Set(state.tests.filter((test) => !naming.has(test) && !unsure.has(test) && built(state.known.get(test)))),
          "test files hold its stem, extension and folder");
        report(file, new Set(state.helpers.filter((test) => [named, walks, built].some((reads) => reads(state.known.get(test))))), "test helper files name it");
      }
      withinTime();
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

module.exports = { readersOf, readerRuns, versionOnly };
