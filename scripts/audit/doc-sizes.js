// The docs agents read every turn stay short (rule doc-templates, one rule per line): a ratchet on their size. A doc
// may not grow past its baseline plus a little slack, so a needed line still fits; a new doc is NEW_DOC_MAX at most;
// CLAUDE.md, read by every session, CAPS at most. `trickster doctor --audit --update-baseline` lowers a size, never
// raises it: a doc that truly needs more room gets its number raised by hand, with the reason in the PR. Sizes are
// UTF-8 bytes with Unix line ends, so every computer measures the same. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");

const KB = 1024;
const PLACES = ["CLAUDE.md", "AGENTS.md", "docs/rules", "docs/architecture", "docs/dev", ".claude/agents", ".claude/skills"];
const SLACK = 0.05;
const MIN_SLACK = 400;
const NEW_DOC_MAX = 15 * KB;
const CAPS = { "CLAUDE.md": 8 * KB };
const HOW = "shorten it (one rule per line, history in git, link the rule's home)";
const RAISE = "a correction: raise its number in .trickster-baselines/doc-sizes.json first and say why in the PR";

/** A doc's size in UTF-8 bytes, a Windows line end counted as a Unix one */
const docSize = (text) => Buffer.byteLength(String(text).replace(/\r\n/g, "\n"), "utf8");
const slackOf = (size) => Math.max(Math.round(size * SLACK), MIN_SLACK);

/** { "<posix path>": bytes } of the .md files in PLACES under root */
function measureDocs(root) {
  const sizes = {};
  const add = (file) => { sizes[path.relative(root, file).replace(/\\/g, "/")] = docSize(fs.readFileSync(file, "utf8")); };
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) add(full);
    }
  };
  for (const place of PLACES) {
    const full = path.join(root, place);
    if (fs.existsSync(full)) (fs.statSync(full).isDirectory() ? walk : add)(full);
  }
  return sizes;
}

/** The docs over their cap, their baseline plus slack, or (new) NEW_DOC_MAX: [{ file, count: bytes, text }] */
function docProblems(sizes, baseline = {}) {
  const problems = [];
  for (const [file, size] of Object.entries(sizes)) {
    if (CAPS[file] && size > CAPS[file]) problems.push({ file, count: size, text: `${file} is read by every session: ${size} bytes, ${CAPS[file] / KB} KB at most; move details to the doc its line links` });
    else if (baseline[file] === undefined) { if (size > NEW_DOC_MAX) problems.push({ file, count: size, text: `${file}: new doc over ${NEW_DOC_MAX / KB} KB (${size} bytes): split it or ${HOW}` }); }
    else if (size > baseline[file] + slackOf(baseline[file])) problems.push({ file, count: size, text: `${file}: ${size - baseline[file]} bytes over its baseline ${baseline[file]} (slack ${slackOf(baseline[file])}): ${RAISE}; else ${HOW}` });
  }
  return problems;
}

/** The next baseline: a size only goes down, a new doc is recorded when it is NEW_DOC_MAX at most, a removed one goes */
function nextDocBaseline(sizes, baseline = {}) {
  const next = {};
  for (const [file, size] of Object.entries(sizes).sort(([a], [b]) => a.localeCompare(b))) {
    if (baseline[file] !== undefined) next[file] = Math.min(size, baseline[file]);
    else if (size <= NEW_DOC_MAX) next[file] = size;
  }
  return next;
}

module.exports = { docSize, measureDocs, docProblems, nextDocBaseline, PLACES, NEW_DOC_MAX, CAPS };
