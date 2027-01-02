// `trickster story learn --apply <labels.json>` ("Findings and threshold", "Dedupe"): the
// prompt-reader's labels checked against the newest pack, the counts added to the session's `learned` facts, each
// category over the threshold filed once as an Inbox idea (deduped, a declined one blocks 30 days), one `learned`
// fact per pack (counts only), and both temp files removed, also on error. Tests: test/*/watch-and-learn*.test.js.
const fs = require("node:fs");
const { packFiles, learnedOf, sessionStart } = require("./learn");
const { scanText } = require("../checks/secrets");
const { appendFact, stamp } = require("./facts");
const Inbox = require("./inbox");
const S = require("./stories");
const M = require("./management");

const CATEGORIES = ["status-question", "correction", "new-idea", "workflow-struggle", "dashboard-unclear", "approval", "other"];
const NEVER = ["approval", "new-idea", "other"];
const SUGGEST = ["dashboard", "rule", "workflow"];
const DAY = 864e5;
const AGAIN = 3; // a category filed this session files again only when its total rose by 3

/** One line of untrusted text: control characters dropped, spaces joined, [redacted] on a secret hit */
const clean = (text) => { const line = String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim(); return scanText("learn", line).length ? "[redacted]" : line; };
const words = (text) => new Set(String(text).toLowerCase().match(/[a-z]{4,}/g) || []);
const LEARN_TITLE = /^Learn \S+: (\S+) x\d+: ?(.*)$/;

/** An idea's category, kind and comparable words ({ category: null } for a non-learn idea) */
function shapeOf(item) {
  const match = String(item.title).match(LEARN_TITLE);
  return { category: match?.[1] ?? null, kind: String(item.details || "").match(/suggest: (\w+)/)?.[1] ?? null, words: words(match ? match[2] : item.title) };
}
/** Half the content words shared (of the larger set) */
const alike = (a, b) => { const shared = [...a].filter((word) => b.has(word)).length; return shared > 0 && shared >= Math.max(a.size, b.size) / 2; };

/** The idea text: title (at most 120 characters), evidence (3 phrases of 8 words), suggest */
function ideaText(category, total, labels, windows, now) {
  const head = `Learn ${new Date(now).toISOString().slice(0, 10)}: ${category} x${total}: `;
  const cause = clean(labels[0]?.cause) || "repeated this session";
  const title = head + (head.length + cause.length > 120 ? `${cause.slice(0, 119 - head.length).trimEnd()}…` : cause);
  const phrases = labels.slice(0, 3).map((label) => clean(windows.get(label.window)?.prompt).replace(/"/g, "'").split(" ").slice(0, 8).join(" ")).filter(Boolean);
  const suggest = labels.map((label) => label.suggest).find((one) => SUGGEST.includes(one)) || "workflow";
  return { title, cause, suggest, text: [title, `evidence: ${phrases.map((one) => `"${one}"`).join(", ") || "none"}`, `suggest: ${suggest}`].join("\n") };
}

/** The labels by window: the first label of a pack window counts, a category outside the list is other */
function labelsOf(raw, windows) {
  const byWindow = new Map();
  for (const label of Array.isArray(raw) ? raw : []) {
    if (!windows.has(label?.window) || byWindow.has(label.window)) continue;
    byWindow.set(label.window, { window: label.window, category: CATEGORIES.includes(label.category) ? label.category : "other", cause: label.cause, suggest: label.suggest });
  }
  return [...windows.keys()].map((window) => byWindow.get(window) || { window, category: "other" });
}

/** Files the findings into list: { list, filed: [{ category, total, again? }], names, refused, item } */
function file(list, findings, { labels, windows, store, now }) {
  let next = list;
  const filed = [];
  const names = [];
  let refused = 0;
  let item;
  for (const { category, total } of findings) {
    const idea = ideaText(category, total, labels.filter((label) => label.category === category), windows, now);
    const mine = { category, kind: idea.suggest, words: words(idea.cause) };
    const learnIdeas = next.items.filter((one) => LEARN_TITLE.test(one.title)).map((one) => ({ one, shape: shapeOf(one) }));
    const sameKind = ({ shape }) => shape.category === category && shape.kind === mine.kind;
    if (learnIdeas.some((entry) => sameKind(entry) && ["wont-do", "dropped"].includes(entry.one.resolution?.kind) && now - Date.parse(entry.one.resolution.at) < 30 * DAY)) continue;
    const recent = (one) => now - Date.parse(one.addedAt) < 14 * DAY;
    const duplicate = next.items.find((one) => {
      const shape = shapeOf(one);
      if (shape.category) return recent(one) && !["wont-do", "dropped"].includes(one.resolution?.kind) && (sameKind({ shape }) || alike(mine.words, shape.words));
      return one.stage === "inbox" && alike(mine.words, shape.words);
    });
    if (duplicate) {
      const seen = S.withItem(next, duplicate.id, (one) => M.logEntry(one, "note", `seen again ${new Date(now).toISOString().slice(0, 10)}, x${total}`, { by: "learn", now }), { now });
      if (!seen.error) { next = seen.list; filed.push({ category, total, again: true }); }
      continue;
    }
    const added = Inbox.idea(next, idea.text, { by: "claude", now, config: store.config });
    if (added.error) { refused += 1; continue; }
    next = added.list;
    item = added.item;
    filed.push({ category, total });
    names.push(category);
  }
  return { list: next, filed, names, refused, item };
}

function apply(rest, { store, out, err }) {
  const labelsFile = rest[rest.indexOf("--apply") + 1];
  const [newest] = packFiles(store);
  const remove = () => { for (const one of [newest?.file, labelsFile]) if (one) fs.rmSync(one, { force: true }); };
  try {
    if (!newest) { out("Learn: skipped (no pack: run trickster story learn first)"); return 0; }
    let pack;
    let raw;
    try { pack = JSON.parse(fs.readFileSync(newest.file, "utf8")); raw = JSON.parse(fs.readFileSync(labelsFile, "utf8")); } catch (error) {
      out(`Learn: skipped (${error.code === "ENOENT" ? "no labels file" : "the pack or the labels are not JSON"})`);
      return 0;
    }
    if (!pack?.pack || !Array.isArray(pack.windows)) { out("Learn: skipped (not a pack)"); return 0; }
    const windows = new Map(pack.windows.map((window) => [window.window, window]));
    const labels = labelsOf(raw, windows);
    const counts = {};
    for (const { category } of labels) counts[category] = (counts[category] || 0) + 1;
    const settings = store.config.learn;
    const now = store.now();
    const result = store.change((list) => {
      const learned = learnedOf(store);
      if (learned.some((fact) => fact.data?.pack === pack.pack)) return { status: 200, already: true };
      const start = sessionStart(store);
      const session = learned.filter((fact) => Date.parse(fact.ts) >= start);
      const totals = { ...counts };
      const marks = {};
      for (const fact of session) {
        for (const [category, n] of Object.entries(fact.data?.counts || {})) if (CATEGORIES.includes(category)) totals[category] = (totals[category] || 0) + Number(n || 0);
        for (const mark of Array.isArray(fact.data?.filed) ? fact.data.filed : []) marks[mark.category] = Math.max(marks[mark.category] ?? 0, Number(mark.total) || 0);
      }
      const findings = Object.entries(totals).filter(([category, total]) => !NEVER.includes(category) && total >= settings.minFindings && (marks[category] === undefined || total - marks[category] >= AGAIN))
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total || (b.category === "correction") - (a.category === "correction") || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
        .slice(0, settings.maxIdeas);
      const done = file(list, findings, { labels, windows, store, now });
      const first = !learned.some((fact) => fact.data?.first === true);
      // the fact first: a second apply of this pack finds it and files nothing
      appendFact(store.factsFile, stamp({ story: null, kind: "learned", by: "learn", data: { pack: pack.pack, windows: windows.size, counts, noLine: pack.noLine, filed: done.filed, refused: done.refused, ...(first ? { first: true } : {}) } }), now);
      return { status: 200, ...done };
    }, { lockMs: require("./store").TYPED_LOCK_MS });
    if (result.error) { err(`Learn: skipped (${result.error})`); return 0; }
    if (result.already) { out("Learn: nothing new (this pack is already applied)"); return 0; }
    const capped = result.refused ? `; ${result.refused} not filed (cap)` : "";
    const again = result.filed.filter((one) => one.again).map((one) => one.category);
    const seen = again.length ? ` (seen again: ${again.join(", ")})` : "";
    out(result.names.length ? `Learn: ${result.names.length} ideas filed (${result.names.join(", ")})${capped}${seen}` : `Learn: nothing repeated${capped}${seen}`);
    return 0;
  } finally { remove(); }
}

module.exports = { apply, CATEGORIES, words, LEARN_TITLE };
