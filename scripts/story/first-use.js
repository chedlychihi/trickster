// First use ("Waiting first use", owner 29-11): when a story merges, its job card's "First real run" row (an old card:
// section), or a section in a spec its card names (docs/specs/*.md in the main checkout), writes
// `first-use waiting` once, its first line as the Try text. Mark used (the dashboard) writes `first-use done`.
// Called by store.js record() after a merged fact of this clone. Tests: test/dashboard/new-board.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readCard, headingSection, parseCard, pathsIn } = require("./cards");
const { readFacts } = require("./facts");

const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/;
const firstLine = (text) => String(text).split("\n").map((line) => line.replace(/^\s*[-*]\s+/, "").trim()).find(Boolean)?.slice(0, 200) || "";
const real = (file) => { try { return fs.realpathSync.native(file); } catch { return null; } };

/** A card's spec path as a real file directly in the main checkout's docs/specs (real paths: a link out is refused), or null */
function specFile(main, rel) {
  const root = real(main), file = real(path.join(main, rel));
  if (!root || !file) return null; // a spec not on this checkout
  const inside = path.relative(path.join(root, "docs", "specs"), file);
  return inside && !inside.startsWith("..") && !path.isAbsolute(inside) && path.basename(inside) === inside ? file : null;
}

/** The real run a story's card or its spec asks for (the section's first line), or "" */
function realRunOf(store, id) {
  const text = readCard(store.dir, id)?.text || "";
  const row = parseCard(text).risk?.["First real run"];
  const own = row && !/^none\b/i.test(row) ? row : headingSection(text, "First real run");
  if (own) return firstLine(own);
  const main = require("../lib/main-checkout").mainCheckout(store.root) || store.root;
  for (const rel of pathsIn(text).filter((one) => SPEC_FILE.test(one))) {
    const file = specFile(main, rel);
    if (!file) continue;
    let spec = "";
    try { spec = fs.readFileSync(file, "utf8"); } catch { continue; }
    const run = headingSection(spec, "First real run");
    if (run) return firstLine(run);
  }
  return "";
}

/** After a merge of story `id`: first-use waiting, once, when a real run is asked for → the record's result or null */
function afterMerge(store, id, ref) {
  const seen = readFacts(store.factsFile).facts.some((one) => one.kind === "first-use" && String(one.story) === ref);
  const run = seen ? "" : realRunOf(store, id);
  return run ? store.record({ story: ref, kind: "first-use", by: "merge", data: { value: "waiting", try: run } }, { reconcile: false }) : null;
}

module.exports = { afterMerge, realRunOf };
