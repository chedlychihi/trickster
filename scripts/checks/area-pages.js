// Coverage comes from the fork; page edits, reasons and broken patterns come from committed HEAD (#1306).
// Tests: test/docs/docs-structure.test.js; working-tree edits cannot satisfy the gate.
const { mergeBase } = require("../lanes/plan");

/** The area's refusals and older broken-page notices; ask keeps the notices without refusing. */
function areaPages(root, { base, head = "HEAD" }, { mode, git, readPage, isAreaPage, coveringPages, covers }) {
  if (mode === "off") return { ok: true, lines: [] };
  const names = (ref, ...paths) => git(root, "ls-tree", "-r", "--name-only", "-z", ref, "--", ...paths).split("\0").filter(Boolean);
  const pagesAt = (ref) => names(ref, "docs/features").filter((file) => /^docs\/features\/[^/]+\.md$/.test(file)).flatMap((file) => {
    const text = git(root, "show", `${ref}:${file}`);
    return isAreaPage(text) ? [readPage(file, text)] : [];
  });
  const fork = mergeBase(root, base, head), before = pagesAt(fork), after = pagesAt(head);
  if (!before.length && !after.length) return { ok: true, lines: [] };
  const changed = new Set(git(root, "diff", "--no-renames", "--name-only", "-z", fork, head, "--").split("\0").filter(Boolean));
  const tracked = names(head), present = new Set(tracked), lines = [];
  const oldFiles = names(fork), heads = new Map(after.map((page) => [page.file, page]));
  let blocked = false;
  const reason = [...git(root, "log", "--format=%B", `${fork}..${head}`).matchAll(/^Area: none,[ \t]+(.+)$/gm)]
    .some((one) => !one[1].trim().startsWith("<") && one[1].trim().split(/\s+/).length >= 4); // `<`: the printed example, not a reason
  // Fold history cannot remove coverage; it is validated separately by the doc audit.
  const coverage = before.map((page) => ({ ...page, problems: [] }));
  if (!reason) for (const page of coverage) {
    const now = heads.get(page.file);
    const file = [...changed].find((file) => coveringPages([page], file).length
      && !(changed.has(page.file) && now?.covers.some((pattern) => covers(pattern, file))));
    if (!file) continue;
    blocked = true;
    lines.push(`${page.file}: ${file} changed and the page did not`,
      `fix: write the new line in ${page.file}, or git commit --allow-empty -m "Area: none, <why, 4 words or more>"`);
  }
  for (const page of after) {
    const problems = page.covers.length ? page.covers.filter((pattern) => !tracked.some((file) => covers(pattern, file)))
      .map((pattern) => `${page.file}: ${pattern} matches no file`) : [`${page.file}: line 2 is no valid Covers: line`];
    if (!problems.length) continue;
    const old = before.find((one) => one.file === page.file);
    const removed = oldFiles.some((file) => changed.has(file) && !present.has(file) && old?.covers.some((pattern) => covers(pattern, file)));
    if (changed.has(page.file) || removed) blocked = true;
    lines.push(...problems, `fix: correct line 2 of ${page.file}`);
  }
  return { ok: mode === "ask" || !blocked, lines };
}

/** Shared by check and ship; related calls it directly because it starts no lane or other cheap gate. */
function gate(root, options, readers) {
  const result = areaPages(root, options, readers);
  result.lines.forEach((line) => (result.ok ? console.log : console.error)(line));
  return result.ok;
}

module.exports = { areaPages, gate };
