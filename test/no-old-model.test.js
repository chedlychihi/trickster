// #438 (docs/specs/workflow-simplify.md Fix 1 and 2, workflow-simplify-part2.md Fix 7): the old model leaves scripts/ whole:
// no parts (`link.part`, `stillOpen`, `notePartial`, `mergedPrs`, the `--part`/`--parts` flags), no `step.stage`, no stage
// written (`item.stage =`) and no `stageLog`. The migrations (scripts/story/migrate-*.js, scripts/lib/migrations.js) read the
// old fields on purpose and are exempt. Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const EXEMPT = /(?:[\\/]migrate-[\w-]+\.js|[\\/]migrations\.js)$/;
function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(file) : entry.name.endsWith(".js") && !EXEMPT.test(file) ? [file] : [];
  });
}
const FILES = sources(path.join(ROOT, "scripts"));
/** `file:line` of every line of scripts/ that matches */
const found = (pattern) => FILES.flatMap((file) => fs.readFileSync(file, "utf8").split(/\r?\n/)
  .flatMap((line, at) => (pattern.test(line) ? [`${path.relative(ROOT, file).replace(/\\/g, "/")}:${at + 1}`] : [])));

test("no link.part, stillOpen, notePartial, mergedPrs or --part/--parts flag in scripts/", () => {
  assert.deepEqual(found(/\blink\??\.part\b|\bstillOpen\b|\bnotePartial\b|\bmergedPrs\b|["'`]--parts?["'`]|\[["']--parts?["']/), []);
});

test("no step.stage in scripts/, and a made step has no stage", () => {
  assert.deepEqual(found(/\bstep\.stage\b/), []);
  const step = require("../scripts/story/steps").makeStep(1, "A step é", { now: Date.now(), type: "task" });
  assert.equal("stage" in step, false);
});

test("no `item.stage =` and no stageLog in scripts/", () => {
  assert.deepEqual(found(/\b(?:item|next|current|story)\.stage\s*=(?!=)/), []);
  assert.deepEqual(found(/\bstageLog\b/), []);
});
