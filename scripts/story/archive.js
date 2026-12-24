// The archive (docs/specs/keep-light.md, values 6 and 7): a long-done story keeps its row in stories.json; its log, steps
// and details move to <state>/archive.jsonl, one line per story, append-only, each line first to a copy in
// <state>/backups/. The row's mark `archived: { at, from, bytes, names }` names the line. whole() puts the texts back;
// what was added to the row meanwhile is joined after them. Tests: test/story/light-archive.test.js.
const fs = require("node:fs");
const path = require("node:path");

const DAY = 86400000;
const NAME = "archive.jsonl";
const filesOf = (dir) => [path.join(dir, "backups", NAME), path.join(dir, NAME)]; // the copy first: the order of a write

// ---------- reading

const parse = (text) => { try { const value = JSON.parse(text); return value && Number.isInteger(value.id) ? value : null; } catch { return null; } };

/** The one line at the mark's place, when it is this story's; only its bytes are read */
function readAt(file, mark, id) {
  if (!Number.isInteger(mark.from) || !Number.isInteger(mark.bytes) || mark.bytes <= 0) return null;
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const buffer = Buffer.alloc(mark.bytes);
    const line = fs.readSync(fd, buffer, 0, mark.bytes, mark.from) === mark.bytes ? parse(buffer.toString("utf8")) : null;
    return line?.id === id ? line : null;
  } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

/** Every story's last line of one file: id → { from, bytes, value }; a torn line is skipped */
function linesIn(file) {
  const found = new Map();
  let data;
  try { data = fs.readFileSync(file); } catch (error) { if (error.code === "ENOENT") return found; throw error; }
  for (let from = 0, end; from < data.length; from = end + 1) {
    end = data.indexOf(10, from);
    if (end < 0) end = data.length;
    const value = parse(data.toString("utf8", from, end));
    if (value) found.set(value.id, { from, bytes: end - from, value });
  }
  return found;
}

/** The archive's lines, the copy's for the ids it alone has */
const lines = (dir) => new Map(filesOf(dir).flatMap((file) => [...linesIn(file)]));

/** The story's line: by its place, else by search in the archive, then in the copy; null: in neither */
function lineOf(dir, item) {
  const [copy, file] = filesOf(dir);
  return readAt(file, item.archived, item.id) || linesIn(file).get(item.id)?.value || linesIn(copy).get(item.id)?.value || null;
}

// ---------- joining

const keyOf = ({ at, ...entry }) => (entry.text ? `${entry.type}\0${entry.kind}\0${entry.text}\0${Boolean(entry.closed)}` : JSON.stringify(entry));

/** What the row holds that the line does not: an older version's or a late fact's additions */
function additions(line, row) {
  const seen = new Set((line.log || []).map(keyOf));
  return { details: row.details && !String(line.details || "").includes(row.details) ? row.details : "", log: (row.log || []).filter((entry) => !seen.has(keyOf(entry))), steps: row.steps || [] };
}

/** The line's texts, then the row's additions; a step id once, the row's wins */
function join(line, row) {
  const add = additions(line, row);
  const own = new Map(add.steps.map((step) => [step.id, step]));
  const known = new Set((line.steps || []).map((step) => step.id));
  return { details: [line.details, add.details].filter(Boolean).join("\n\n"), log: [...(line.log || []), ...add.log],
    steps: [...(line.steps || []).map((step) => own.get(step.id) || step), ...add.steps.filter((step) => !known.has(step.id))] };
}

/** The story with its texts and no mark; not archived, or its line in neither file: the item itself (the mark stays) */
function whole(item, dir = item?.archived?.dir) {
  if (!item?.archived || !dir) return item;
  const line = lineOf(dir, item);
  if (!line) return item;
  const { archived, gist, progress, ...rest } = item;
  return { ...rest, ...join(line, item) };
}

/** Marks of a list just read know their state folder, never saved (find in stories.js has no store) */
function bind(list, dir) {
  for (const item of list.items) if (item.archived) Object.defineProperty(item.archived, "dir", { value: dir, configurable: true });
}

// ---------- which stories

const finishedAt = (item) => Date.parse(item.doneAt || item.resolution?.at || "");

/** The stories of the list the daily run moves now */
function eligible(list, { days, now }) {
  const { isAbove } = require("./one-list");
  const counted = (item) => Boolean(list.line) && isAbove(list, item) && finishedAt(item) > Date.parse(list.line.at); // the line's count still needs it
  const { isPunch } = require("./list-notes");
  const { LEARN_TITLE } = require("./learn-apply");
  const open = list.items.filter((item) => item.stage !== "done");
  const awaited = new Set(open.flatMap((item) => [...(item.after || []).map((entry) => entry.id), item.snoozeOn]));
  return list.items.filter((item) => {
    if (item.stage !== "done" || !item.resolution || !(now - finishedAt(item) >= days * DAY)) return false;
    if (!(item.details || item.log?.length || item.steps?.length)) return false;
    if (awaited.has(item.id) || isPunch(item) || counted(item)) return false;
    if ((item.steps || []).some((step) => !step.done) || (item.log || []).some((entry) => entry.type === "retro" && entry.signal === "correction" && !entry.closed)) return false; // #689: only a lesson holds it
    return !(["wont-do", "dropped"].includes(item.resolution.kind) && LEARN_TITLE.test(item.title) && now - Date.parse(item.resolution.at) < 30 * DAY);
  });
}

// ---------- writing

const SPECS = /docs\/specs\/[\w./-]*\w\.md/g;
const ISSUES = /\(#\d+\)|\bissue #\d+\b|#\d+\b/gi;

/** The spec files and issue numbers the moved texts name, by where they stood (specs-done reads the details', intake not the log's) */
function namesOf({ details, steps, log }) {
  const found = (texts, ...patterns) => [...new Set(texts.flatMap((text) => patterns.flatMap((pattern) => String(text || "").replace(/\\+/g, "/").match(pattern) || [])))];
  const names = { details: found([details], SPECS, ISSUES), steps: found(steps.flatMap((step) => [step.text, step.details]), SPECS, ISSUES), log: found(log.map((entry) => entry.text), SPECS) };
  return Object.fromEntries(Object.entries(names).filter(([, list]) => list.length));
}

const gistOf = (details) => {
  const text = String(details || "").trim();
  return (/^(.*?[.!?])(?:\s|$)/s.exec(text)?.[1] ?? text.split("\n")[0]).replace(/\s+/g, " ").slice(0, 200);
};

/** The row left in stories.json for a story whose whole texts stand in the line at `place` */
function rowFor(item, texts, place) {
  const { archived, gist: kept, progress, ...rest } = item;
  const gist = gistOf(texts.details);
  return { ...rest, details: "", log: [], steps: [], archived: { ...place, names: namesOf(texts) }, ...(gist ? { gist } : {}),
    ...(texts.steps.length ? { progress: { done: texts.steps.filter((step) => step.done).length, all: texts.steps.length } } : {}) };
}

/** Lines appended in one write, after a torn last line closed; → each line's place */
function append(file, rows) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let size = 0, torn = false;
  try {
    size = fs.statSync(file).size;
    if (size) {
      const fd = fs.openSync(file, "r"), last = Buffer.alloc(1);
      try { fs.readSync(fd, last, 0, 1, size - 1); } finally { fs.closeSync(fd); }
      torn = last[0] !== 10;
    }
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  let from = size + (torn ? 1 : 0);
  const places = rows.map((row) => {
    const bytes = Buffer.byteLength(row);
    const place = { from, bytes };
    from += bytes + 1;
    return place;
  });
  fs.appendFileSync(file, `${torn ? "\n" : ""}${rows.join("\n")}\n`);
  return places;
}

const isLink = (file) => { try { return fs.lstatSync(file).isSymbolicLink(); } catch { return false; } };

/** Moves what is eligible, under the list's lock (the caller holds the update's) → how many; `dry`: how many would go */
function run(store, { days, dry = false }) {
  if (!days) return 0;
  const due = (list) => eligible(list, { days, now: store.now() });
  if (dry) return due(store.read()).length;
  if (!due(store.read()).length) return 0;
  if ([path.join(store.dir, "backups"), ...filesOf(store.dir)].some(isLink)) throw new Error("the archive or its copy is a link: nothing archived");
  let moved = 0;
  const done = store.change((list) => {
    // a story whose earlier line is gone keeps its mark and gets no new one
    const found = due(list).map((item) => ({ item, full: whole(item, store.dir) })).filter(({ full }) => !full.archived);
    if (!found.length) return { status: 200, unchanged: true };
    const texts = found.map(({ full }) => ({ details: full.details || "", log: full.log || [], steps: full.steps || [] }));
    const at = new Date(store.now()).toISOString();
    const rows = found.map(({ item }, n) => JSON.stringify({ id: item.id, at, ...texts[n] }));
    const [copy, file] = filesOf(store.dir);
    // texts unchanged since their line (a story made whole by a write of another field): the mark goes back to it
    const held = linesIn(file), sameAs = ({ value }, n) => JSON.stringify([value.details, value.log, value.steps]) === JSON.stringify([texts[n].details, texts[n].log, texts[n].steps]);
    const places = found.map(({ item }, n) => { const old = held.get(item.id); return old && sameAs(old, n) ? { from: old.from, bytes: old.bytes } : null; });
    const fresh = rows.filter((_, n) => !places[n]);
    if (fresh.length) {
      append(copy, fresh);
      const added = append(file, fresh);
      places.forEach((place, n) => { places[n] = place || added.shift(); });
    }
    const made = new Map(found.map(({ item }, n) => [item.id, rowFor(item, texts[n], { at, ...places[n] })]));
    moved = made.size;
    return { status: 200, list: { ...list, items: list.items.map((item) => made.get(item.id) || item) } };
  });
  if (done.error) throw new Error(done.error);
  return moved;
}

module.exports = { run, eligible, whole, bind, lines, lineOf, additions, rowFor, namesOf };
