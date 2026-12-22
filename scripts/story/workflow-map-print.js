#!/usr/bin/env node
// Rule `workflow` as the workflow map prints it (value 7): the happy path from a filed story to its merge, one numbered line each
// (each step's `line`, walked by `after` from "filed"), then the hand-out sentence. `node scripts/story/workflow-map-print.js` prints it,
// `--write` writes rules/workflow.md whole. A test compares the file with this text (test/unit/workflow-map.test.js).
const { ENTRIES } = require("./workflow-map");

const SENTENCE = "The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).\nMessages (rule chat-messages): only news; a sentence or table.\nQuestion last; a failure, warning or question in full.\nA loose wish: name the concept; if two readings give different results, show both and ask which; give one example of the result. One clear reading or a default settles it: go on, don't ask. Not understood, in any language: say it another way and log it.\nWriting: rule doc-templates.";

/** The text of the rule: the chain of steps from "filed" by `after`, each once */
function text(entries = ENTRIES) {
  const chain = [];
  for (let step = entries.find((one) => one.kind === "step" && one.id === "filed"); step && !chain.includes(step); step = entries.find((one) => one.kind === "step" && one.id === step.after)) chain.push(step);
  return `# Workflow\n\n${chain.filter((step) => step.inRule !== false).map((step, at) => `${at + 1}. ${step.line}`).join("\n")}\n\n${SENTENCE}\n`;
}

if (require.main === module) {
  if (process.argv.includes("--write")) {
    const file = require("node:path").join(__dirname, "..", "..", "rules", "workflow.md");
    require("node:fs").writeFileSync(file, text());
    console.log(`wrote ${file}`);
  } else process.stdout.write(text());
}

module.exports = { text };
