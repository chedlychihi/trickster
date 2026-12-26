// Living pages carry their own coverage and folded-spec history (#906).
// Tests and interface: test/{unit,docs}/docs-structure.test.js. These reads never write.
const fs = require("node:fs");
const path = require("node:path");
const { covers } = require("../story/cards");
const slash = (value) => String(value).replace(/\\/g, "/");
const isAreaPage = (text) => /^<!-- template: module-note -->\r?$/m.test(String(text).split("\n")[0]) || /^Covers:/im.test(text);

/** A page's Covers line and Folded specs records; malformed lines name the page instead of throwing. */
function readPage(file, text) {
  const page = { file: slash(file), covers: [], folded: [], problems: [] };
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const coverage = /^Covers:[ \t]*(.+)$/i.exec(lines[1] ?? "");
  const patterns = coverage?.[1].split(",").map((one) => slash(one.trim()));
  if (patterns?.length && patterns.every(Boolean)) page.covers = patterns;
  else page.problems.push(`${page.file}: line 2 is no valid Covers: line`);
  let folded = false;
  for (const [at, line] of lines.entries()) {
    if (/^#{1,2} /.test(line)) { folded = line.trim() === "## Folded specs"; continue; }
    if (!folded || !line.trim()) continue;
    if (!/docs[\\/]specs[\\/]|\.md\b|\(#/.test(line)) continue; // prose such as "None yet" is not a record
    const record = /^(docs\/specs\/[^/]+\.md) \((#\d+(?:, #\d+)*)\) ([a-f\d]{7,40})$/.exec(line.trim());
    if (!record) { page.problems.push(`${page.file}:${at + 1}: broken Folded specs line: ${line.trim()}`); continue; }
    const ids = [...record[2].matchAll(/#(\d+)/g)].map((one) => Number(one[1]));
    if (ids.some((id) => !Number.isSafeInteger(id) || id < 1)) page.problems.push(`${page.file}:${at + 1}: broken Folded specs line: ${line.trim()}`);
    else page.folded.push({ spec: record[1], ids, commit: record[3] });
  }
  return page;
}

/** Area notes in docs/features/*.md, sorted; unreadable pages also carry a problem. */
function pagesOf(root) {
  const folder = path.join(root, "docs", "features");
  const broken = (file, error) => ({ file, covers: [], folded: [], problems: [`${file}: cannot read page (${error.code || error.message})`] });
  let entries;
  try { entries = fs.readdirSync(folder, { withFileTypes: true }); }
  catch (error) { return error.code === "ENOENT" ? [] : [broken("docs/features/", error)]; }
  return entries.filter((one) => one.name.endsWith(".md") && !one.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
    const file = `docs/features/${entry.name}`;
    try {
      if (!entry.isFile()) return broken(file, { message: "not a regular file" });
      const text = fs.readFileSync(path.join(folder, entry.name), "utf8");
      return isAreaPage(text) ? readPage(file, text) : null;
    } catch (error) { return broken(file, error); }
  }).filter(Boolean);
}

/** Folder and star patterns share the card matcher; broken pages cannot authorize a fold. */
const coveringPages = (pages, file) => pages.filter((page) => !page.problems.length && page.covers.some((pattern) => covers(pattern, slash(file)))).map((page) => page.file).sort();

/** One reading line per covering page, even when several card files belong to it. */
const areaLines = (root, files) => {
  const pages = pagesOf(root);
  return [...new Set(files.flatMap((file) => coveringPages(pages, file)))].sort().map((file) => `Area page: ${file}`);
};

/** Supply readers here so the checker does not import the story and ship modules that call it. */
const areaGate = (root, options) => require("../checks/area-pages").gate(root, options, {
  mode: require("../lib/config-work").docsOf(options.config?.work).fold, git: require("../ship/context").git,
  readPage, isAreaPage, coveringPages, covers,
});

module.exports = { readPage, pagesOf, coveringPages, areaLines, isAreaPage, areaGate };
