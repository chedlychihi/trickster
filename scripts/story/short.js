// A story's `short` title (docs/specs/new-dashboard-data.md, Spec value 3; #947): at most 60 characters, one line, plain text; an empty one removes it.
// Every place that shows a story falls back to the title cut at a word. Tests: test/journeys/dashboard-needs.test.js.
const { refused, clean } = require("./text");

const MAX_SHORT = 60;

/** Puts `fields.short` on `item` (a copy); a refusal, else null */
function applyShort(item, fields) {
  if (!("short" in fields)) return null;
  const raw = String(fields.short ?? "");
  if (/[\r\n\u0000-\u001f]/.test(raw)) return refused(400, "A short title is one line of plain text");
  const text = clean(raw);
  if (text.length > MAX_SHORT) return refused(400, `A short title is ${MAX_SHORT} characters at most`);
  if (text) item.short = text; else delete item.short;
  return null;
}

/** The title cut at a word with "…" to 60 characters; a shorter one whole */
function cutTitle(title) {
  const text = String(title ?? "");
  if (text.length <= MAX_SHORT) return text;
  const space = text.lastIndexOf(" ", MAX_SHORT - 1);
  return `${text.slice(0, space > 0 ? space : MAX_SHORT - 1).trimEnd()}…`;
}

/** What a list shows for a story: its short, else the cut title */
const shortOf = (item) => (typeof item.short === "string" && item.short ? item.short.slice(0, MAX_SHORT) : cutTitle(item.title));

module.exports = { applyShort, cutTitle, shortOf, MAX_SHORT };

/** Validate the entire batch before returning a changed list; an unchanged batch has no list to save. */
function setBatch(list, entries) {
  const updates = new Map(), ids = new Set();
  for (const entry of entries) {
    if (!entry || !Number.isSafeInteger(entry.id) || entry.id <= 0) return refused(400, "Each short title needs a story id");
    const item = list.items.find((one) => one.id === entry.id);
    if (!item) return refused(404, `No story #${entry.id}`);
    if (ids.has(entry.id)) return refused(400, `Story #${entry.id} appears more than once`);
    ids.add(entry.id);
    if (typeof entry.short !== "string" || !entry.short.trim()) return refused(400, "Each short title needs non-empty text");
    const next = { ...item }, bad = applyShort(next, entry);
    if (bad) return bad;
    if (next.short !== item.short) updates.set(item.id, next); // no touch: a backfill is no activity (card ages, the 14-day Inbox clock)
  }
  return { status: 200, count: updates.size, ...(updates.size ? { list: { ...list, items: list.items.map((item) => updates.get(item.id) || item) } } : {}) };
}

/** The old-story fill: one read for the list, or one store lock and one summary fact for the whole file. */
function run(args, { store, out, err, by = "claude" }) {
  const fail = (text) => { err(text); return 1; };
  if (args[0] === "--list" && (args.length === 1 || (args.length === 3 && args[1] === "--limit"))) {
    const raw = args[2] ?? "50", limit = Number(raw);
    if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(limit)) return fail("The limit must be a positive whole number");
    const items = store.read().items.filter((item) => !item.short)
      .sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0) || b.id - a.id).slice(0, limit);
    for (const item of items) out(`${item.id}\t${clean(item.title)}`);
    return 0;
  }
  if (args[0] !== "--set-file" || args.length !== 2 || args[1].startsWith("--")) return fail("Use story short --list [--limit <n>] or story short --set-file <json>");
  let text, entries;
  try { text = require("node:fs").readFileSync(args[1], "utf8"); } catch { return fail("The short-title file could not be read"); }
  try { entries = JSON.parse(text); } catch { return fail("The short-title file must contain valid JSON"); }
  if (!Array.isArray(entries)) return fail("The short-title file must contain an array");
  const result = store.change((list) => {
    const now = store.now(), result = setBatch(list, entries);
    if (result.list) {
      const { appendFact, stamp } = require("./facts");
      appendFact(store.factsFile, stamp({ kind: "short-titles-set", by, data: { count: result.count } }), now);
    }
    return result;
  });
  if (result.error) return fail(result.error);
  out(`${result.count} short titles set`);
  return 0;
}

module.exports.run = run;
