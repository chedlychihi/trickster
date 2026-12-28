// Owner-confirmed target pictures. No UI means these checks are off.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { matches } = require("../lanes/plan");
const { remoteBase } = require("./branches");

// Keep the lane matcher and expand extension lists such as **/*.{html,css} for UI patterns.
function expand(pattern) {
  const group = /\{([^{}]+)\}/.exec(pattern);
  return group ? group[1].split(",").flatMap((part) => expand(pattern.replace(group[0], part))) : [pattern];
}

function isScreenChange(files, config) {
  if (!config.ui) return false;
  const patterns = config.ui.files ?? ["**/*.{html,css,scss,jsx,tsx,vue,svelte}"];
  // #1181: a drawing's page under docs/specs/ is never a screen change
  return files.map((file) => file.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "")).some((file) => !/^docs\/specs\//i.test(file) && matches(file, patterns.flatMap(expand)));
}

/** #797: the base's ui.files over the PR's diff, letter case ignored as the other gate globs do; unset, empty or unread (null) asks */
function needsLook(files, config) {
  const patterns = config.ui.files;
  if (!files || !patterns?.length) return true;
  const lower = (list) => list.map((one) => one.toLowerCase());
  return isScreenChange(lower(files), { ui: { files: lower(patterns) } });
}

/** #973: `Words: "<old>" → "<new>"; … (owner confirmed)` → [[old, new]], else null. Both sides are visible text */
function readWords(specText) {
  const line = /^Words:([^\n]*(?:\n[ \t]+[^\n]+)*?)\(owner confirmed\)[ \t]*$/m.exec(specText.replace(/\r\n?/g, "\n"));
  if (!line) return null;
  const pairs = line[1].trim().split(/\s*;\s*(?=")/).map((one) => /^"([^"<>{}=;]+)"\s*(?:→|->)\s*"([^"<>{}=;]+)"$/.exec(one.trim()));
  return pairs.every((pair) => pair && /\p{L}/u.test(pair[1]) && /\p{L}/u.test(pair[2])) ? pairs.map((pair) => [pair[1], pair[2]]) : null;
}

const heads = (text, story) => require("../story/spec-heading").ownersOf(text).includes(Number(story));

/** A spec the merge's words proof would not read: on the base exactly as it is, and its heading does not name this story */
function otherStorys(root, base, spec, text, story) {
  if (heads(text, story)) return false;
  try {
    const ref = require("../checks/feature-tests").baseRef(root, base);
    const there = execFileSync("git", ["show", `${ref}:${spec}`], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    return there.replace(/\r\n?/g, "\n") === text.replace(/\r\n?/g, "\n");
  } catch { return false; } // not on the base: the branch brings it
}

/** The confirmed pairs of the story's specs at `head` (by heading, or changed by the branch) that carry no Targets line */
function wordsOf(read, head, fork, story) {
  let found = [];
  try { found = read("grep", "-l", "-E", "^Words:", head, "--", "docs/specs").split("\n").filter(Boolean).map((row) => row.slice(head.length + 1)); } catch (error) { if (error.status !== 1) throw error; }
  const changed = new Set(read("diff", "--name-only", "--no-renames", fork, head, "--", "docs/specs").split("\n"));
  return found.flatMap((file) => {
    const text = read("show", `${head}:${file}`).replace(/\r\n?/g, "\n");
    if (/^Targets:/m.test(text) || !(changed.has(file) || heads(text, story))) return [];
    return readWords(text) || [];
  });
}

/** #973: the story's specs at `head` confirm words only */
function wordsStory(root, base, head, story) {
  const read = (...args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).replace(/\r?\n$/, "");
  return wordsOf(read, head, read("merge-base", base, head), story).length > 0;
}

/** `file:line` of the first change in `file` that is more than the confirmed words, else null */
function beyondWords(read, fork, head, file, pairs) {
  const to = new Map(pairs), olds = new RegExp([...to.keys()].sort((a, b) => b.length - a.length).map((one) => one.replace(/[.*+?^$()|[\]\\]/g, "\\$&")).join("|"), "g");
  const out = read("diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", fork, head, "--", file), hunks = out.split(/^(?=@@ )/m).slice(1);
  if (!hunks.length && /^Binary files /m.test(out)) return `${file}:1`;
  for (const hunk of hunks) {
    const [top, ...body] = hunk.split("\n");
    const start = Number(/\+(\d+)/.exec(top)[1]);
    if (/\.(?:css|scss|sass|less)$/i.test(file)) return `${file}:${start}`;
    const side = (sign) => body.filter((line) => line.startsWith(sign)).map((line) => line.slice(1));
    const removed = side("-"), added = side("+");
    for (let at = 0; at < Math.max(removed.length, added.length); at += 1) {
      if (removed[at] === undefined || added[at] === undefined || removed[at].replace(olds, (old) => to.get(old)) !== added[at]) return `${file}:${start + at}`;
    }
  }
  return null;
}

/** #1328 value 6: the story's specs at `head` (changed by the branch, or named by their heading) with a Targets line: [{ path, text }] */
function targetSpecs(root, base, head, story) {
  const read = (...args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).replace(/\r?\n$/, "");
  const fork = read("merge-base", require("../checks/feature-tests").baseRef(root, base), head);
  const changed = new Set(read("diff", "--name-only", "--no-renames", fork, head, "--", "docs/specs").split("\n"));
  let found = [];
  try { found = read("grep", "-l", "-E", "^Targets:", head, "--", "docs/specs").split("\n").map((row) => row.slice(head.length + 1)); } catch (error) { if (error.status !== 1) throw error; }
  return found.filter((file) => /^docs\/specs\/[^/]+\.md$/i.test(file))
    .map((file) => ({ path: file, text: read("show", `${head}:${file}`) }))
    .filter((spec) => changed.has(spec.path) || heads(spec.text, story));
}

/** #973 value 7: why the screen change of a story with a `Words:` line is more than those words, else null */
function wordsRefusal(root, { story, config, base, head }) {
  if (!story || !config.ui) return null;
  const read = (...args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).replace(/\r?\n$/, "");
  const fork = read("merge-base", remoteBase(base), head);
  const pairs = wordsOf(read, head, fork, story.id);
  if (!pairs.length) return null;
  for (const file of read("diff", "--name-only", "--no-renames", fork, head).split("\n").filter(Boolean)) {
    const where = isScreenChange([file], config) && beyondWords(read, fork, head, file, pairs);
    if (where) return `not only words: ${where}; a layout, colour or new part needs a target picture`;
  }
  return null;
}

/** The confirmed `Targets:` entries as { entry, picture, sha } (`-2.png` follows the first's name; no picture: not a `<png>@<sha7>`); null: not confirmed, undefined: no line */
function targetEntries(specText) {
  const header = /^Targets:([^\n]*(?:\n[ \t]+[^\n]+)*)/m.exec(specText.replace(/\r\n?/g, "\n"));
  if (!header) return undefined;
  const confirmed = /^(.*?)\s*\(owner confirmed\)(?:\s*;[^\n]*)?\s*$/s.exec(header[1].replace(/`/g, ""));
  if (!confirmed) return null;
  let first;
  return confirmed[1].split(",").map((entry) => {
    const target = /^(.+\.png)@([a-f0-9]{7})$/i.exec(entry.trim());
    if (!target) return { entry: entry.trim() };
    let picture = target[1].replace(/\\/g, "/");
    if (/^-\d+\.png$/.test(picture) && first) picture = first.replace(/-\d+\.png$/i, picture);
    first ??= picture;
    return { entry: entry.trim(), picture, sha: target[2].toLowerCase() };
  });
}

/** The line `drawings built` writes: it starts with a picture and its fingerprint, so prose ("Built: tests pass.") never is one */
const BUILT = /^Built:[ \t]*`?docs\/specs\/pictures\/[^\s,;`]+\.(?:png|jpe?g|gif|webp)`?@[a-f0-9]{7}[^\r\n]*(?:\r?\n[ \t]+[^\r\n]+)*/mi;

/** The shelf entries `<sha7>-<name>` the Built: line lists as replaced, never what it names itself; null: it lists none */
function builtReplaces(specText) {
  const list = /\(#\d+, replaces ([^\r\n]*)\)/.exec(BUILT.exec(specText)?.[0] ?? "")?.[1];
  if (list === undefined) return null;
  const own = new Set(linePieces(specText, "Built").map((one) => `${one.sha}-${path.posix.basename(one.file)}`));
  return new Set(list.split(", ").filter((entry) => !own.has(entry)));
}

/** The `<picture>@<sha7>` pieces of a `Targets:`, `Components:` or `Built:` line, confirmed or not: [{ file, sha }] */
function linePieces(specText, name) {
  const text = specText.replace(/\r\n?/g, "\n");
  const line = name === "Built" ? BUILT.exec(text)?.[0].slice(name.length + 1) : new RegExp(`^${name}:([^\\n]*(?:\\n[ \\t]+[^\\n]+)*)`, "m").exec(text)?.[1];
  let first;
  return [...(line?.replace(/`/g, "") ?? "").matchAll(/([^\s;,]+\.(?:png|jpe?g|gif|webp))@([a-f0-9]{7})/gi)].map(([, written, sha]) => {
    let file = written.replace(/\\/g, "/");
    if (/^-\d+\.png$/.test(file) && first) file = first.replace(/-\d+\.png$/i, file); // `-2.png` follows the first one's name
    first ??= file;
    return { file, sha: sha.toLowerCase() };
  });
}

/**
 * The header's pictures in order, or a reason; hash exactly as the owner's git hash-object confirmation did. A missing one is
 * put back by its fingerprint (#1252: git's store, then with `spec` and `fetch` the server's shelf). A `story` that the spec's
 * heading does not name reads `Built:`, the real screen; the spec's own story does so only when its drawing is gone
 */
function readTargets(specText, root, { spec, story, fetch = false } = {}) {
  const read = (list) => picturesOf(list, root, { spec, fetch });
  const built = story === undefined ? [] : linePieces(specText, "Built").map((one) => ({ picture: one.file, sha: one.sha }));
  if (built.length && !heads(specText, story)) return read(built);
  const entries = targetEntries(specText);
  if (entries === undefined) return readWords(specText) ? { pictures: [], words: true } : { reason: "no Targets line" }; // #973: words only
  if (!entries) return { reason: "no owner-confirmed Targets line" };
  const own = read(entries);
  return own.gone && built.length ? read(built) : own; // a redrawn or refused picture is never covered by Built:
}

function picturesOf(entries, root, { spec, fetch }) {
  const pictures = [];
  let missing = null;
  for (const { picture, sha: confirmed } of entries) {
    if (!picture) return { reason: "no confirmed pictures in Targets line" };
    try {
      if (path.win32.isAbsolute(picture) || path.posix.isAbsolute(picture)) throw new Error("outside root");
      if (!fs.existsSync(path.resolve(root, picture))) require("./shelf").restore(root, picture, confirmed, { spec, fetch });
      const file = fs.realpathSync.native(path.resolve(root, picture));
      const relative = path.relative(fs.realpathSync.native(root), file);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error("outside root");
      const hash = (...flags) => execFileSync("git", ["hash-object", ...flags, file], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim().slice(0, 7);
      if (hash() !== confirmed && hash("--no-filters") !== confirmed) return { reason: `${picture} changed since confirmed` };
    } catch {
      const inside = !path.isAbsolute(picture) && !path.relative(path.resolve(root), path.resolve(root, picture)).startsWith("..");
      if (!inside || fs.existsSync(path.resolve(root, picture))) return { reason: `${picture} missing` };
      missing ??= { reason: `${picture} missing`, gone: true }; // the others are still looked at: one of them may be redrawn
      continue;
    }
    pictures.push(picture);
  }
  return missing ?? { pictures };
}

module.exports = { isScreenChange, needsLook, readTargets, targetEntries, linePieces, builtReplaces, BUILT, heads, wordsRefusal, wordsStory, otherStorys, targetSpecs };
