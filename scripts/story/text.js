// A story's texts: a title from the user's text (its first line, cut at a word), the limits (a step or details stored
// whole up to their limit, a longer one refused, never cut), and the one-line clip of what is printed.
// Tests: test/story/phase3-stories.test.js.
const MAX_TITLE = 120;
const MAX_STEP = 20000;
const MAX_DETAILS = 60000;
const PRINT_CLIP = 200;

const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const iso = (ms) => new Date(ms ?? Date.now()).toISOString();

/** { title } from a text's first line ("…" at a word past 120 characters; wholeTitle shows it whole), or { error } when it is empty */
function titleFromText(text) {
  const first = String(text ?? "").split(/\r?\n/).map(clean).find(Boolean);
  if (!first) return { error: "Write the story first" };
  if (first.length <= MAX_TITLE) return { title: first };
  const space = first.lastIndexOf(" ", MAX_TITLE - 1);
  return { title: `${first.slice(0, space > 40 ? space : MAX_TITLE - 1).trim()}…` };
}

/** Recover a legacy cut only when the details identify the same title. */
function wholeTitle(item) {
  const title = String(item?.title ?? "");
  const first = String(item?.details ?? "").split(/\r?\n/, 1)[0].trim();
  return title.endsWith("…") && first.startsWith(title.slice(0, -1)) ? first : title;
}
const titleFields = (item) => ({ title: wholeTitle(item), ...(typeof item?.short === "string" && item.short && !item.short.endsWith("…") ? { short: item.short } : {}) });

/** Sentences as written; a decimal or version dot is not a sentence end. */
const sentences = (text) => (String(text ?? "").trim().match(/[\s\S]+?(?:[.!?]+(?=\s|$)|$)/g) || []).map((one) => one.trim()).filter(Boolean);

/** Empty text is unknown, never a repetition; legacy cuts use the recovered whole title too. */
function repeatsTitle(text, item) {
  const value = clean(text), bare = (one) => clean(one).replace(/[\s.!?]+$/, "");
  if (!value) return false;
  const titles = [item?.title, wholeTitle(item)].flatMap((one) => [clean(one), sentences(clean(one))[0]]).filter(Boolean);
  return titles.some((title) => bare(value) === bare(title) || (value.endsWith("…") && value.length > 1 && title.startsWith(value.slice(0, -1).trimEnd())));
}

/** One labelled paragraph before the spec's sections; wrapped lines belong to the same text. */
function headText(text, label) {
  const head = String(text ?? "").replace(/\r\n?/g, "\n").split(/^##(?:\s|$)/m)[0];
  const found = new RegExp(`^${label}:[ \\t]*([\\s\\S]*?)(?=\\n[ \\t]*\\n|\\n[A-Z][\\w -]*:|\\n#|(?![\\s\\S]))`, "m").exec(head);
  return clean(found?.[1]);
}

/** A text for one printed line: whitespace joined, cut at 200 characters with "…" (the story keeps it whole) */
const clip = (text, max = PRINT_CLIP) => {
  const line = [...clean(text)];
  return line.length > max ? `${line.slice(0, max - 1).join("").trimEnd()}…` : line.join("");
};

/** The fields of a stored object this code does not know, kept as they were (an older or newer writer drops nothing) */
const extrasOf = (value, known) => Object.fromEntries(Object.entries(value && typeof value === "object" ? value : {}).filter(([key]) => !known.includes(key)));

/** A story's short title (#342): the text before its first colon (when that is at most 48 characters, then clipped to 40: #698), else the first ~40
 * characters cut on a word boundary with "…"; the full title goes in a tooltip */
function shortTitle(title) {
  const text = String(title ?? "").trim(), head = text.includes(":") ? text.split(":")[0].trim() : "";
  if (head && head.length <= 48) return clip(head, 40);
  const base = head || text;
  if (base.length <= 40) return base;
  const at = base.slice(0, 41).lastIndexOf(" ");
  return `${base.slice(0, at > 12 ? at : 40).trimEnd()}…`;
}

/** Text as data on one printed line (#698): line separators, control and format (bidi) characters dropped, whitespace
 * joined, each of | ` < > [ ] turned into "/", then clipped */
const oneLine = (text, max = PRINT_CLIP) => clip(String(text ?? "").replace(/[\u2028\u2029]/g, "").replace(/\s/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/[|\x60<>[\]]/g, "/"), max);

const refused = (status, error) => ({ status, error });

module.exports = { MAX_TITLE, MAX_STEP, MAX_DETAILS, clean, iso, titleFromText, wholeTitle, titleFields, repeatsTitle, sentences, headText, clip, oneLine, shortTitle, extrasOf, refused };
