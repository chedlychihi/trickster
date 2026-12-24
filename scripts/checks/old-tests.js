// #1208 parts C and D (docs/specs/refuse-early.md values 3 and 4, refuse-early-data.md): a spec names what it removes or
// changes (`**Gone or changed**:`) and what happens to the old tests (`**Old tests**:`); `trickster tests old <story>` and the
// ready check name the hits without a row, the end check and the ship refuse what still calls a gone thing.
// A word search: what the spec does not name, a call built from pieces and a changed count are not found.
// Tests: test/story/old-tests.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const WIDE = 40, BIG = 3, BUDGET = 5000; // files past which one entry is too wide; build items past which a spec needs the entry; ms
const { list, partsOf, shipParts, tableParts } = require("./old-parts");
const SIDE = /^(?:Belongs to|Replaced by) \S/m;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** git in `root`, each call inside `deadline` (ETIMEDOUT past it) */
function gitAt(root, deadline = Infinity) {
  return (args, input) => {
    const left = deadline - Date.now();
    if (left <= 0) throw Object.assign(new Error("search time"), { code: "ETIMEDOUT" });
    return execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, input, windowsHide: true, maxBuffer: 256 * 1024 * 1024,
      timeout: Number.isFinite(left) ? left : 60000, stdio: ["pipe", "pipe", "pipe"] });
  };
}

/** The entry's segments, split at `;` and at a list line's `- `; null without the entry, [] for `none: <reason>` */
function segmentsOf(text) {
  const found = /^\*\*Gone or changed\*\*:(.*(?:\n(?![ \t]*$|\*\*|\||#).*)*)/m.exec(lf(text));
  if (!found) return null;
  const body = found[1].split("\n").map((line) => line.replace(/^\s*-\s+/, ";")).join(" ").replace(/\s+/g, " ").trim();
  if (/^none:\s*\S/i.test(body)) return [];
  return (body.match(/(?:`[^`]*`|[^;`])+/g) || []).map((one) => one.trim()).filter(Boolean);
}
const kindOf = (segment) => (segment.includes("`") ? /^(gone|changed)\b/i.exec(segment)?.[1].toLowerCase() : undefined);

/** The `**Gone or changed**:` entries of a spec: [{ kind, thing, parts }]; [] for `none: <reason>`; null without the entry */
function entriesOf(text) {
  const segments = segmentsOf(text);
  if (!segments?.length) return segments;
  const entries = segments.flatMap((one) => {
    const kind = kindOf(one);
    const parts = list(/\(([A-Z](?:[ ,]+[A-Z])*)\)$/.exec(one)?.[1]);
    return kind ? [...one.matchAll(/`([^`]+)`/g)].map((span) => ({ kind, thing: span[1].trim(), parts })) : [];
  });
  return entries.length ? entries : null;
}

/** The rows of every `| Test file | Do | What … | Part |` table: [{ file, do, what, parts }] */
function rowsOf(...texts) {
  const rows = [];
  for (const text of texts) {
    let on = false;
    for (const line of lf(text).split("\n")) {
      if (!line.trim().startsWith("|")) { on = false; continue; }
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
      if (/^test file$/i.test(cells[0]) && /^do$/i.test(cells[1] || "")) on = true;
      else if (on) {
        const file = /`([^`]+)`/.exec(cells[0])?.[1] || (/^[^\s<>]+\.\w+$/.test(cells[0]) ? cells[0] : undefined);
        if (file) rows.push({ file, do: (cells[1] || "").toLowerCase(), what: (cells[2] || "").replace(/^-+$/, ""), parts: list(cells[3]) });
      }
    }
  }
  return rows;
}

const ofPart = (parts) => (one) => !parts.length || !one.parts.length || one.parts.some((part) => parts.includes(part));

/** How one thing is found: { needle, test(line) } (refuse-early-data.md, "What counts as a hit") */
function matcher(thing) {
  const command = /^(?:trickster |story )/.test(thing);
  const words = thing.replace(/^trickster /, "").replace(/^story /, "").split(/\s+/).filter((word) => !/^<.*>$/.test(word)); // `story end <id>`
  const at = words.findIndex((word) => word.startsWith("--"));
  const exact = (text) => new RegExp(`(?<![\\w-])${esc(text)}(?![\\w-])`);
  if (!command || !words[0]) { const found = exact(thing); return { needle: thing, test: (line) => found.test(line) }; }
  const sub = (at < 0 ? words : words.slice(0, at)).map(esc);
  const joined = sub.join(`(?:["'\`]\\s*,\\s*["'\`]|\\s+)`);
  const first = new RegExp(`(?<!\\.on|\\.once)[(\\[]\\s*["'\`]${joined}["'\`]`);
  const after = new RegExp(`\\bstory["'\`]?\\s*,?\\s*["'\`]?${joined}(?![\\w-])`);
  const called = (line) => !sub.length || first.test(line) || after.test(line);
  if (at < 0) return { needle: words.at(-1), test: called };
  const flag = exact(words[at]);
  return { needle: words[at], test: (line) => flag.test(line) && called(line) };
}

/** The text without comments and test titles, line numbers kept */
const codeOf = (text) => lf(text)
  .replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\\n])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (all, string) => string ?? all.replace(/[^\n]/g, " "))
  .replace(/(\b(?:test|describe|it)\s*\(\s*)("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\\n])*`)/g, '$1""');

/** The files under test/ at `ref` that hold one of the needles */
function holding(git, ref, needles) {
  try {
    return git(["grep", "-l", "-z", "-F", ...needles.flatMap((one) => ["-e", one]), ref, "--", "test"]).toString("utf8")
      .split("\0").filter(Boolean).map((one) => one.slice(ref.length + 1));
  } catch (error) { if (error.status === 1) return []; throw error; }
}

/** [{ file, text }] of those files at `ref`, read by one git */
function read(git, ref, files) {
  if (!files.length) return [];
  const out = git(["cat-file", "--batch"], files.map((file) => `${ref}:${file}\n`).join(""));
  let at = 0;
  return files.map((file) => {
    const end = out.indexOf(10, at), size = Number(out.toString("utf8", at, end).split(" ")[2]);
    const text = out.toString("utf8", end + 1, end + 1 + size);
    at = end + size + 2;
    return { file, text };
  });
}

/** Every hit of the entries at `ref`: [{ entry, file, line, saved }], and for a hit helper each test that loads it: { entry, file, via } */
function search(git, ref, entries) {
  if (!entries.length) return [];
  const all = entries.map((entry) => ({ entry, ...matcher(entry.thing) }));
  const hits = [];
  for (const { file, text } of read(git, ref, holding(git, ref, [...new Set(all.map((one) => one.needle))]))) {
    const saved = /\b(?:fixtures|snapshots)\b/.test(text);
    codeOf(text).split("\n").forEach((line, at) => {
      for (const { entry, test } of all) if (test(line)) hits.push({ entry, file, line: at + 1, saved: saved && entry.kind === "changed" });
    });
  }
  // helpers, and helpers of helpers: the tests that load them
  const queue = hits.filter((hit) => hit.file.startsWith("test/helpers/")).map((hit) => ({ helper: hit.file, entry: hit.entry }));
  const seen = new Set(queue.map((one) => `${one.helper}\0${one.entry.thing}`));
  while (queue.length) {
    const { helper, entry } = queue.shift();
    const bare = helper.replace(/\.js$/, "");
    for (const { file, text } of read(git, ref, holding(git, ref, [`/${path.posix.basename(bare)}`]))) {
      const loads = [...text.matchAll(/require\(\s*["'](\.[^"']+)["']/g)].some((one) => path.posix.join(path.posix.dirname(file), one[1]).replace(/\.js$/, "") === bare);
      if (!loads || file === helper || seen.has(`${file}\0${entry.thing}`)) continue;
      seen.add(`${file}\0${entry.thing}`);
      if (file.startsWith("test/helpers/")) queue.push({ helper: file, entry });
      else hits.push({ entry, file, via: helper });
    }
  }
  return hits;
}

const showOr = (git, ref, file) => { try { return git(["show", `${ref}:${file}`]).toString("utf8"); } catch (error) { if (error.code === "ETIMEDOUT") throw error; return ""; } };
const dataOf = (git, ref, file) => (file ? showOr(git, ref, file.replace(/\.md$/, "-data.md")) : "");

/** One line per hit that no row lists, and one per entry over WIDE files instead */
function unlisted(hits, rows) {
  const listed = new Set(rows.map((row) => row.file));
  const lines = [];
  for (const entry of new Set(hits.map((hit) => hit.entry))) {
    const own = hits.filter((hit) => hit.entry === entry), files = new Set(own.map((hit) => hit.file));
    if (files.size > WIDE) { lines.push(`\`${entry.thing}\` is in ${files.size} test files: too wide, name it more exactly`); continue; }
    for (const hit of own.filter((one) => !listed.has(one.file))) {
      lines.push(`${hit.file}${hit.via ? ` loads ${hit.via}` : `:${hit.line}`} "${entry.thing}" (${entry.kind})${hit.saved ? ", saved answers" : ""}: no row in the "**Old tests**:" table`);
    }
  }
  return [...new Set(lines)];
}

/** The ready check's stops for a spec not agreed yet; `items`: its build items in all */
function specStops(root, { text, ref, file, items }) {
  const git = gitAt(root);
  const entries = entriesOf(text);
  const rows = rowsOf(text, entries?.length ? dataOf(git, ref, file) : ""); // no entries: the start gate reads nothing
  const stops = rows.filter((row) => ["drop", "merge"].includes(row.do) && !row.what)
    .map((row) => `"**Old tests**:" ${row.file}: ${row.do} needs its ${row.do === "drop" ? "reason" : "target"}`);
  stops.push(...(segmentsOf(text) || []).filter((one) => !kindOf(one)).map((one) => `"**Gone or changed**:" entry "${one}": starts with gone or changed and names the thing in backticks`));
  if (!entries) {
    if (items > BIG) stops.push(`over ${BIG} build items: "## Touches" needs "**Gone or changed**: gone|changed \`<command, flag, field, route or text>\` (<part>); …" or "none: <reason>"`);
    return stops;
  }
  return [...stops, ...unlisted(search(git, ref, entries), rows)];
}

/** The story's specs as the branch in `root` holds them: [{ key, ref, text }] */
function specsOf(store, item, git, ref) {
  const { findSpecs } = require("../story/spec-ready");
  return [...findSpecs(store, item).specs].map(([key, source]) => ({ key, text: showOr(git, ref || source.ref, key) || showOr(git, source.ref, key), ref: ref || source.ref }))
    .filter((one) => one.text && !SIDE.test(one.text));
}

/** The lines of test/ the branch added: Set of "file:line" */
function added(git, root, base) {
  const fork = require("../lanes/plan").mergeBase(root, base);
  const found = new Set();
  let file;
  for (const line of git(["diff", "-U0", "--no-renames", "--no-ext-diff", fork, "HEAD", "--", "test"]).toString("utf8").split("\n")) {
    if (line.startsWith("+++ ")) file = line.slice(6).replace(/\t?\r?$/, "");
    const range = /^@@ \S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (range) for (let n = 0; n < Number(range[2] ?? 1); n += 1) found.add(`${file}:${Number(range[1]) + n}`);
  }
  return found;
}

/**
 * The end check's and ship's search on the branch in `root` → { refusals, rows: the row files of the parts judged, note }.
 * `changed` only asks for a row; lines the branch added and `keep` files pass. Out of time or unreadable: told, nothing refused.
 */
function settle({ root, store, item, base, parts = "", budget = BUDGET }) {
  const wanted = ofPart(list(parts));
  const { all, open } = partsOf(item);
  const refused = (specs) => {
    const letters = [...all, ...specs.flatMap((one) => tableParts(one.text))];
    const unknown = list(parts).filter((part) => !letters.includes(part));
    return unknown.length ? { refusals: unknown.map((part) => `--part ${part}: no part of #${item.id} has that letter`), rows: [] } : null;
  };
  try {
    const git = gitAt(root, Date.now() + budget);
    const specs = specsOf(store, item, git, "HEAD");
    const no = refused(specs);
    if (no) return no;
    const rows = specs.flatMap((one) => rowsOf(one.text, dataOf(git, "HEAD", one.key)));
    const entries = specs.flatMap((one) => entriesOf(one.text) || []).filter(wanted);
    const kept = new Set(rows.filter((row) => row.do === "keep").map((row) => row.file));
    const listed = new Set(rows.map((row) => row.file));
    let hits = search(git, "HEAD", entries).filter((hit) => !hit.via && !(hit.entry.kind === "gone" ? kept : listed).has(hit.file));
    if (hits.length) { const own = added(git, root, base); hits = hits.filter((hit) => !own.has(`${hit.file}:${hit.line}`)); }
    const refusals = hits.map((hit) => (hit.entry.kind === "gone"
      ? `${hit.file}:${hit.line} still calls "${hit.entry.thing}": update, drop or merge it, or give it a keep row`
      : `${hit.file}:${hit.line} names the changed "${hit.entry.thing}": give it a row in the spec's "**Old tests**:" table`));
    return { refusals: [...new Set(refusals)], hint: !parts && refusals.length > 0 && open.length > 1, rows: [...new Set(rows.filter(wanted).map((row) => row.file))] };
  } catch (error) {
    const why = error.code === "ETIMEDOUT" ? "out of time" : String(error.message).split("\n")[0].slice(0, 160);
    return { refusals: [], rows: [], note: `old-test search skipped (${why}): nothing refused` };
  }
}

const RUN_MOST = 20;

/** Runs the row files the branch did not change (those run anyway) through an approved lane runner → a red line, or null */
async function runRows(ctx, rows, changed) {
  const files = rows.filter((file) => file.endsWith(".test.js") && !changed.includes(file) && fs.existsSync(path.join(ctx.root, file)));
  if (!files.length) return null;
  if (files.length > RUN_MOST) { console.log(`old tests with a row: ${files.length}, over ${RUN_MOST}: GitHub runs them: ${files.join(" ")}`); return null; }
  const trusted = { trust: ctx.trust, pass: ctx.config.env.pass };
  let lane;
  try { lane = require("../lanes/test-files").testLane(ctx.root, require("../lanes/plan").allLanes(ctx.config), files, trusted); } catch (error) {
    console.log(`old tests with a row not run here (${error.message}): GitHub runs them: ${files.join(" ")}`);
    return null;
  }
  console.log(`old tests with a row: ${files.join(" ")}`);
  const result = await require("../lanes/runner").runLane(ctx.root, lane, trusted);
  if (result.output) console.log(result.output);
  return result.status === "green" ? null : `old tests with a row are red: ${result.reason || result.error || files.join(" ")}`;
}

/** `trickster tests old <story>` */
function main([, ref] = [], { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const store = require("../story/store").openStore(cwd);
  const parsed = require("../story/clone").parseRef(String(ref ?? "").replace(/^#/, ""));
  const found = parsed && (!parsed.clone || parsed.clone === store.clone()) ? require("../story/stories").find(store.read(), String(parsed.id)) : { error: "Usage: trickster tests old <story>" };
  if (found.error) { err(found.error); return 1; }
  const git = gitAt(store.root);
  const specs = specsOf(store, found.item, git);
  const entries = specs.flatMap((one) => entriesOf(one.text) || []);
  if (!entries.length) { out(`#${found.item.id}: no spec of it names a "**Gone or changed**:" thing`); return 0; }
  const rows = specs.flatMap((one) => rowsOf(one.text, dataOf(git, one.ref, one.key)));
  const lines = unlisted(specs.flatMap((one) => search(git, one.ref, entriesOf(one.text) || [])), rows);
  out(lines.length ? lines.join("\n") : "Every old test found has a row.");
  return lines.length ? 1 : 0;
}

module.exports = { matcher, shipParts, entriesOf, rowsOf, specsOf, search, specStops, settle, runRows, main };
