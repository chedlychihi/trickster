// A story's texts: a title from the user's text (its first line, cut at a word), the limits (a step or details stored
// whole up to their limit, a longer one refused, never cut), and the one-line clip of what is printed.
// Tests: test/phase3-stories.test.js.
const MAX_TITLE = 120;
const MAX_STEP = 20000;
const MAX_DETAILS = 60000;
const PRINT_CLIP = 200;

const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const iso = (ms) => new Date(ms ?? Date.now()).toISOString();

/** { title } from a text's first line ("…" at a word past 120 characters), or { error } when it is empty */
function titleFromText(text) {
  const first = String(text ?? "").split(/\r?\n/).map(clean).find(Boolean);
  if (!first) return { error: "Write the story first" };
  if (first.length <= MAX_TITLE) return { title: first };
  const space = first.lastIndexOf(" ", MAX_TITLE - 1);
  return { title: `${first.slice(0, space > 40 ? space : MAX_TITLE - 1).trim()}…` };
}

/** A text for one printed line: whitespace joined, cut at 200 characters with "…" (the story keeps it whole) */
const clip = (text, max = PRINT_CLIP) => {
  const line = [...clean(text)];
  return line.length > max ? `${line.slice(0, max - 1).join("").trimEnd()}…` : line.join("");
};

/** The fields of a stored object this code does not know, kept as they were (an older or newer writer drops nothing) */
const extrasOf = (value, known) => Object.fromEntries(Object.entries(value && typeof value === "object" ? value : {}).filter(([key]) => !known.includes(key)));

const refused = (status, error) => ({ status, error });

module.exports = { MAX_TITLE, MAX_STEP, MAX_DETAILS, clean, iso, titleFromText, clip, extrasOf, refused };
