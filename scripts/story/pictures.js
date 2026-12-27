// A story's pictures (a screenshot of what is wrong, a sketch): stored in <state>/pictures/ (gitignored, never
// committed), their absolute paths listed on the story so agents read them. Only png, jpg, gif and webp, checked by
// their first bytes, 10 MB at most. How long one lives is said by the first word of its label (#1086, story-pictures.md):
// Draft: and Critic: are working pictures. Tests: test/story/phase3-stories.test.js, test/story/story-pictures*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_PICTURE = 10 * 1024 * 1024;
const FOLDER = "pictures";
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const BY_EXTENSION = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
const SIGNATURES = {
  "image/png": (data) => data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  "image/jpeg": (data) => data[0] === 0xff && data[1] === 0xd8,
  "image/gif": (data) => data.subarray(0, 3).toString("latin1") === "GIF",
  "image/webp": (data) => data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP",
};

/** null when a picture of that type and size is allowed, else { status, error } */
function checkPicture({ type, size } = {}) {
  if (!TYPES[type]) return { status: 400, error: "A picture is a png, jpg, gif or webp" };
  if (!(size > 0)) return { status: 400, error: "That picture is empty" };
  if (size > MAX_PICTURE) return { status: 413, error: "A picture is 10 MB at most" };
  return null;
}

/** A file's picture type by its extension, null when it is none */
const typeOfFile = (file) => BY_EXTENSION[path.extname(String(file)).slice(1).toLowerCase()] || null;

/** Stores a picture in <state>/pictures/ (nothing written when refused): { path } or { status, error } */
function savePicture(stateDir, { type, data }) {
  const refusal = checkPicture({ type, size: data?.length });
  if (refusal) return refusal;
  if (!SIGNATURES[type](data)) return { status: 400, error: `That file is not a ${TYPES[type]} picture` };
  const dir = path.join(stateDir, FOLDER);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${crypto.randomBytes(4).toString("hex")}.${TYPES[type]}`);
  fs.writeFileSync(file, data);
  return { path: file };
}

// A label is shown on a page and a terminal: 1-120 characters, no control, line or paragraph separator, bidi control or quote
const BAD_LABEL = /[\p{Cc}\p{Zl}\p{Zp}‪-‮⁦-⁩"]/u;
const labelProblem = (label) => (typeof label === "string" && [...label].length >= 1 && [...label].length <= 120 && !BAD_LABEL.test(label) ? null
  : "--label is 1-120 characters with no control, line-break, bidi or quote character");

const MAX_WORKING = 20;
const WORKED = 7 * 86400000;
const working = (one) => /^(?:Draft|Critic): /.test(String(one?.label ?? ""));
/** A working picture of an agent: the only kind the cap and the end remove, never the user's */
const removable = (one) => working(one) && one.by !== "you";

/** Deletes the listed files that are real files inside the real <state>/pictures/ (a sibling folder, the folder itself, a link stay) */
function removePictures(stateDir, files) {
  let root;
  try {
    const folder = path.join(stateDir, FOLDER);
    if (fs.lstatSync(folder).isSymbolicLink()) return;
    root = fs.realpathSync.native(folder);
  } catch { return; }
  for (const file of files) {
    try {
      if (fs.lstatSync(file).isSymbolicLink()) continue;
      const real = fs.realpathSync.native(file);
      const relative = path.relative(root, real);
      if (relative && !path.isAbsolute(relative) && !relative.startsWith("..") && fs.statSync(real).isFile()) fs.rmSync(real, { force: true, maxRetries: 3 });
    } catch { continue; } // gone already, or not ours
  }
}

const realOf = (file) => { try { return fs.realpathSync.native(file); } catch { return path.resolve(String(file)); } };

/** The files no story of the list names any more */
function unlisted(items, files) {
  const listed = new Set(items.flatMap((item) => (item.pictures || []).map((one) => realOf(one.path))));
  return files.filter((file) => !listed.has(realOf(file)));
}

const bytesOf = (file) => { try { return fs.readFileSync(file); } catch { return null; } };
const sameFile = (a, b) => Boolean(bytesOf(a)?.equals(bytesOf(b) ?? Buffer.alloc(0)));

/** `stored` joins a story's list → { pictures, gone, dropped (the labels the cap took) } */
function joined(held, stored, replace) {
  // --replace takes every older one of that label; the same bytes again are one entry, its time new. The user's stay
  const gives = (old) => stored.some((one) => one.label !== undefined && old.label === one.label && (old.by !== "you" || one.by === "you")
    && (replace || (old.by === one.by && sameFile(old.path, one.path))));
  let pictures = [...held.filter((one) => !gives(one)), ...stored];
  const agents = stored.some(removable) ? pictures.filter(removable) : [];
  const over = agents.slice(0, Math.max(0, agents.length - MAX_WORKING));
  pictures = pictures.filter((one) => !over.includes(one));
  return { pictures, gone: [...held.filter(gives), ...over].map((one) => one.path), dropped: over.map((one) => one.label) };
}

/** Lists the saved `stored` on the story in one change, then removes what left it; a refusal removes the new files */
function addTo(store, id, stored, { replace = false, now = store.now() } = {}) {
  const S = require("./stories");
  let gone = [], dropped = [];
  const result = store.change((list) => S.withItem(list, id, (item) => {
    const next = joined(item.pictures || [], stored, replace);
    ({ gone, dropped } = next);
    return { item: { ...item, pictures: next.pictures } };
  }, { now }));
  if (result.error) for (const one of stored) fs.rmSync(one.path, { force: true });
  else removePictures(store.dir, unlisted(store.read().items, gone));
  return { ...result, dropped };
}

/** `story picture <id> <file>… [--label "<text>" [--replace]]` */
function run(rest, { store, id, option, by, now, out, fail, told }) {
  const files = rest.slice(1).filter((one, at, others) => !one.startsWith("--") && !["--label", "--by"].includes(others[at - 1]));
  const label = rest.includes("--label") ? option("--label") : undefined;
  const replace = rest.includes("--replace");
  if (!files.length) return fail("Usage: trickster story picture <id> <file.png> [<file>…] [--label \"<text>\" [--replace]]");
  if (replace && !rest.includes("--label")) return fail("trickster story picture: --replace needs --label");
  if (rest.includes("--label")) {
    const bad = labelProblem(label);
    if (bad) return fail(`trickster story picture: ${bad}`);
    if (files.length > 1) return fail("trickster story picture: one file per --label");
  }
  const stored = [];
  const drop = () => { for (const one of stored) fs.rmSync(one.path, { force: true }); };
  for (const file of files) {
    let link; // a link as the source is refused: the copy would read whatever it points at
    try { link = fs.lstatSync(file).isSymbolicLink(); } catch { drop(); return fail(`No file ${file}`); }
    if (link) { drop(); return fail(`${file} is a link: name the file itself`); }
    const saved = savePicture(store.dir, { type: typeOfFile(file), data: fs.readFileSync(file) });
    if (saved.error) { drop(); return fail(`${file}: ${saved.error}`); }
    stored.push({ path: saved.path, by, at: new Date(now()).toISOString(), ...(label === undefined ? {} : { label }) });
  }
  const result = addTo(store, id, stored, { replace, now: now() });
  const code = told(result, "Pictures added to");
  if (!code) for (const one of result.dropped) out(`  removed the oldest working picture "${one}": at most ${MAX_WORKING} a story`);
  return code;
}

/** The spec's `Targets:` pictures onto the story as `Target: <name>` (value 1) → one line for each that failed */
function attachTargets(store, id, specText, cwd) {
  const lines = [];
  for (const { entry, picture, sha } of require("../lib/ui-targets").targetEntries(specText) || []) {
    const no = (why) => lines.push(`picture not stored: ${picture || entry}: ${why}`);
    try {
      if (!picture) { no("not a <file>.png@<sha7>"); continue; }
      const label = `Target: ${path.posix.basename(picture).replace(/\.[^.]+$/, "")}`;
      if (labelProblem(label)) { no("its name makes no label"); continue; }
      const blob = require("node:child_process").spawnSync("git", ["cat-file", "blob", sha], { cwd, windowsHide: true, timeout: 20000, maxBuffer: MAX_PICTURE + 1 });
      if (blob.status !== 0) { no(`git cannot read ${sha}`); continue; }
      const held = store.read().items.find((one) => one.id === id)?.pictures || [];
      if (held.some((one) => one.label === label && bytesOf(one.path)?.equals(blob.stdout))) continue;
      const saved = savePicture(store.dir, { type: typeOfFile(picture), data: blob.stdout });
      if (saved.error) { no(saved.error); continue; }
      const result = addTo(store, id, [{ path: saved.path, by: "claude", at: new Date(store.now()).toISOString(), label }], { replace: true });
      if (result.error) no(result.error);
    } catch (error) { no(String(error.message).split("\n")[0]); }
  }
  return lines;
}

/**
 * Seven days after a story is done or dropped its agents' working pictures go: the list first (`picturesGone` keeps the
 * names until the files went, so the next run finishes after a crash in between), then the files → how many
 */
function endWorking(store, { now = store.now() } = {}) {
  const over = (item) => item.stage === "done" && Boolean(item.resolution) && now - Date.parse(item.doneAt || item.resolution.at) >= WORKED;
  const ending = (item) => (over(item) ? (item.pictures || []).filter(removable) : []);
  const save = (apply) => {
    const done = store.change((list) => ({ status: 200, list: { ...list, items: list.items.map(apply) } }));
    if (done.error) throw new Error(done.error);
  };
  if (!store.read().items.some((item) => item.picturesGone || ending(item).length)) return 0;
  let count = 0;
  save((item) => {
    const mine = ending(item);
    if (!mine.length) return item;
    count += mine.length;
    return { ...item, pictures: item.pictures.filter((one) => !mine.includes(one)), picturesGone: [...(item.picturesGone || []), ...mine.map((one) => one.path)] };
  });
  const items = store.read().items;
  removePictures(store.dir, unlisted(items, items.flatMap((item) => item.picturesGone || [])));
  save(({ picturesGone, ...item }) => item); // tried once, as every removal
  return count;
}

module.exports = { MAX_PICTURE, SIGNATURES, FOLDER, checkPicture, typeOfFile, savePicture, labelProblem, removePictures, working, run, attachTargets, endWorking };
