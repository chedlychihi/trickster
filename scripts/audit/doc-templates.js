// A doc marked `<!-- template: <name> -->` in its first line has its template's `## ` headings, in order (rule
// doc-templates); an unmarked doc is not checked. The core templates are below; a project adds its own as
// docs/templates/<name>.md, whose `## ` headings are the order. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");

const TEMPLATES = {
  spec: ["Spec values", "Test plan", "Status"],
  "spec v2": ["Spec values", "Touches", "Alternatives and non-goals", "Rollout", "Contract", "Test plan", "Status"],
  "spec v3": ["Spec values", "Touches", "Alternatives and non-goals", "Design probe", "Rollout", "Contract", "Test plan", "Status"],
  "module-note": ["What it does", "Settings", "Data", "Tests"],
  reference: ["How it was read", "What it does", "How it is built", "Worth taking"],
};
// The marks of a spec, built from the keys: one list for the doc lint, the Touches read and `card save` (docs/specs/design-probe.md, value 6)
const SPEC_MARKS = Object.keys(TEMPLATES).filter((name) => name === "spec" || name.startsWith("spec v"));
const MARK = /^<!--\s*template:\s*([\w-]+(?: v\d+)?)\s*-->/;
const lines = (text) => String(text).replace(/\r\n/g, "\n").split("\n");
const headingsOf = (text) => lines(text).filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim());

/** { "<file>": text } → [{ file, text }] for each marked doc whose headings are missing or out of order */
function templateProblems(docs, templates = TEMPLATES) {
  const problems = [];
  for (const [file, text] of Object.entries(docs)) {
    const name = MARK.exec(lines(text)[0])?.[1];
    if (!name) continue;
    const wanted = templates[name];
    if (!wanted) { problems.push({ file, text: `${file}: unknown template "${name}" (${Object.keys(templates).join(", ")})` }); continue; }
    const headings = headingsOf(text);
    let from = 0;
    for (const heading of wanted) {
      const at = headings.indexOf(heading, from);
      if (at >= 0) { from = at + 1; continue; }
      problems.push({ file, text: `${file}: template ${name}: section "## ${heading}" ${headings.includes(heading) ? "is out of order" : "is missing"} (order: ${wanted.join(" · ")})` });
      break;
    }
    // a spec v3 doc's Design probe section: the labels, the answers' length and "none" (rule design-probe)
    if (name.startsWith("spec") && wanted.includes("Design probe") && !problems.some((one) => one.file === file)) {
      for (const problem of require("../story/probe-section").probeSection(text).problems) problems.push({ file, text: `${file}: template ${name}: ${problem}` });
    }
  }
  return problems;
}

/** The core templates and the project's docs/templates/<name>.md */
function templatesOf(root) {
  const own = path.join(root, "docs", "templates");
  const found = { ...TEMPLATES };
  if (fs.existsSync(own)) for (const name of fs.readdirSync(own).filter((one) => one.endsWith(".md"))) found[name.slice(0, -3)] = headingsOf(fs.readFileSync(path.join(own, name), "utf8"));
  return found;
}

/** The problems of the marked docs under root/docs */
function scanDocs(root) {
  const docs = {};
  const walk = (folder) => {
    if (!fs.existsSync(folder)) return;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) docs[path.relative(root, full).replace(/\\/g, "/")] = fs.readFileSync(full, "utf8");
    }
  };
  walk(path.join(root, "docs"));
  return templateProblems(docs, templatesOf(root));
}

module.exports = { TEMPLATES, SPEC_MARKS, templateProblems, templatesOf, scanDocs };
