// Specs check: a finished story has its spec Status marked done.
const fs = require("node:fs");
const path = require("node:path");
const { slash } = require("./files");

function statusOf(text) {
  return /^## Status\s*\r?\n([\s\S]*?)(?=^##?\s|$(?![\s\S]))/im.exec(text)?.[1].trim() || "";
}

function linked(story, file) {
  if (slash(String(story.spec || "")) === file) return true;
  return [story.details || "", ...(story.archived?.names.details || [])].join(" ").replace(/\\/g, "/").split(/[\s`"'()[\]<>]+/).some((word) => word.replace(/[.,;:]+$/, "") === file);
}

function checkSpecsDone(specs, stories) {
  const problems = [];
  for (const { file, text } of specs) {
    const status = statusOf(text);
    for (const story of stories.filter((one) => linked(one, file))) {
      const merged = story.closedBy?.by === "merge" || Boolean(story.merge);
      if (/^(?:\s*\*\*)?(?:done|built)\b/i.test(status) && !merged) problems.push(`${file}: story #${story.id} is not merged, but Status says done/built`);
      if (merged && /^(?:\s*\*\*)?in[ -]progress\b/i.test(status)) problems.push(`${file}: story #${story.id} is merged, but Status says in progress`);
    }
  }
  return problems;
}

function inspectSpecs(root, store) {
  const specs = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile() && file.endsWith(".md")) specs.push({ file: slash(path.relative(root, file)), text: fs.readFileSync(file, "utf8") });
    }
  };
  const dir = path.join(root, "docs", "specs");
  if (fs.existsSync(dir)) walk(dir);
  return checkSpecsDone(specs, store.read().items);
}

module.exports = { statusOf, checkSpecsDone, inspectSpecs };
