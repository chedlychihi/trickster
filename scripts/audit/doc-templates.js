// A doc marked `<!-- template: <name> -->` in its first line has its template's `## ` headings, in order (rule
// doc-templates); an unmarked doc is not checked. The core templates are below; a project adds its own as
// docs/templates/<name>.md, whose `## ` headings are the order. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");

const TEMPLATES = {
  spec: ["Spec values", "Test plan", "Status"],
  "spec v2": ["Spec values", "Touches", "Alternatives and non-goals", "Rollout", "Contract", "Test plan", "Status"],
  "spec v3": ["Spec values", "Touches", "Alternatives and non-goals", "Design probe", "Rollout", "Contract", "Test plan", "Status"],
  "spec v4": ["Use cases", "User journeys", "Spec values", "Touches", "Alternatives and non-goals", "Design probe", "Rollout", "Contract", "Test plan", "Status"], // #896
  "module-note": ["What it does", "Agreed values", "Settings", "Data", "Why it is so", "Tests", "Folded specs"],
  reference: ["How it was read", "What it does", "How it is built", "Worth taking"],
};
// The marks of a spec, built from the keys: one list for the doc lint, the Touches read and `card save` (value 6)
const SPEC_MARKS = Object.keys(TEMPLATES).filter((name) => name === "spec" || name.startsWith("spec v"));
const MARK = /^<!--\s*template:\s*([\w-]+(?: v\d+)?)\s*-->/;
const lines = (text) => String(text).replace(/\r\n/g, "\n").split("\n");
const headingsOf = (text) => lines(text).filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim());

const levelOf = (heading, specCases) => (CASE_HEADINGS.includes(heading) && specCases === "warn" ? { level: "warning" } : {});

const CASE_HEADINGS = ["Use cases", "User journeys"];

/** { "<file>": text } → [{ file, text, level? }] for each marked doc whose headings are missing or out of order; the
 *  Use cases and User journeys gaps (spec v4, #896) have level "warning" under specCases "warn" */
function templateProblems(docs, templates = TEMPLATES, { specCases = "block" } = {}) {
  const problems = [];
  for (const [file, text] of Object.entries(docs)) {
    const name = MARK.exec(lines(text)[0])?.[1];
    if (!name) continue;
    const wanted = templates[name];
    if (!wanted) { problems.push({ file, text: `${file}: unknown template "${name}" (${Object.keys(templates).join(", ")})` }); continue; }
    const headings = headingsOf(text);
    let from = 0, moved = false;
    for (const heading of wanted) {
      const at = headings.indexOf(heading, from);
      if (at >= 0) { from = at + 1; continue; }
      // #1345: every missing section is named, the first misplaced one only (all after it would read as misplaced too)
      const level = levelOf(heading, specCases), there = headings.includes(heading);
      if (there && moved) continue;
      if (there && !level.level) moved = true;
      problems.push({ file, text: `${file}: template ${name}: section "## ${heading}" ${there ? "is out of order" : "is missing"} (order: ${wanted.join(" · ")})`, ...level });
    }
    // the checks inside a section run when the sections they read are there, so a missing one is named once
    const has = (...sections) => sections.every((one) => wanted.includes(one) && headings.includes(one));
    // a spec v3 doc's Design probe section: the labels, the answers' length and "none" (rule design-probe)
    if (name.startsWith("spec") && has("Design probe")) {
      for (const problem of require("../story/probe-section").probeSection(text).problems) problems.push({ file, text: `${file}: template ${name}: ${problem}` });
    }
    if (wanted.includes(CASE_HEADINGS[0])) {
      const { useCaseProblems, journeyProblems } = require("../story/use-cases");
      const inside = [...(has("Use cases", "Spec values") ? useCaseProblems(text) : []), ...(has("User journeys", "Test plan") ? journeyProblems(text) : [])];
      for (const problem of inside) problems.push({ file, text: `${file}: template ${name}: ${problem}`, ...levelOf(CASE_HEADINGS[0], specCases) });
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
function scanDocs(root, options) {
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
  return templateProblems(docs, templatesOf(root), options);
}

module.exports = { TEMPLATES, SPEC_MARKS, templateProblems, templatesOf, scanDocs };
