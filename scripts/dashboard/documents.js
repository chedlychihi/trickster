// The Plan's document listing (value 3; #980): the report sources plus one Pictures row per story.
// Built only when a section asks; a heading is read once per file time and size (4 KB). The text itself opens through reports.js.
const fs = require("node:fs");
const path = require("node:path");
const { reportSources, filesOf, folderOf, openChecked } = require("./reports");
const { PICTURE_NAME } = require("./actions-panel");
const { shortOf } = require("../story/short");

const PAGE = 20, HEAD = 4 * 1024;
const headings = new Map(); // file -> { sig, title }
const CHIP_WORD = /^(hand-?off|night report|spec|review|pictures)\s*[:,-]\s*/i;
const RECENT = 200; // the page counts what is new among these
/** A subject has no leading story number, commit number or file path (the story stands in its own column) */
const subjectOf = (title) => title.replace(/^#\d+\b[\s:,.-]*/, "")
  .replace(/(\b(at|in|on|of) )?\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, "")
  .replace(/(\b(at|in|on|of) )?(?<![\w./\\-])(?:[\w.-]+[\\/])+[\w-]+\.\w{1,5}(:\d+)?/g, "")
  .replace(/\(\s*\)/g, "").replace(/\s+/g, " ").replace(/[\s,:;-]+$/, "").trim();
// target and after screenshots, as built-gate.js and the drawings label them
const SHOT = /^(after|target)\b|:\s*(final|target)$/i;

function headingOf(file, sig) {
  const kept = headings.get(file);
  if (kept?.sig === sig) return kept.title;
  let fd, title = "";
  try {
    fd = openChecked(path.dirname(file), file)?.fd;
    if (fd === undefined) return ""; // swapped since the list
    const bytes = Buffer.alloc(HEAD);
    const head = bytes.toString("utf8", 0, fs.readSync(fd, bytes, 0, HEAD, 0));
    title = (/^#{1,6}[ \t]+(.+)$/m.exec(head)?.[1] ?? "").trim().replace(CHIP_WORD, "").slice(0, 200);
  } catch { return ""; } // removed during the listing
  finally { if (fd !== undefined) fs.closeSync(fd); }
  headings.set(file, { sig, title });
  return title;
}

/** Every document, newest first; `story` is its id or null, `file` the path of a text document */
function allDocuments(state) {
  const { store, config } = state, items = state.list.items;
  const known = new Set(items.map((item) => item.id));
  // a spec belongs to the first story that names it (owner 16-12), else to the whole goal
  let said;
  const namer = (name) => (said ??= [...items].sort((a, b) => a.id - b.id).map((item) => [item.id, JSON.stringify(item)]))
    .find(([, text]) => text.includes(`specs/${name}`))?.[0];
  const docs = reportSources(store.root, config).filter((source) => source.kind).flatMap((source) => {
    const files = filesOf(store.root, source);
    if (!files.length) return [];
    const folder = folderOf(store.root, source);
    const shown = path.relative(store.root, source.folder).replace(/\\/g, "/");
    return files.map(({ name, at, size }) => {
      const role = source.id === "handoff" ? /^(\d+)-(.+)\.md$/.exec(name) : null;
      const id = source.id === "spec" ? namer(name) : Number(role?.[1]);
      return { dir: source.id, name, at, kind: role && /(^|-)reviewer$/.test(role[2]) ? "review" : source.kind, story: known.has(id) ? id : null, path: `${shown}/${name}`, file: path.join(folder, name), sig: `${at}:${size}` };
    });
  });
  for (const item of items) {
    const pictures = [].concat(item.pictures || []).flatMap((one) => {
      const name = path.basename(String(one?.path || "")), label = String(one?.label ?? "").trim();
      return SHOT.test(label) && PICTURE_NAME.test(name) && fs.existsSync(path.join(store.dir, "pictures", name)) ? [{ name, label, at: String(one.at || "") }] : [];
    });
    if (!pictures.length) continue;
    docs.push({ dir: "pictures", name: String(item.id), at: pictures.map((one) => one.at).sort().at(-1), kind: "pictures", story: item.id,
      title: `${pictures.length} screenshot${pictures.length === 1 ? "" : "s"}`, pictures: pictures.map(({ name, label }) => ({ name, label })) });
  }
  return docs.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || a.name.localeCompare(b.name));
}

/** GET /api/reports[?from&kind&track]: 20 rows, or null (a bad `from`, no such track). Without a track: no specs, no pictures */
function listDocuments(state, query) {
  const from = query.get("from") ?? "0", kind = query.get("kind"), track = query.get("track");
  if (!/^(0|[1-9]\d{0,8})$/.test(from)) return null;
  const ids = track === null ? null : require("./status-band").trackIds(state, track);
  if (track !== null && !ids) return null;
  const all = allDocuments(state).filter((one) => ids || !["spec", "pictures"].includes(one.kind)); // a spec and pictures are read in their story's window
  const found = all.filter((one) => (!kind || one.kind === kind) && (!ids || ids.has(one.story)));
  const items = new Map(state.list.items.map((item) => [item.id, item]));
  const row = ({ dir, name, kind: type, at, story, path: shown, file, sig, title, pictures }) => ({ dir, name, kind: type, at, path: shown,
    title: title ?? (subjectOf(headingOf(file, sig)) || name.replace(/\.md$/, "")),
    story: story === null ? null : { id: story, short: shortOf(items.get(story)) }, ...(pictures ? { pictures } : {}) });
  // the goal's latest hand-off and night report ride along, so the open Plan asks once
  const latest = kind || ids ? {} : { latest: ["handoff", "night"].map((one) => all.find((doc) => doc.kind === one)).filter(Boolean).map(row) };
  if (ids || kind) return { total: found.length, rows: found.slice(Number(from), Number(from) + PAGE).map(row) };
  const counts = {};
  for (const one of all) counts[one.kind] = (counts[one.kind] || 0) + 1;
  return { total: found.length, rows: found.slice(Number(from), Number(from) + PAGE).map(row), ...latest, counts,
    newest: all.length ? row(all[0]) : null, recent: all.slice(0, RECENT).map((one) => [`${one.dir}/${one.name}@${one.at}`, one.kind]) };
}

module.exports = { listDocuments, headingOf };
