// The code map's questions (story #314): `parts`, `uses`, `touches`, `unused` (unused.js), each read fresh from the files.
// ask(root, ["parts"|"uses"|"touches"|"unused", ...args], { now, budgetMs }) -> { lines, data }. The text formats are in test/unit/code-map-journey.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readProject } = require("./read");

const QUESTIONS = ["parts", "uses", "touches", "unused"];
const PLAIN = /^[a-z][a-z0-9]*$/;
const MAX_LINES = 400, MIN_USERS = 3, MIN_NAME = 3, NOTE_FILES = 10;
const isTest = (file) => /(^|\/)tests?\//.test(file) || /(^|\/)(?:[^/]*\.test\.[^/]*|[^/]*_test\.[^/]*|test_[^/]*)$/.test(file);
const number = (n) => n.toLocaleString("en-US");
const slashes = (text) => String(text).replace(/\\/g, "/").replace(/^\.\//, "");
const cap = (list, more = NOTE_FILES) => list.slice(0, more).join(", ") + (list.length > more ? ` and ${list.length - more} more` : "");

/** The non-test files that hold each of `names` as a word: Map<name, Set<file>> */
function holding(map, names) {
  const found = new Map([...names].map((name) => [name, new Set()]));
  for (const [file, one] of map.files) {
    if (isTest(file)) continue;
    for (const word of one.words) found.get(word)?.add(file);
  }
  return found;
}

/** The non-test files that import `file`, directly or through a file that passes it on (`via`): Map<file, via|null> */
function importersOf(map, file) {
  const found = new Map();
  for (const one of map.importers.get(file) || []) if (!isTest(one)) found.set(one, null);
  for (const [pass] of [...found]) if (map.files.get(pass).pass) for (const next of map.importers.get(pass) || []) if (!isTest(next) && next !== file && !found.has(next)) found.set(next, pass);
  return found;
}

/** Whether a file that imports `target` names `name` from it (an import it cannot read binds any word) */
const names = (map, file, target, name) => { const bind = map.files.get(file).bind.get(target); return !bind || bind.has(name); };

/** The users of each home of `name`: { home, users: [{ file, how, via? }] } (a file that imports one home is no `by name` user of another) */
function usersOfName(map, name, homes, holders) {
  const known = new Set(homes.map((home) => home.file));
  const rows = homes.map((home) => {
    const users = [];
    for (const [file, via] of importersOf(map, home.file)) if (holders.has(file) && file !== home.file && names(map, file, via || home.file, name)) { users.push({ file, how: "imports", ...(via ? { via } : {}) }); known.add(file); }
    return { home, users };
  });
  // a part of a language that imports files, which no file imports, is no shared part: its name alone makes no user (common words)
  // a word is no sign of use when several homes share it or it is a plain lowercase word: `by name` then is only for a language that imports no file
  for (const row of rows) if (map.files.get(row.home.file).row.byName || (row.users.length && homes.length === 1 && !PLAIN.test(name))) for (const file of holders) if (!known.has(file)) row.users.push({ file, how: "by name" });
  return rows;
}

/** { name: [homes] } of every part of a non-test file; `shared`: only the parts another file can take */
function homesByName(map, under = "", shared = false) {
  const homes = new Map();
  for (const [file, one] of map.files) {
    if (isTest(file)) continue;
    for (const part of one.parts) {
      if (under && !file.startsWith(under)) continue;
      if (shared && !part.exported) continue;
      if (!homes.has(part.name)) homes.set(part.name, []);
      homes.get(part.name).push({ file, line: part.line, name: part.name, comment: part.comment, exported: part.exported });
    }
  }
  return homes;
}

/** The users of a whole file: its importers, and for a language that imports a namespace the files that hold one of its names */
function usersOfFile(map, file) {
  const users = [...importersOf(map, file)].map(([one, via]) => ({ file: one, how: "imports", ...(via ? { via } : {}) }));
  const own = map.files.get(file);
  if (own?.row.byName) {
    const seen = new Set(users.map((one) => one.file));
    for (const [other, one] of map.files) if (other !== file && !isTest(other) && !seen.has(other) && own.parts.some((part) => one.words.has(part.name))) users.push({ file: other, how: "by name" });
  }
  return users;
}

/** Lazy tests of a file: `chain` those that reach it through their imports (the import map's closure) or directly, `direct` those that use it themselves
 * (import its home and name the part, or hold its path in pieces) */
function testsReaching(map, notes) {
  let reached = null;
  const chain = (file, name = "") => {
    if (!reached) {
      reached = {};
      const tests = [...map.files.keys()].filter((one) => isTest(one) && /\.[cm]?js$/.test(one));
      try { if (tests.length) reached = require("../lanes/import-map").closure(map.root, tests); } catch (error) { notes.push(`tests: not followed (${String(error.message).split("\n")[0]})`); }
    }
    const found = new Set(Object.entries(reached).filter(([, one]) => one.files.includes(file)).map(([test]) => test));
    for (const test of map.importers.get(file) || []) if (isTest(test)) found.add(test);
    if (name && map.files.get(file)?.row.byName) for (const [test, one] of map.files) if (isTest(test) && one.words.has(name)) found.add(test); // a namespace import names no file
    return [...found].sort();
  };
  const direct = (file, name = "") => {
    const found = new Set([...(map.importers.get(file) || [])].filter((test) => isTest(test) && (!name || (map.files.get(test).words.has(name) && names(map, test, file, name)))));
    for (const [test, one] of map.files) if (isTest(test) && one.pieces.some((piece) => file === piece || file.endsWith(`/${piece}`))) found.add(test);
    if (name && map.files.get(file)?.row.byName) for (const [test, one] of map.files) if (isTest(test) && one.words.has(name)) found.add(test);
    return [...found].sort();
  };
  return { chain, direct };
}

/** `more`: the tests that reach the file only through other files, a count after the close ones */
const block = (header, users, tests, extra = [], more = 0) => [header,
  ...(users.length ? users.map((one) => `  ${one.how} ${one.file}${one.via ? ` via ${one.via}` : ""}`) : ["  no users outside its file"]),
  ...(tests.length || more ? [`  tests: ${tests.slice(0, NOTE_FILES).join(", ")}${more ? `${tests.length ? " and " : ""}${more} ${tests.length ? "more " : ""}that reach it through other files` : ""}`] : []), ...extra];
const byFile = (a, b) => (a.how === b.how ? a.file.localeCompare(b.file) : a.how === "imports" ? -1 : 1);

/** Documents that name one of `files`: their count (never users) */
function docsNaming(map, files) {
  let count = 0;
  for (const doc of map.docs) {
    let text;
    try { text = fs.readFileSync(path.join(map.root, doc), "utf8"); } catch { continue; }
    if (files.some((file) => text.includes(file))) count += 1;
  }
  return count;
}

/** What the answer cannot see, only the lines that apply */
function notes(map, extra, short) {
  const lines = [...extra];
  if (map.skipped.size) lines.push(`not read: ${[...map.skipped].sort((a, b) => b[1] - a[1]).map(([ext, n]) => `${number(n)} ${ext} files`).join(", ")}`);
  if (map.notRead.length) lines.push(`not read: ${cap(map.notRead)}`);
  const computed = [...map.files].filter(([, one]) => one.computed).map(([file]) => file), product = computed.filter((file) => !isTest(file));
  if (computed.length) lines.push(`computed names: ${[cap(product), computed.length > product.length ? `${computed.length - product.length} test files` : ""].filter(Boolean).join("; ")}`);
  if (short) lines.push("names under 3 letters: not followed");
  return lines;
}

function parts(map, args) {
  const under = args[0] ? `${slashes(args[0]).replace(/\/+$/, "")}/` : "";
  const homes = homesByName(map, under, true);
  const rows = [];
  const held = holding(map, [...homes.keys()].filter((name) => name.length >= MIN_NAME));
  const short = [...homes.keys()].some((name) => name.length < MIN_NAME);
  for (const [name, list] of homes) {
    if (name.length < MIN_NAME) continue;
    for (const row of usersOfName(map, name, list, held.get(name))) if (under || row.users.length >= MIN_USERS) rows.push({ ...row.home, users: row.users.length });
  }
  rows.sort((a, b) => b.users - a.users || a.file.localeCompare(b.file) || a.line - b.line);
  const shown = rows.slice(0, MAX_LINES);
  const lines = shown.map((one) => `${one.users} ${one.file}:${one.line} ${one.name}${one.comment ? `: ${one.comment}` : ""}`);
  if (rows.length > shown.length) lines.push(`${rows.length - shown.length} more: name a folder`);
  return { lines, data: { question: "parts", parts: shown, more: rows.length - shown.length }, short };
}

/** Spec value 7's two notes for the files asked about: users that import a part under another name, files that hold the path in pieces */
function seeing(map, files, names, extra) {
  const users = new Set(files.flatMap((file) => [...importersOf(map, file).keys()]));
  const renamed = [...users].filter((user) => names.some((name) => map.files.get(user).renamed.has(name)));
  const pieces = [...map.files].filter(([user, one]) => !users.has(user) && !isTest(user) && one.pieces.some((piece) => files.some((file) => file === piece || file.endsWith(`/${piece}`)))).map(([user]) => user);
  if (renamed.length) extra.push(`renamed on import: ${cap(renamed)}`);
  if (pieces.length) extra.push(`path in pieces: ${cap(pieces)}`);
}

function uses(map, args, extra) {
  if (!args[0]) throw new Error("usage: trickster map uses <file or name>");
  const target = slashes(args[0]);
  const testsOf = testsReaching(map, extra);
  if (map.tracked.has(target)) {
    const users = usersOfFile(map, target).sort(byFile), tests = testsOf.direct(target);
    seeing(map, [target], map.files.get(target)?.parts.map((part) => part.name) || [], extra);
    return { lines: block(target, users, tests), data: { question: "uses", homes: [{ file: target, users, tests }] }, files: [target] };
  }
  if (target.length < MIN_NAME) return { lines: [], data: { question: "uses", homes: [] }, short: true };
  const every = homesByName(map).get(target) || [], list = every.some((home) => home.exported) ? every.filter((home) => home.exported) : every; // a private copy of a shared name is no home of it
  seeing(map, list.map((home) => home.file), [target], extra);
  if (!list.length) return { lines: [`nothing found for ${target}: searched ${number(map.read)} files`], data: { question: "uses", homes: [] } };
  if (PLAIN.test(target) || list.length > 1) extra.push(`${target}: ${list.length > 1 ? "several homes" : "a plain lowercase word"}, found through imports only (a file that only holds the word is not listed)`);
  const rows = usersOfName(map, target, list, holding(map, [target]).get(target)).map(({ home, users }) => ({ ...home, users: users.sort(byFile), tests: testsOf.direct(home.file, target) }));
  return { lines: rows.flatMap((one) => block(`${one.name} ${one.file}:${one.line}`, one.users, one.tests)), data: { question: "uses", homes: rows }, files: list.map((home) => home.file) };
}

/** The files the branch changed (committed against its base, and not yet committed) */
function branchChanges(root) {
  const git = (...args) => { try { return execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", timeout: 20000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean); } catch { return null; } };
  let base = null;
  try { base = require("../lib/config").loadConfig(root)?.branches?.base; } catch { base = null; }
  const { remoteBase } = require("../lib/branches");
  const committed = git("diff", "--name-only", `${remoteBase(base || "main")}...HEAD`) || git("diff", "--name-only", `${base || "main"}...HEAD`) || [];
  return [...new Set([...committed, ...(git("ls-files", "-m", "-o", "--exclude-standard") || [])])];
}

/** { file: ["#1 declares f", ...] } of the open stories that declare or change a file that clashes with one of `files` */
function storiesOn(root, files, extra) {
  try {
    const Overlap = require("../story/overlap");
    const store = require("../story/store").openStore(root);
    const declared = Overlap.scan(store, 0, files, { exact: true, declaredOnly: true });
    const all = Overlap.scan(store, 0, files, { exact: true });
    const found = Object.create(null), seen = new Set(); // a file may be called "constructor"
    for (const [how, foundScan] of [["declares", declared], ["changes", all]]) {
      for (const hit of [...foundScan.hits, ...foundScan.drafts]) {
        const key = `${hit.other}|${hit.file}`;
        if (seen.has(key)) continue;
        seen.add(key);
        (found[hit.mine] ||= []).push({ id: hit.other, how, file: hit.file });
      }
    }
    return found;
  } catch (error) {
    extra.push(`stories not read: ${String(error.message).split("\n")[0]}`);
    return Object.create(null);
  }
}

function touches(map, args, extra) {
  const files = (args.length ? args : branchChanges(map.root)).map(slashes);
  const testsOf = testsReaching(map, extra), stories = storiesOn(map.root, files, extra);
  seeing(map, files, files.flatMap((file) => map.files.get(file)?.parts.map((part) => part.name) || []), extra);
  const found = files.map((file) => ({ file, users: usersOfFile(map, file).sort(byFile), tests: testsOf.direct(file), reach: testsOf.chain(file), stories: stories[file] || [] }));
  const lines = found.flatMap((one) => block(one.file, one.users, one.tests, one.stories.length ? [`  stories: ${one.stories.map((story) => `#${story.id} ${story.how} ${story.file}`).join(", ")}`] : [], one.reach.filter((test) => !one.tests.slice(0, NOTE_FILES).includes(test)).length));
  return { lines, data: { question: "touches", files: found }, files };
}

function ask(root, argv, options = {}) {
  const [question, ...args] = argv;
  if (!question) throw new Error(`usage: trickster map ${QUESTIONS.join("|")} [<folder, file or name>] [--json]`);
  if (!QUESTIONS.includes(question)) throw new Error(`unknown question "${question}": ask parts, uses, touches or unused`);
  if (question === "unused") return require("./unused").unused(root, options);
  const map = readProject(root, options), extra = [];
  const answer = { parts, uses, touches }[question](map, args, extra);
  const docs = answer.files ? docsNaming(map, answer.files) : 0;
  const lines = [...(map.partial ? [`partial: ${number(map.read)} of ${number(map.total)} files read`] : []), ...answer.lines, ...(docs ? [`docs: ${docs}`] : []), ...notes(map, extra, answer.short)];
  return { lines, data: { ...answer.data, ...(docs ? { docs } : {}), ...(map.partial ? { partial: { read: map.read, total: map.total } } : {}), notes: lines.filter((line) => /^(?:not read|computed names|names under|stories not|tests:\s+not)/.test(line)) } };
}

module.exports = { ask, isTest };
