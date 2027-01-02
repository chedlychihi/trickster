// A story's `short` title (Spec value 3; #947): at most 60 characters, one line, plain text; an empty one removes it.
// Every place that shows a story falls back to the title cut at a word. Tests: test/dashboard/dashboard-needs.test.js.
const { refused, clean, shortTitle, oneLine } = require("./text");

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

// Text consumed by tools keeps its spelling. Only mentions outside these spans are presentation.
// A command name followed by words and ": " is a message's own prefix, not a command.
const SKIPPED = /(```|~~~)[\s\S]*?(\1|(?![\s\S]))|(`+)[^\n]*?\3|\[[^\]\n]*\]\([^)\n]*\)|(?:https?:\/\/|www\.)\S+|\b(?:trickster(?:\.js)?\b|(?:git|gh|node|npm|npx)(?=[ \t])|story[ \t]+(?:show|log|set|add|hold|resume|done|card|fact|track|status|pr-name)\b)(?!(?:[ \t]+[\w-]+){0,3}:(?:\s|$))[^\r\n]*|^[ \t]*(?:fact:|Round cap:|Verdict:|APPROVED\b|CHANGES\b|NOT_APPROVED\b|Job card on story\b|next: #|would remove )[^\r\n]*/gim;
// "PRs" is a mention only before `#`: "open PRs 3" is a count
const MENTION = /(?:\bstory[ \t]+)?(?:\b([Pp][Rr])(?:[sS](?=[ \t]*#))?[ \t]*#?|(?<![\w&])#)(\d+)(?![\w-])/g;
const OWN_NUMBER = /\((?:#|PR )\d+\)/;
/** Every spelling a story's name is printed in */
const formsOf = (item) => [...new Set([item.title, cutTitle(item.title), shortOf(item), oneLine(shortOf(item), MAX_SHORT), shortTitle(item.title), oneLine(shortTitle(item.title), 40)])].filter(Boolean);
/** A spelling that holds a mention among other words (one that is nothing but a mention protects nothing) */
const holdsMention = (form) => { const hit = form.match(MENTION); return Boolean(hit) && hit[0] !== form.trim(); };
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rename only a printed copy; unknown stories or an unreadable list leave the text alone. */
function renamed(text, items) {
  if (typeof text !== "string" || !Array.isArray(items) || !items.length) return text;
  const stories = new Map(), prs = new Map();
  for (const item of items) {
    if (!item || typeof item.title !== "string") continue;
    stories.set(Number(item.id), item);
    if (item.link?.pr) prs.set(Number(item.link.pr), item);
  }
  const protectedSpans = [...text.matchAll(SKIPPED), ...text.matchAll(/\blist it in the heading, "[^"\r\n]+"|\.md does not name #\d+/g)].filter((hit) => !/^[ \t]*Next: /.test(hit[0])).map( // "Next: #1" is a person's hand-off, "next: #1" the machine's line
    (hit) => [hit.index, hit.index + hit[0].length]);
  const mentions = [...text.matchAll(MENTION)], labels = new Map();
  const labelOf = (item) => {
    if (!labels.has(item)) {
      const title = oneLine(shortOf(item), MAX_SHORT);
      const titles = formsOf(item).sort((a, b) => b.length - a.length);
      const names = titles.map(escaped).join("|");
      labels.set(item, { title, named: new RegExp(`(?:^|[^\\p{L}\\p{N}_])((?:${names})[*_]*[ \\t]+\\()$`, "u"),
        old: new RegExp(`^(?:[ \\t]*\\((?:${names})\\)|(?::[ \\t]*|[ \\t]+)(\\[[^\\]\\r\\n]+\\][ \\t]+)?(${names})(?![\\p{L}\\p{N}_]))`, "u") });
    }
    return labels.get(item);
  };
  // A title or short title that holds a mention of its own is never rewritten inside, in any spelling.
  for (const item of stories.values()) {
    if (!`${item.title} ${item.short || ""}`.match(MENTION)) continue;
    for (const form of formsOf(item).filter(holdsMention))
      for (let at = text.indexOf(form); at >= 0; at = text.indexOf(form, at + 1)) protectedSpans.push([at, at + form.length]);
  }
  // Protect a named title as a whole, including any number that is literally part of that title.
  for (const hit of mentions) {
    const item = (hit[1] ? prs : stories).get(Number(hit[2]));
    if (!item) continue;
    const named = labelOf(item).named.exec(text.slice(0, hit.index));
    if (named && /^[*_]*\)/.test(text.slice(hit.index + hit[0].length))) protectedSpans.push([hit.index - named[1].length, hit.index + hit[0].length]);
  }
  let result = "", end = 0;
  for (const hit of mentions) {
    const [mention, pr, number] = hit, at = hit.index;
    if (at < end || protectedSpans.some(([from, to]) => at >= from && at < to)) continue;
    const item = (pr ? prs : stories).get(Number(number));
    if (!item) continue;
    const { title: safe, old: oldTitle } = labelOf(item);
    const old = oldTitle.exec(text.slice(at + mention.length));
    // a title the line already printed keeps its characters; one added here is made safe
    const title = old?.[2] === shortOf(item) ? old[2] : safe;
    if (!title) continue;
    const id = `${pr ? "PR " : "#"}${number}`; // a title with a number of its own comes second, so it never reads as the id
    result += text.slice(end, at) + (old?.[1] || "") + (OWN_NUMBER.test(title) ? `${id} ${title}` : `${title} (${id})`);
    end = at + mention.length + (old?.[0].length || 0);
  }
  return result + text.slice(end);
}

/** The story command's presentation boundary, including warnings that write directly to a stream. */
function printed(run, { store, before, command, args, out, err }) {
  const json = args.includes("--json");
  const rawOutput = json || command === "pr-name" || (command === "learn" && !args.includes("--apply")) || (command === "card" && ["show", "brief", "rules"].includes(args[0])) ||
    (command === "handoff" && args[0] === "show") || (command === "short" && args[0] === "--list") ||
    (command === "orchestrate" && args.includes("--ready")); // #1318: its rows title their story and keep "after #n"
  let items;
  const name = (text, raw) => {
    if (raw) return text;
    if (!items) {
      items = []; // a diagnostic while reading the list must not recurse
      try { items = [...(before?.items || []), ...store.read().items]; } catch { items = []; /* unreadable: unchanged */ }
    }
    return renamed(text, items);
  };
  const change = store.change;
  store.change = function (...args) {
    const result = change.apply(this, args);
    if (items) items = [...new Map([...items, ...(result?.list?.items || []), ...[result?.item, result?.removed].filter(Boolean)].map((item) => [item.id, item])).values()];
    return result;
  };
  const writes = [process.stdout.write, process.stderr.write];
  let presenting = false;
  for (const [at, stream] of [process.stdout, process.stderr].entries()) {
    stream.write = function (chunk, encoding, callback) {
      const raw = presenting || (at === 0 ? rawOutput : json);
      const text = raw ? chunk : name(Buffer.isBuffer(chunk) ? chunk.toString(typeof encoding === "string" ? encoding : "utf8") : chunk, false);
      return writes[at].call(this, text, encoding, callback);
    };
  }
  const restore = () => { [process.stdout.write, process.stderr.write] = writes; store.change = change; };
  const tell = (write, raw) => (text) => {
    const shown = name(text, raw);
    presenting = true;
    try { return write(shown); } finally { presenting = false; }
  };
  try {
    const result = run({ out: tell(out, rawOutput), err: tell(err, json) });
    if (result?.then) return result.finally(restore);
    restore();
    return result;
  } catch (error) { restore(); throw error; }
}

module.exports = { applyShort, cutTitle, shortOf, renamed, printed, MAX_SHORT };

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
