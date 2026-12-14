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
  return `${text.slice(0, space > 20 ? space : MAX_SHORT - 1).trimEnd()}…`;
}

/** What a list shows for a story: its short, else the cut title */
const shortOf = (item) => (typeof item.short === "string" && item.short ? item.short.slice(0, MAX_SHORT) : cutTitle(item.title));

module.exports = { applyShort, cutTitle, shortOf, MAX_SHORT };
